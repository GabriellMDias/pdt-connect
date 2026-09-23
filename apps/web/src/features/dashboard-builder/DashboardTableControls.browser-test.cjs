// Focused real Chromium regression with the application's actual Tailwind CSS.
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('../../../../api/node_modules/puppeteer');
const { dashboardTestDocument } = require('./browser-test-support.cjs');

const harness = `
import React, { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import DashboardTable from './DashboardTable';
import { DashboardBlockCache } from './block-cache';
window.metrics={requests:[],optionRows:0,optionChunks:0,downloads:[],saved:{}};
window.behavior={hold:false,failExport:false};
const publish=DashboardBlockCache.prototype.publish;
DashboardBlockCache.prototype.publish=function(){publish.call(this);if(this.chunkSize===50){const s=this.getSnapshot();window.metrics.optionRows=Math.max(window.metrics.optionRows,s.rowsLoaded);window.metrics.optionChunks=Math.max(window.metrics.optionChunks,s.cacheSize);}};
URL.createObjectURL=(blob)=>{window.metrics.downloads.push({size:blob.size});return 'blob:test';};
URL.revokeObjectURL=()=>{};
HTMLAnchorElement.prototype.click=function(){window.metrics.downloads.at(-1).name=this.download;};
const fields=[{name:'id',label:'Código',type:'INTEGER',visible:true},{name:'name',label:'Nome',type:'TEXT',visible:true}];
window.fetch=(url,init)=>new Promise((resolve,reject)=>{
 const body=JSON.parse(init.body);const request={url,body,aborted:false,done:false};window.metrics.requests.push(request);
 const finish=()=>{request.done=true;
  if(url.endsWith('/export')){resolve(window.behavior.failExport?new Response(JSON.stringify({message:'A exportação excede o limite. Refine os filtros.'}),{status:400}):new Response('full filtered export'));return;}
  if(url.endsWith('/distinct')){const total=body.search?3:100000;const values=Array.from({length:Math.min(body.limit,total-body.offset)},(_,i)=>body.search?'MATCH-'+i:body.offset+i===0?null:body.offset+i);resolve(new Response(JSON.stringify({versionId:'v1',offset:body.offset,limit:body.limit,values,hasMore:body.offset+values.length<total})));return;}
  const rows=Array.from({length:body.limit},(_,i)=>({id:body.offset+i,name:'ROW-'+(body.offset+i)}));resolve(new Response(JSON.stringify({versionId:'v1',offset:body.offset,limit:body.limit,rows,total:100000,hasMore:true,fields,durationMs:1})));
 };
 init.signal.addEventListener('abort',()=>{request.aborted=true;reject(new DOMException('Aborted','AbortError'));},{once:true});
 if(window.behavior.hold&&url.endsWith('/distinct')){window.behavior.hold=false;window.releaseHeld=finish;}else setTimeout(finish,10);
});
function Harness(){
 const [mounted,setMounted]=useState(true);const [mode,setMode]=useState('PAGINATED');const [runId,setRunId]=useState(0);const saved=useRef({});
 window.harness={setMounted,setMode,refresh:()=>setRunId(x=>x+1)};
 const component=React.useMemo(()=>({key:'test',title:'Tabela teste',type:'TABLE',sortOrder:0,x:0,y:0,width:12,height:480,sqlText:'select 1',text:'',fields,tableConfig:{mode,pageSize:20,pageSizeOptions:[20,50],columns:[{field:'id',label:'Código',visible:true,order:0,width:160,alignment:'right',sortable:true},{field:'name',label:'Nome',visible:true,order:1,width:440,alignment:'left',sortable:true}]}}),[mode]);
 const remember=React.useCallback(patch=>{saved.current={...saved.current,...patch};window.metrics.saved=saved.current;},[]);
 return <div style={{height:'100%',width:'100%',display:'flex',flexDirection:'column'}}>{mounted&&<DashboardTable component={component} endpoint='dashboards/test/draft/levels/main/components/test' versionId='v1' parameters={{}} token='test' enabled runId={runId} restoredState={saved.current} onViewStateChange={remember}/>}</div>;
}
createRoot(document.getElementById('root')).render(<StrictMode><MemoryRouter><Harness/></MemoryRouter></StrictMode>);
`;

