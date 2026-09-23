/* Explicit one-off provisioning through existing domain services; never starts jobs. */
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
require('dotenv').config({ path: [path.resolve(root, '../../.env'), path.join(root, '.env')], quiet: true });
require('tsconfig-paths').register({ baseUrl: path.join(root, 'dist'), paths: { 'src/*': ['*'] } });
const load = (file) => require(path.join(root, 'dist', file));
const { ConfigService } = require('@nestjs/config');
const { PrismaService } = load('db/prisma/prisma.service');
const { PgService } = load('db/pg/pg.service');
const { VrMasterDataSourceAdapter } = load('report-data-sources/vrmaster-data-source.adapter');
const { PdtConnectDataSourceAdapter } = load('report-data-sources/pdt-connect-data-source.adapter');
const { ReportDataSourceRegistry } = load('report-data-sources/report-data-source.registry');
const { ReportSqlService } = load('report-builder/report-sql.service');
const { ReportParametersService } = load('report-builder/report-parameters.service');
const { DashboardService } = load('dashboard-builder/dashboard.service');
const { logicalTypeByOid } = load('report-builder/report-field-types');
const labels = ['id','Cód. Produto','Produto','Data','Centro de Custo','Quantidade','Custo c/ Imposto','Preço Venda','Custo s/ Imposto','ID Loja','Comprador','Loja','id_tipoembalagem','Total Venda','ICMS Débito','Total s/ Imposto','PIS/COFINS','Margem Líquida','Margem Bruta','Margem Sb Custo','Margem Sb Venda','Lucro'];
const key = 'vendas-detalhadas-centro-custo';
const parameters = [
  { name:'periodo', label:'Período', type:'dateRange', source:'MANUAL', required:true },
  { name:'lojas', label:'Loja', type:'multiSelect', source:'SQL', required:true,
    sqlOptions:{dataSource:'PDT_CONNECT',valueSemantic:'STORE_ID',sqlText:`SELECT id AS "VALUE", COALESCE("storeName", '') || ' (#' || id::text || ')' AS "LABEL" FROM public."Store" WHERE "activeStatus" = true ORDER BY "storeName", id`} },
  { name:'centros_custo', label:'Centro de Custo', type:'multiSelect', source:'SQL', required:false, defaultValue:[],
    sqlOptions:{dataSource:'PDT_CONNECT',sqlText:`SELECT id AS "VALUE", description || ' (#' || id::text || ')' AS "LABEL" FROM public."CostCenter" WHERE "activeStatus" = true UNION ALL SELECT 0 AS "VALUE", 'Sem Centro de Custo (#0)' AS "LABEL" ORDER BY "LABEL"`} },
];
async function main() {
  const prisma = new PrismaService(); const pg = new PgService();
  const vr = new VrMasterDataSourceAdapter(pg); const pdt = new PdtConnectDataSourceAdapter();
  const sources = new ReportDataSourceRegistry(vr,pdt);
  const sql = new ReportSqlService(sources,new ConfigService());
  const params = new ReportParametersService(prisma,sources,sql);
  const service = new DashboardService(prisma,sql,params,null);
  try {
    const existing = await prisma.dashboard.findUnique({where:{key},select:{id:true,name:true}});
    if (existing) {
      const launchers = await service.launchers(existing.id);
      console.log(JSON.stringify({existing,launcherIds:launchers.map(l=>l.id)}));
      if (process.argv.includes('--verify-export')) {
        const storeOptions=await params.optionsPage(parameters[1],0,null,'',0,100);
        const started=Date.now();
        const exported=await service.exportTable(launchers[0].id,'main','vendas',{format:'XLSX',parameters:{periodo:{start:'2026-01-01',end:'2026-01-31'},lojas:storeOptions.items.map(o=>o.value),centros_custo:[]}},0,true);
        if(!exported.stream) throw new Error('A exportação não usou streaming.');
        const ExcelJS=require('exceljs');let rowCount=0;
        try {for await(const sheet of new ExcelJS.stream.xlsx.WorkbookReader(exported.stream,{worksheets:'emit',sharedStrings:'cache',styles:'ignore',hyperlinks:'ignore'})) for await(const row of sheet) rowCount++;}
        finally {exported.stream.destroy();}
        console.log(JSON.stringify({exportVerified:true,dataRows:rowCount-1,bytes:exported.size,durationMs:Date.now()-started}));
      }
      if (process.argv.includes('--verify')) {
        const storeOptions=await params.optionsPage(parameters[1],0,null,'',0,100);
        const input={periodo:{start:'2026-01-01',end:'2026-01-31'},lojas:storeOptions.items.map(o=>o.value),centros_custo:[]};
        const block=await service.blocks(launchers[0].id,'main','vendas',{parameters:input,offset:0,limit:100},0,true);
        console.log(JSON.stringify({verified:true,versionId:block.versionId,rows:block.rows.length,hasMore:block.hasMore,fields:block.fields.length}));
        if(block.hasMore){const next=await service.blocks(launchers[0].id,'main','vendas',{parameters:input,offset:100,limit:100,expectedVersionId:block.versionId},0,true); console.log(JSON.stringify({secondBlockRows:next.rows.length,overlappingIds:next.rows.filter(r=>block.rows.some(first=>first.id===r.id)).length}));}
      }
      return;
    }
    const sqlText = fs.readFileSync(path.join(__dirname,'dashboard-vendas-detalhadas.sql'),'utf8').trim();
    const options = await Promise.all(parameters.slice(1).map(p => params.optionsPage(p,0,null,'',0,100)));
    if (!options[0].items.length) throw new Error('Nenhuma loja ativa disponível.');
    const values = {periodo:{start:'2026-01-01',end:'2026-01-01'},lojas:[options[0].items[0].value],centros_custo:[]};
    const compiled = sql.compileValues(sqlText,parameters,values);
    const metadata = await vr.executeReadOnly(`SELECT * FROM (${compiled.text}) AS detected LIMIT 0`,compiled.values,1,10000);
    const fields = metadata.fields.map((f,i)=>({name:f.name,label:labels[i],type:logicalTypeByOid(f.dataTypeId),pgTypeId:f.dataTypeId,visible:!['id','id_tipoembalagem'].includes(f.name)}));
    if(fields.length!==labels.length) throw new Error('Quantidade inesperada de campos.');
    const component = {key:'vendas',title:'Vendas detalhadas',type:'TABLE',sortOrder:0,x:0,y:0,width:12,height:640,dataSource:'VRMASTER',sqlText,text:'',fields,events:[],tableConfig:{mode:'CONTINUOUS',chunkSize:100,maxCachedChunks:8,overscan:6,preloadThreshold:20,rowHeight:40,stableSortField:'id',sortDirection:'asc',columns:fields.map((f,order)=>({field:f.name,label:f.label,visible:f.visible,order,width:['produto','centrocusto','nome','loja'].includes(f.name)?240:160,alignment:['INTEGER','DECIMAL'].includes(f.type)?'right':'left',format:'',sortable:true}))}};
    const definition={revision:1,parameters,levels:[{key:'main',name:'Principal',sortOrder:0,arguments:[],components:[component]}]};
    load('dashboard-builder/dashboard.validation').validateDashboardDefinition(definition,sql,true);
    console.log(JSON.stringify({preflight:true,fields:fields.length,activeStoreOptions:options[0].items.length,costCenterOptions:options[1].items.length}));
    if (!process.argv.includes('--apply')) return;
    const dashboard=await service.create({key,name:'Vendas detalhadas por Centro de Custo',description:'Vendas, custos, tributos e margens por produto.',dataSource:'VRMASTER',controlAccess:true});
    console.log(JSON.stringify({created:dashboard.id}));
    const saved=await service.save(dashboard.id,definition);
    await service.publish(dashboard.id,saved.version.revision);
    const launcher=await service.createLauncher(dashboard.id,{label:'Vendas detalhadas por Centro de Custo',parentMenuKey:'administrative',iconKey:'table-chart',sortOrder:50,enabled:true,keywords:['vendas','produto','margem','centro de custo']});
    const result=await service.blocks(launcher.id,'main','vendas',{parameters:values,offset:0,limit:100},0,true);
    console.log(JSON.stringify({dashboardId:dashboard.id,launcherId:launcher.id,url:`/dashboards/run/${launcher.id}`,version:result.versionId,rowCount:result.rows.length,hasMore:result.hasMore}));
  } finally {await Promise.all([prisma.$disconnect(),vr.onModuleDestroy(),pdt.onModuleDestroy(),pg.onModuleDestroy()]);}
}
main().catch(error=>{console.error(error instanceof Error && !/password|postgres:\/\//i.test(error.message)?error.message:'Falha no cadastro; detalhes omitidos para proteger credenciais.');process.exitCode=1;});