async function button(page, label) {
  const handle=await page.evaluateHandle(label=>[...document.querySelectorAll('button')].find(button=>button.textContent.trim()===label),label);
  assert.ok(handle.asElement(), `Missing ${label}`);
  await handle.asElement().click();await handle.dispose();
}
async function main(){
 const bundle=await build({stdin:{contents:harness,resolveDir:__dirname,sourcefile:'table-controls.tsx',loader:'tsx'},bundle:true,platform:'browser',format:'iife',jsx:'automatic',loader:{'.svg':'dataurl','.png':'dataurl'},define:{'process.env.NODE_ENV':'"development"'},write:false,logLevel:'warning',plugins:[{name:'vite-raw',setup(build){build.onResolve({filter:/\?raw$/},args=>({path:path.resolve(args.resolveDir,args.path.slice(0,-4)),namespace:'raw'}));build.onLoad({filter:/.*/,namespace:'raw'},args=>({contents:fs.readFileSync(args.path,'utf8'),loader:'text'}));}}]});
 const browser=await puppeteer.launch({headless:true});
 try{
  const page=await browser.newPage();page.setDefaultTimeout(7000);await page.setViewport({width:1100,height:740});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setContent(await dashboardTestDocument());await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.waitForFunction(()=>document.querySelector('tbody')?.textContent.includes('ROW-19'));
  assert.equal(await page.evaluate(()=>window.metrics.requests.filter(r=>r.url.endsWith('/distinct')).length),0,'No eager distinct query');
  const firstResize=await page.$('th [data-resize-handle]');const rect=await firstResize.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+1400,rect.y+rect.height/2,{steps:12});await page.mouse.up();
  await page.waitForFunction(()=>window.metrics.saved.columnWidths?.id>1500);
  const dimensions=()=>page.evaluate(()=>{const table=document.querySelector('table');const wrapper=table.parentElement;return {widths:[...table.querySelectorAll('th')].map(th=>th.getBoundingClientRect().width),table:table.getBoundingClientRect().width,viewport:wrapper.clientWidth,scrollWidth:wrapper.scrollWidth,height:wrapper.clientHeight,scrollHeight:wrapper.scrollHeight,body:document.documentElement.scrollWidth,screen:innerWidth};});
  const resized=await dimensions();assert.ok(resized.widths[0]>1500);assert.ok(Math.abs(resized.widths[1]-440)<2,JSON.stringify(resized));assert.ok(resized.scrollWidth>resized.viewport);assert.ok(resized.height<700&&resized.height>450);assert.ok(resized.scrollHeight>resized.height);assert.ok(resized.body<=resized.screen,'Only table scrolls horizontally');
  await button(page,'Próxima');await page.waitForFunction(()=>document.querySelector('tbody')?.textContent.includes('ROW-39'));assert.deepEqual((await dimensions()).widths,resized.widths);
  await page.evaluate(()=>window.harness.setMounted(false));await page.waitForFunction(()=>!document.querySelector('table'));await page.evaluate(()=>window.harness.setMounted(true));await page.waitForFunction(()=>document.querySelector('tbody')?.textContent.includes('ROW-39'));assert.deepEqual((await dimensions()).widths,resized.widths);
  // Restore the horizontal viewport to expose the resized first header's filter control.
  await page.evaluate(()=>{const t=document.querySelector('table');t.parentElement.scrollLeft=1000;});
  await page.click('[aria-label="Filtrar Código"]');await page.waitForSelector('[data-distinct-viewport] input');
  assert.equal(await page.evaluate(()=>window.metrics.requests.filter(r=>r.body.sort).length),0,'Filter button does not sort');
  assert.ok(await page.$$eval('[data-distinct-viewport] input',items=>items.length<25));
  for(let i=0;i<12;i++){
   const before=await page.evaluate(()=>window.metrics.requests.filter(r=>r.url.endsWith('/distinct')&&r.done).length);
   await page.$eval('[data-distinct-viewport]',element=>element.scrollTop=element.scrollHeight);
   await page.waitForFunction(before=>window.metrics.requests.filter(r=>r.url.endsWith('/distinct')&&r.done).length>before,{},before);
  }
  assert.ok(await page.evaluate(()=>window.metrics.optionRows<=400&&window.metrics.optionChunks<=8));assert.ok(await page.$$eval('[data-distinct-viewport] input',items=>items.length<25));
  await page.$eval('[data-distinct-viewport]',element=>element.scrollTop=0);await page.waitForFunction(()=>document.querySelector('[data-distinct-viewport] label')?.textContent.includes('(Vazio)'));
  await page.click('[data-distinct-viewport] input');await button(page,'Aplicar');
  await page.waitForFunction(()=>window.metrics.requests.some(r=>r.url.endsWith('/blocks')&&r.done&&r.body.filters?.[0]?.operator==='notIn'));
  assert.deepEqual(await page.evaluate(()=>window.metrics.saved.filters),[{field:'id',operator:'notIn',values:[null]}]);assert.deepEqual((await dimensions()).widths,resized.widths);
  await page.evaluate(()=>document.querySelector('table').parentElement.scrollLeft=1000);
  await page.click('[aria-label="Filtrar Código"]');await page.waitForSelector('[data-distinct-viewport] input');
  await page.type('[aria-label="Pesquisar Código"]','needle');await page.waitForFunction(()=>document.querySelector('[data-distinct-viewport]')?.textContent.includes('MATCH-0'));
  await page.click('[role="dialog"] input[type="checkbox"]');await button(page,'Aplicar');
  await page.waitForFunction(()=>window.metrics.saved.filters.length===0);
  const exportButtons=['Exportar Excel (.xlsx)','Exportar PDF (.pdf)'];
  for(const title of exportButtons){await page.click('button[title="'+title+'"]');await page.waitForFunction(count=>window.metrics.downloads.length===count,{},exportButtons.indexOf(title)+1);}
  const exports=await page.evaluate(()=>window.metrics.requests.filter(r=>r.url.endsWith('/export')).map(r=>r.body));
  assert.deepEqual(exports.map(r=>r.format),['XLSX','PDF']);assert.ok(exports.every(r=>r.offset===undefined&&r.limit===undefined&&r.expectedVersionId==='v1'&&r.columns[0].width>1500));
  await page.evaluate(()=>window.behavior.failExport=true);await page.click('button[title="Exportar PDF (.pdf)"]');await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes('Refine os filtros'));assert.equal(await page.evaluate(()=>window.metrics.downloads.length),2,'No silent partial export');
  // Unmount cancels the option request; a late response cannot resurrect its popover.
  await page.evaluate(()=>{document.querySelector('table').parentElement.scrollLeft=1000;window.behavior.hold=true;});await page.click('[aria-label="Filtrar Código"]');await page.waitForFunction(()=>typeof window.releaseHeld==='function');
  await button(page,'Cancelar');await page.waitForFunction(()=>window.metrics.requests.filter(r=>r.url.endsWith('/distinct')).at(-1).aborted);await page.evaluate(()=>window.releaseHeld());
  assert.deepEqual(errors,[]);
  console.info('PASS table controls: arbitrary widths >viewport, page/remount persistence, internal XY scroll, lazy distinct virtual DOM/LRU<=400, null exclusion/global select-all across search, request cancellation, XLSX/PDF server exports and explicit errors.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
