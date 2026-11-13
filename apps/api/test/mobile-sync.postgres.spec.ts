import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import type { Request, Response, NextFunction } from 'express';
import { Pool, type PoolClient } from 'pg';
import { BalancoService } from 'src/adm/balanco/balanco.service';
import { NotaFiscalSaidaService } from 'src/adm/nota-fiscal-saida/nota-fiscal-saida.service';
import { StockWriteOffService } from 'src/adm/stock-write-off/stock-write-off.service';
import { TrocaService } from 'src/adm/troca/troca.service';
import { PgService } from 'src/db/pg/pg.service';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { PdtConnectBootstrapService } from 'src/db/pg/pdtconnect.bootstrap.service';
import { StockMovementService } from 'src/stock-movement/stock-movement.service';
import { StockFreezeResolverService } from 'src/stock-movement/stock-freeze-resolver.service';
import { ProductAssociationResolverService } from 'src/stock-movement/product-association-resolver.service';
import { TransactionLogService } from 'src/stock-movement/transaction-log.service';
import { BalanceItemRecordedProcessor } from 'src/mobile-sync/processors/balance-item-recorded.processor';
import { StockWriteOffItemRecordedProcessor } from 'src/mobile-sync/processors/stock-write-off-item-recorded.processor';
import { OutgoingInvoiceConferenceSubmittedProcessor } from 'src/mobile-sync/processors/outgoing-invoice-conference-submitted.processor';
import { MobileSyncService } from 'src/mobile-sync/mobile-sync.service';
import { MobileSyncReceiptsRepository } from 'src/mobile-sync/mobile-sync.receipts.repository';
import type { MobileSyncEventProcessor } from 'src/mobile-sync/mobile-sync.types';
import type { MobileSyncPushResponseEntity } from 'src/mobile-sync/entities/mobile-sync-ack.entity';
import { MobileSyncCatalogService } from 'src/mobile-sync/mobile-sync.catalog.service';
import { DeviceSyncController } from 'src/mobile-device/device-sync.controller';
import { DeviceJwtStrategy } from 'src/mobile-device/device-jwt.strategy';
import { DEVICE_SYNC_SCOPES } from 'src/mobile-device/device-auth.types';
import { MobileDeviceService } from 'src/mobile-device/mobile-device.service';
import { configureHttp } from 'src/http/configure-http';

const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { openTransmissionClient } = require('../../mobile/test/transmission-client.cjs');

type Barrier = {
  arrived: Promise<void>;
  release: () => void;
};

function controlledBarrier(): Barrier {
  let release = () => undefined;
  const arrived = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { arrived, release };
}

function eventId(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function balanceEvent(index: number, signedQuantity = 1, productId = 191) {
  return {
    eventId: eventId(index),
    eventType: 'balance.item.recorded',
    aggregateType: 'balance',
    aggregateKey: 'balance:1:77',
    storeId: 1,
    deviceId: `device-${index % 20}`,
    actorUserId: 10,
    authorizationRevision: 1,
    schemaVersion: 1,
    payload: {
      balanceId: 77,
      productId,
      quantityInput: Math.abs(signedQuantity),
      packageCount: 1,
      totalQuantity: Math.abs(signedQuantity),
      signedQuantity,
    },
  };
}

function breakageEvent(index: number, movementType: 'add' | 'remove', dependsOnEventIds: string[] = []) {
  return {
    ...balanceEvent(index),
    eventType: 'breakage.item.recorded',
    aggregateType: 'breakage_entry',
    aggregateKey: 'breakage:1:191:2026-02-04:1',
    deviceId: 'breakage-fixture',
    payload: {
      productId: 191,
      reasonId: 1,
      movementDate: '2026-02-04',
      movementType,
      quantityInput: 1,
      packageCount: 1,
      observation: 'TESTE',
      dependsOnEventIds,
    },
  };
}

function lossEvent(index: number, movementType: 'add' | 'remove', dependsOnEventIds: string[] = []) {
  return {
    ...breakageEvent(index, movementType, dependsOnEventIds),
    eventType: 'loss.item.recorded',
    aggregateType: 'loss_entry',
    aggregateKey: 'loss:1:191:2026-02-04:1',
  };
}

type OutgoingInvoiceItem = {
  id_produto: number;
  total: number;
  qtdembalagem: number;
};

function outgoingInvoiceEvent(
  index: number,
  items: OutgoingInvoiceItem[],
  password = '000123',
) {
  return {
    eventId: eventId(index),
    eventType: 'outgoing_invoice.conference.submitted',
    aggregateType: 'outgoing_invoice_conference',
    aggregateKey: `outgoing-invoice:${index}`,
    storeId: 1,
    deviceId: `device-${index % 20}`,
    actorUserId: 10,
    authorizationRevision: 1,
    schemaVersion: 1,
    payload: {
      senha: password,
      appVersion: '2.7.0',
      items,
    },
  };
}

const user = {
  id: 10,
  email: 'audit@test.local',
  permissions: [],
  codigoUsuarioVrMaster: 501,
};

describe('MobileSync, estoque e recibos em PostgreSQL descartável', () => {
  let fixture: Awaited<ReturnType<typeof createPostgresFixture>>;
  let pool: Pool;
  let erpDatabase: string;
  let runtimePool: Pool;
  let pg: PgService;
  let administration: PgService;
  let prisma: PrismaService;
  let service: MobileSyncService;
  let resourcesClosed = false;

  beforeAll(async () => {
    fixture = await createPostgresFixture();
    try {
      await fixture.migrate();
      const erp = await fixture.createDatabase('erp');
      erpDatabase = erp.database;
      pool = new Pool({ connectionString: erp.adminUrl, max: 30, application_name: 'pdt-sync-fixture' });
      runtimePool = new Pool({ connectionString: erp.runtimeUrl, max: 30, application_name: 'pdt-sync-runtime' });
      pg = Object.create(PgService.prototype) as PgService;
      Object.defineProperty(pg, 'pool', { value: runtimePool });
      administration = Object.create(PgService.prototype) as PgService;
      Object.defineProperty(administration, 'pool', { value: pool });
      prisma = await withEnvironment({ DATABASE_URL: fixture.runtimeUrl }, async () => new PrismaService());
      await prisma.user.create({ data: { id: 10, name: 'Synthetic sync user', email: 'sync@example.invalid', password: 'synthetic-unused-password', codigoUsuarioVrMaster: 501 } });
      await prisma.store.createMany({ data: [1, 2].map((id) => ({ id, storeName: `Synthetic store ${id}`, cnpj: `fixture-${id}`, activeStatus: true })) });
      for (const code of ['stock-breakage:lancar', 'stock-loss:lancar']) {
        const permission = await prisma.permission.upsert({ where: { code }, create: { code, label: code, useStorePermission: true }, update: {} });
        await prisma.userPermission.create({ data: { userId: 10, permissionId: permission.id, storeId: 1 } });
      }
    } catch (error) {
      await closeFixture();
      throw error;
    }
  });

  beforeEach(async () => {
    if ((await pool.query('SELECT current_database() AS name')).rows[0].name !== erpDatabase) {
      throw new Error('Refusing to reset a database other than the owned ERP fixture');
    }
    await pool.query(`
      DROP SCHEMA IF EXISTS pdtconnect CASCADE;
      DROP SCHEMA IF EXISTS public CASCADE;
      DROP SCHEMA IF EXISTS contabilidade CASCADE;
      CREATE SCHEMA public;
      CREATE SCHEMA pdtconnect;
      CREATE SCHEMA contabilidade;
      GRANT USAGE ON SCHEMA public, pdtconnect, contabilidade TO pdt_runtime;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public, pdtconnect, contabilidade
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pdt_runtime;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public, pdtconnect, contabilidade
        GRANT USAGE, SELECT ON SEQUENCES TO pdt_runtime;

      CREATE TABLE tipoestoquebalanco (
        id integer PRIMARY KEY,
        descricao text NOT NULL
      );
      CREATE TABLE balanco (
        id integer PRIMARY KEY,
        descricao text NOT NULL,
        id_tipoestoquebalanco integer NOT NULL REFERENCES tipoestoquebalanco(id),
        id_loja integer NOT NULL,
        id_situacaobalanco integer NOT NULL
      );
      CREATE TABLE produto (
        id integer PRIMARY KEY,
        descricaocompleta text NOT NULL
      );
      CREATE TABLE produtocomplemento (
        id_produto integer NOT NULL REFERENCES produto(id),
        id_loja integer NOT NULL,
        id_situacaocadastro integer NOT NULL,
        custosemimposto numeric,
        custocomimposto numeric,
        customediosemimposto numeric,
        customediocomimposto numeric,
        estoque numeric NOT NULL DEFAULT 0,
        troca numeric NOT NULL DEFAULT 0,
        PRIMARY KEY (id_produto, id_loja)
      );
      CREATE TABLE produtoautomacao (
        id_produto integer NOT NULL REFERENCES produto(id),
        codigobarras bigint
      );
      CREATE TABLE tipomotivotroca (
        id integer PRIMARY KEY,
        descricao text NOT NULL
      );
      CREATE TABLE logestoque (
        id bigserial PRIMARY KEY,
        id_loja integer,
        id_produto integer,
        quantidade numeric,
        id_tipomovimentacao integer,
        datahora timestamptz,
        id_usuario integer,
        observacao text,
        estoqueanterior numeric,
        estoqueatual numeric,
        id_tipoentradasaida integer,
        custosemimposto numeric,
        custocomimposto numeric,
        datamovimento date,
        customediocomimposto numeric,
        customediosemimposto numeric,
        id_venda integer
      );
      CREATE TABLE logtroca (
        id bigserial PRIMARY KEY,
        id_loja integer,
        id_produto integer,
        quantidade numeric,
        datahora timestamptz,
        id_usuario integer,
        estoqueanterior numeric,
        estoqueatual numeric,
        id_tipoentradasaida integer,
        datamovimento date,
        id_motivotroca integer,
        observacaotroca text,
        custosemimposto numeric,
        custocomimposto numeric,
        customediosemimposto numeric,
        customediocomimposto numeric
      );
      CREATE TABLE balancoestoque (
        id_loja integer NOT NULL,
        id_balanco integer NOT NULL REFERENCES balanco(id),
        id_produto integer NOT NULL REFERENCES produto(id),
        quantidade numeric NOT NULL,
        custosemimposto numeric NOT NULL,
        custocomimposto numeric NOT NULL,
        id_tipobalancoestoque integer NOT NULL,
        customediocomimposto numeric NOT NULL,
        customediosemimposto numeric NOT NULL,
        quantidaderecontagem numeric,
        quantidadeconferencia numeric,
        posicaoestoquecongelamento numeric,
        UNIQUE (id_balanco, id_produto)
      );
      CREATE TABLE versao (
        id_programa integer PRIMARY KEY,
        versao text NOT NULL
      );
      CREATE TABLE logtransacao (
        id bigserial PRIMARY KEY,
        id_loja integer,
        referencia integer,
        id_formulario integer,
        id_tipotransacao integer,
        observacao text,
        datahora timestamptz,
        id_usuario integer,
        datamovimento date,
        ipterminal text,
        versao text,
        id_referencia integer,
        alteracao text
      );
      CREATE TABLE notasaidacoletor (
        id serial PRIMARY KEY,
        id_loja integer NOT NULL,
        id_produto integer NOT NULL,
        senha integer NOT NULL,
        data date NOT NULL,
        quantidade numeric(12, 3) NOT NULL,
        qtdembalagem integer NOT NULL,
        UNIQUE (id_loja, id_produto, senha, data)
      );
      CREATE TABLE audit_partial_effect (
        event_id uuid PRIMARY KEY
      );

      INSERT INTO tipoestoquebalanco VALUES (1, 'Loja');
      INSERT INTO balanco VALUES (77, 'Balanço auditoria', 1, 1, 0);
      INSERT INTO produto VALUES (191, 'Produto 191'), (192, 'Produto 192');
      INSERT INTO produtocomplemento VALUES
        (191, 1, 1, 5, 6, 5, 6, 100, 0),
        (192, 1, 1, 5, 6, 5, 6, 100, 0);
      INSERT INTO tipomotivotroca VALUES (1, 'Auditoria');
      INSERT INTO versao VALUES (0, 'AUDIT');
    `);
    await withEnvironment({ PDTCONNECT_BOOTSTRAP: 'true' }, async () => {
      await new PdtConnectBootstrapService(administration).onApplicationBootstrap();
    });

    const transactionLog = new TransactionLogService();
    const balanco = new BalancoService(pg, transactionLog);
    const balanceProcessor = new BalanceItemRecordedProcessor(balanco);
    const outgoingInvoice = new NotaFiscalSaidaService(pg, transactionLog);
    const outgoingInvoiceProcessor =
      new OutgoingInvoiceConferenceSubmittedProcessor(outgoingInvoice);
    const writeOff = new StockWriteOffService(
      pg,
      prisma,
      new StockMovementService(new StockFreezeResolverService(), new ProductAssociationResolverService()),
      transactionLog,
    );
    const processors: MobileSyncEventProcessor[] = [
      balanceProcessor,
      outgoingInvoiceProcessor,
      new StockWriteOffItemRecordedProcessor(writeOff),
    ];
    const receipts = new MobileSyncReceiptsRepository(pg, {} as never);
    service = new MobileSyncService(
      pg,
      receipts,
      {
        resolve: (type: string) =>
          processors.find((processor) => processor.canHandle(type)) ?? null,
      } as never,
    );
  });

  async function closeFixture() {
    if (resourcesClosed) return;
    resourcesClosed = true;
    try { await Promise.all([pool?.end(), runtimePool?.end(), prisma?.$disconnect()]); }
    finally { await fixture?.close(); }
  }

  afterAll(closeFixture);

  async function waitForLock({ blockerPid, waiterPid }: { blockerPid?: number; waiterPid?: number }) {
    if (!blockerPid && !waiterPid) throw new Error('A fixture connection must identify the expected lock');
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const result = await pool.query(`
        SELECT EXISTS (
          SELECT 1 FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
            AND ($1::integer IS NULL OR $1::integer = ANY(pg_blocking_pids(pid)))
            AND ($2::integer IS NULL OR pid = $2::integer)
        ) AS waiting
      `, [blockerPid ?? null, waiterPid ?? null]);
      if (result.rows[0].waiting) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('Expected PostgreSQL lock was not observed in the disposable database');
  }

  async function waitForBarrier(barrier: Barrier) {
    let timer: ReturnType<typeof setTimeout>;
    try {
      await Promise.race([
        barrier.arrived,
        new Promise<void>((_, reject) => { timer = setTimeout(() => reject(new Error('Processor did not reach its controlled barrier')), 5000); }),
      ]);
    } finally { clearTimeout(timer); }
  }

  it('isola ERP e PDT e recusa DDL na conexão de execução', async () => {
    const erp = (await runtimePool.query('SELECT current_database() AS name, current_user AS actor')).rows[0];
    const pdt = (await fixture.client.query('SELECT current_database() AS name')).rows[0];
    expect(erp.name).not.toBe(pdt.name);
    expect(erp.actor).toBe('pdt_runtime');
    await expect(runtimePool.query('CREATE TABLE public.fixture_forbidden_ddl (id integer)')).rejects.toMatchObject({ code: '42501' });
    await expect(runtimePool.query('CREATE TABLE pdtconnect.fixture_forbidden_ddl (id integer)')).rejects.toMatchObject({ code: '42501' });
    await expect(fixture.createDatabase('../../unowned')).rejects.toThrow('short local identifier');
    const column = await pool.query(`SELECT data_type FROM information_schema.columns WHERE table_schema='pdtconnect' AND table_name='mobile_event_receipts' AND column_name='receipt_id'`);
    expect(column.rows[0].data_type).toBe('text');
  });

  it('reexecuta o bootstrap real sem apagar ou reescrever um recibo confirmado', async () => {
    const response = await service.pushEvents(user, { events: [balanceEvent(900, 2)] });
    expect(response.summary.processed).toBe(1);
    const before = await pool.query('SELECT * FROM pdtconnect.mobile_event_receipts');
    await withEnvironment({ PDTCONNECT_BOOTSTRAP: 'true' }, async () => {
      await new PdtConnectBootstrapService(administration).onApplicationBootstrap();
    });
    expect((await pool.query('SELECT * FROM pdtconnect.mobile_event_receipts')).rows).toEqual(before.rows);
  });

  describe('Quebra e Perda', () => {
    beforeEach(async () => {
      await pool.query(`
        CREATE SCHEMA IF NOT EXISTS contabilidade;
        DROP TABLE IF EXISTS contabilidade.integracao, contabilidade.grupoeconomicoloja;
        CREATE TABLE contabilidade.integracao (data date, fiscal boolean);
        CREATE TABLE contabilidade.grupoeconomicoloja (id_loja integer, id_grupoeconomico integer);
        ALTER TABLE produto ADD COLUMN id_tipoembalagem integer DEFAULT 1,
          ADD COLUMN permitequebra boolean DEFAULT true, ADD COLUMN permiteperda boolean DEFAULT true,
          ADD COLUMN id_tipopiscofinscredito integer DEFAULT 19;
        ALTER TABLE produtocomplemento ADD COLUMN valoripi numeric DEFAULT 0,
          ADD COLUMN valoricmssubstituicao numeric DEFAULT 0, ADD COLUMN id_aliquotacredito integer,
          ADD COLUMN id_tipopiscofinscredito integer;
        CREATE TABLE tipomotivoquebra (id integer, descricao text, id_situacaocadastro integer, emitenota boolean);
        CREATE TABLE tipomotivoperda (LIKE tipomotivoquebra);
        CREATE TABLE dataprocessamento (id_loja integer, data date);
        CREATE TABLE parametro (id integer, descricao text);
        CREATE TABLE parametrovalor (id_parametro integer, id_loja integer, valor text);
        CREATE TABLE associado (id integer, id_produto integer, qtdembalagem numeric);
        CREATE TABLE associadoitem (id integer, id_associado integer, id_produto integer,
          qtdembalagem numeric, percentualcustoestoque numeric, aplicaestoque boolean);
        CREATE TABLE kit (id_produto integer);
        CREATE TABLE produtocongelado (id_loja integer, id_produto integer);
        CREATE TABLE loja (id integer, id_fornecedor integer);
        CREATE TABLE fornecedor (id integer, id_estado integer);
        CREATE TABLE produtoaliquota (id_produto integer, id_estado integer,
          id_aliquotacredito integer, id_aliquotacreditocusto integer);
        CREATE TABLE produtopiscofins (id_produto integer, id_grupoeconomico integer, id_piscofinscredito integer);
        CREATE TABLE aliquota (id integer, porcentagemfinal numeric);
        CREATE TABLE tipopiscofins (id integer, valorpis numeric, valorcofins numeric);
        CREATE TABLE quebra (
          id serial PRIMARY KEY, id_loja integer, id_produto integer, data date,
          id_tipomotivoquebra integer, quantidade numeric(12,3), observacao text, emitenota boolean,
          custocomimposto numeric, custosemimposto numeric, customediocomimposto numeric,
          customediosemimposto numeric, id_tipopiscofins integer, id_aliquota integer,
          valoripi numeric, valoricmssubstituicao numeric, valorbasepiscofins numeric(11,4),
          valorpis numeric(11,4), valorcofins numeric(11,4), id_notasaida bigint
        );
        CREATE TABLE perda (LIKE quebra INCLUDING ALL);
        ALTER TABLE perda ALTER COLUMN id DROP DEFAULT;
        ALTER TABLE perda ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY;
        ALTER TABLE perda RENAME COLUMN id_tipomotivoquebra TO id_tipomotivoperda;
        CREATE TABLE perdanotasaidaquantidadelancada (
          id_perda integer REFERENCES perda(id), id_notasaida integer, quantidadelancada numeric
        );
        INSERT INTO tipomotivoquebra VALUES (1, 'Motivo de auditoria', 1, true);
        INSERT INTO tipomotivoperda VALUES (1, 'Motivo de perda', 1, true);
        INSERT INTO dataprocessamento VALUES (1, '2026-02-05');
        INSERT INTO parametro VALUES (16, 'Estoque Congelado');
        INSERT INTO parametrovalor VALUES
          (16,1,'false'), (217,1,'true'), (322,1,'30'), (510,1,'true'), (511,1,'true'),
          (711,1,'16/03/2017'), (712,1,'01/05/2023');
        INSERT INTO loja VALUES (1, 1);
        INSERT INTO fornecedor VALUES (1, 35);
        INSERT INTO produtoaliquota VALUES (191, 35, 6, 6);
        INSERT INTO aliquota VALUES (6, 0);
        INSERT INTO tipopiscofins VALUES (19, 0, 0);
      `);
    });

    it('Perda usa tipo 20 e formulário 8 e recalcula tributos da linha existente apenas ao adicionar', async () => {
      const first = lossEvent(120, 'add');
      expect((await service.pushEvents(user, { events: [first] })).summary.processed).toBe(1);
      await pool.query(`
        UPDATE produtocomplemento SET customediocomimposto = 99 WHERE id_produto = 191;
        UPDATE aliquota SET porcentagemfinal = 12 WHERE id = 6;
        UPDATE tipopiscofins SET valorpis = 1.65, valorcofins = 7.60 WHERE id = 19;
      `);
      const second = lossEvent(121, 'add');
      expect((await service.pushEvents(user, { events: [second] })).summary.processed).toBe(1);
      expect((await service.pushEvents(user, { events: [second] })).summary.duplicates).toBe(1);
      const readLoss = () => pool.query(`
        SELECT quantidade, customediocomimposto, valorbasepiscofins, valorpis, valorcofins, data::text FROM perda
      `);
      const calculated = { quantidade: 2, customediocomimposto: 6, valorbasepiscofins: 5.28,
        valorpis: 0.0871, valorcofins: 0.4013, data: '2026-02-04' };
      expect((await readLoss()).rows).toEqual([calculated]);
      await pool.query('UPDATE tipopiscofins SET valorpis = 0, valorcofins = 0 WHERE id = 19');
      expect((await service.pushEvents(user, { events: [lossEvent(122, 'remove', [second.eventId])] })).summary.processed).toBe(1);
      expect((await readLoss()).rows).toEqual([{ ...calculated, quantidade: 1 }]);
      expect((await pool.query(`
        SELECT id_tipomovimentacao, id_tipoentradasaida, estoqueatual, datamovimento::text
        FROM logestoque ORDER BY id
      `)).rows).toEqual([
        { id_tipomovimentacao: 20, id_tipoentradasaida: 1, estoqueatual: 99, datamovimento: '2026-02-04' },
        { id_tipomovimentacao: 20, id_tipoentradasaida: 1, estoqueatual: 98, datamovimento: '2026-02-04' },
        { id_tipomovimentacao: 20, id_tipoentradasaida: 0, estoqueatual: 99, datamovimento: '2026-02-04' },
      ]);
      expect((await pool.query(`
        SELECT DISTINCT id_formulario, id_referencia, datamovimento::text FROM logtransacao
      `)).rows).toEqual([{ id_formulario: 8, id_referencia: 0, datamovimento: '2026-02-04' }]);
      expect((await pool.query('SELECT COUNT(*) AS total FROM quebra')).rows[0].total).toBe(0);
    });

    it('Perda protege lançamento com nota parcial e aplica a conversão do associado', async () => {
      await pool.query(`
        INSERT INTO associado VALUES (1, 191, 2);
        INSERT INTO associadoitem VALUES (1, 1, 192, 1, 0, true);
      `);
      expect((await service.pushEvents(user, { events: [lossEvent(123, 'add')] })).summary.processed).toBe(1);
      const note = await pool.connect();
      let transactionOpen = false;
      let removal: ReturnType<MobileSyncService['pushEvents']> | undefined;
      try {
        const blockerPid = (await note.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        await note.query('BEGIN');
        transactionOpen = true;
        await note.query('INSERT INTO perdanotasaidaquantidadelancada SELECT id, 123, 0.5 FROM perda');
        removal = service.pushEvents(user, { events: [lossEvent(124, 'remove')] });
        await waitForLock({ blockerPid });
        await note.query('COMMIT');
        transactionOpen = false;
        expect((await removal).acknowledgements[0].errorMessage).toContain('vinculada a nota de saída');
      } finally {
        if (transactionOpen) await note.query('ROLLBACK');
        await Promise.allSettled(removal ? [removal] : []);
        note.release();
      }
      expect((await pool.query('SELECT id_produto, estoque FROM produtocomplemento ORDER BY id_produto')).rows)
        .toEqual([{ id_produto: 191, estoque: 100 }, { id_produto: 192, estoque: 98 }]);
      expect((await pool.query('SELECT id_produto, quantidade FROM perda')).rows)
        .toEqual([{ id_produto: 191, quantidade: 1 }]);
      expect((await pool.query('SELECT COUNT(*) AS total FROM logestoque')).rows[0].total).toBe(1);
    });

    it('Perda usa os parâmetros 154, 319 e 1002 e mantém saldo e estoque em caso de recusa', async () => {
      await pool.query(`
        UPDATE produtocomplemento SET estoque = 0 WHERE id_produto = 191;
        INSERT INTO parametrovalor VALUES (154,1,'true'), (319,1,'0'), (1002,1,'false');
      `);
      const closedDate = await service.pushEvents(user, { events: [lossEvent(125, 'add')] });
      expect(closedDate.acknowledgements[0].errorMessage).toContain('fora do período');
      await pool.query("UPDATE parametrovalor SET valor = '90' WHERE id_parametro = 319");
      const noStock = await service.pushEvents(user, { events: [lossEvent(126, 'add')] });
      expect(noStock.acknowledgements[0].errorMessage).toContain('Estoque insuficiente');
      await pool.query("UPDATE parametrovalor SET valor = 'true' WHERE id_parametro = 1002");
      const onlyInvoice = await service.pushEvents(user, { events: [lossEvent(127, 'add')] });
      expect(onlyInvoice.acknowledgements[0].errorMessage).toContain('exige lançamento pelo VRMaster');
      expect((await pool.query('SELECT COUNT(*) AS total FROM perda')).rows[0].total).toBe(0);
      expect((await pool.query('SELECT COUNT(*) AS total FROM logestoque')).rows[0].total).toBe(0);
    });

    it('registra adição e remoção na mesma data, deduplica e restaura o estoque', async () => {
      const addition = breakageEvent(101, 'add');
      const removal = breakageEvent(102, 'remove', [addition.eventId]);
      const first = await service.pushEvents(user, { events: [removal] });
      expect(first.acknowledgements[0].errorCode).toBe('breakage_waiting_for_addition');
      expect((await service.pushEvents(user, { events: [addition] })).summary.processed).toBe(1);
      const results = await service.pushEvents(user, { events: [addition, removal] });
      expect(results.acknowledgements.map((ack) => ack.status)).toEqual(['duplicate', 'processed']);
      expect((await pool.query('SELECT quantidade, emitenota, observacao, data::text FROM quebra')).rows)
        .toEqual([{ quantidade: 0, emitenota: true, observacao: 'TESTE', data: '2026-02-04' }]);
      expect((await pool.query(`
        SELECT id_tipomovimentacao, id_tipoentradasaida, estoqueanterior, estoqueatual,
          datamovimento::text FROM logestoque ORDER BY id
      `)).rows).toEqual([
        { id_tipomovimentacao: 29, id_tipoentradasaida: 1, estoqueanterior: 100, estoqueatual: 99, datamovimento: '2026-02-04' },
        { id_tipomovimentacao: 29, id_tipoentradasaida: 0, estoqueanterior: 99, estoqueatual: 100, datamovimento: '2026-02-04' },
      ]);
      expect((await pool.query(`
        SELECT DISTINCT id_formulario, id_referencia, id_usuario, datamovimento::text FROM logtransacao
      `)).rows).toEqual([{ id_formulario: 18, id_referencia: 0, id_usuario: 501, datamovimento: '2026-02-04' }]);
    });

    it('aguarda todas as adições locais da remoção e propaga rejeição definitiva', async () => {
      const first = breakageEvent(110, 'add');
      const second = breakageEvent(111, 'add');
      const removal = breakageEvent(112, 'remove', [first.eventId, second.eventId]);
      expect((await service.pushEvents(user, { events: [second] })).summary.processed).toBe(1);
      expect((await service.pushEvents(user, { events: [removal] })).acknowledgements[0].errorCode)
        .toBe('breakage_waiting_for_addition');
      const invalidAddition = { ...first, payload: { ...first.payload, quantityInput: 0.5 } };
      expect((await service.pushEvents(user, { events: [invalidAddition] })).summary.permanentErrors).toBe(1);
      expect((await service.pushEvents(user, { events: [removal] })).acknowledgements[0].errorCode)
        .toBe('breakage_addition_rejected');
      expect((await pool.query('SELECT quantidade FROM quebra')).rows[0].quantidade).toBe(1);
    });

    it('usa o produto associado no estoque e o produto coletado para acumular e calcular tributos', async () => {
      await pool.query(`
        INSERT INTO associado VALUES (1, 191, 2);
        INSERT INTO associadoitem VALUES (1, 1, 192, 1, 0, true);
        UPDATE aliquota SET porcentagemfinal = 12;
        UPDATE tipopiscofins SET valorpis = 1.65, valorcofins = 7.60;
        UPDATE produtocomplemento SET valoripi = 0.5, valoricmssubstituicao = 0.2 WHERE id_produto = 191;
      `);
      const results = await Promise.all([103, 104, 105].map((index) =>
        service.pushEvents(user, { events: [breakageEvent(index, 'add')] }),
      ));
      expect(results.every((result) => result.acknowledgements[0].status === 'processed')).toBe(true);
      expect((await pool.query('SELECT id_produto, estoque FROM produtocomplemento ORDER BY id_produto')).rows)
        .toEqual([{ id_produto: 191, estoque: 100 }, { id_produto: 192, estoque: 94 }]);
      expect((await pool.query(`
        SELECT id_produto, quantidade, valorbasepiscofins, valorpis, valorcofins FROM quebra
      `)).rows).toEqual([{ id_produto: 191, quantidade: 3, valorbasepiscofins: 5.78, valorpis: 0.0838, valorcofins: 0.3861 }]);
    });

    it('desfaz estoque e logs ao recusar saldo, nota vinculada e falha de auditoria', async () => {
      const rejected = await service.pushEvents(user, { events: [breakageEvent(106, 'remove')] });
      expect(rejected.acknowledgements[0].status).toBe('permanent_error');
      expect((await service.pushEvents(user, { events: [breakageEvent(107, 'add')] })).summary.processed).toBe(1);
      await pool.query('UPDATE quebra SET id_notasaida = 123');
      expect((await service.pushEvents(user, { events: [breakageEvent(108, 'remove')] })).summary.permanentErrors).toBe(1);
      await pool.query('UPDATE quebra SET id_notasaida = NULL; ALTER TABLE logtransacao ADD CHECK (id_formulario <> 18) NOT VALID;');
      expect((await service.pushEvents(user, { events: [breakageEvent(109, 'remove')] })).summary.temporaryErrors).toBe(1);
      expect((await pool.query('SELECT estoque FROM produtocomplemento WHERE id_produto = 191')).rows[0].estoque).toBe(99);
      expect((await pool.query('SELECT quantidade FROM quebra')).rows[0].quantidade).toBe(1);
      expect((await pool.query('SELECT count(*) AS total FROM logestoque')).rows[0].total).toBe(1);
    });

    it('recusa data fiscal fechada, loja fora da permissão e estoque congelado sem efeitos', async () => {
      await pool.query("INSERT INTO contabilidade.integracao VALUES ('2026-02-04', true)");
      const closed = await service.pushEvents(user, { events: [breakageEvent(113, 'add')] });
      expect(closed.acknowledgements[0].errorMessage).toContain('integração fiscal');
      const denied = await service.pushEvents(user, { events: [{ ...breakageEvent(114, 'add'), storeId: 2 }] });
      expect(denied.acknowledgements[0].errorCode).toBe('breakage_store_forbidden');
      await pool.query('DELETE FROM contabilidade.integracao; INSERT INTO produtocongelado VALUES (1, 191)');
      const frozen = await service.pushEvents(user, { events: [breakageEvent(115, 'add')] });
      expect(frozen.acknowledgements[0].status).toBe('temporary_error');
      expect((await pool.query('SELECT COUNT(*) AS total FROM quebra')).rows[0].total).toBe(0);
      expect((await pool.query('SELECT COUNT(*) AS total FROM logestoque')).rows[0].total).toBe(0);
    });
  });

  it('duas requisições simultâneas do mesmo eventId produzem um receipt e um efeito', async () => {
    const current = balanceEvent(1, 3);
    const responses = await Promise.all([
      service.pushEvents(user, { events: [current] }),
      service.pushEvents(user, { events: [current] }),
    ]);

    expect(
      responses.map((response) => response.acknowledgements[0].status).sort(),
    ).toEqual(['duplicate', 'processed']);
    expect(
      Number(
        (await pool.query(`SELECT COUNT(*) AS total FROM pdtconnect.mobile_event_receipts`))
          .rows[0].total,
      ),
    ).toBe(1);
    expect(
      Number((await pool.query(`SELECT quantidade FROM balancoestoque`)).rows[0].quantidade),
    ).toBe(3);
  });

  it('receipt legado em processing é bloqueado e retomado sem criar outro receipt', async () => {
    const current = balanceEvent(2, 4);
    const payloadHash = (
      service as unknown as {
        computePayloadHash: (event: ReturnType<typeof balanceEvent>) => string;
      }
    ).computePayloadHash(current);
    await pool.query(
      `
        INSERT INTO pdtconnect.mobile_event_receipts (
          receipt_id, event_id, event_type, aggregate_type, aggregate_key,
          store_id, user_id, device_id, schema_version, payload_hash,
          request_payload_json, status, created_at, updated_at
        ) VALUES (
          '10000000-0000-4000-8000-000000000002', $1::uuid,
          $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb,
          'processing', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'
        )
      `,
      [
        current.eventId,
        current.eventType,
        current.aggregateType,
        current.aggregateKey,
        current.storeId,
        user.id,
        current.deviceId,
        current.schemaVersion,
        payloadHash,
        JSON.stringify(current),
      ],
    );

    const response = await service.pushEvents(user, { events: [current] });

    expect(response.acknowledgements[0].status).toBe('processed');
    expect(
      Number(
        (await pool.query(`SELECT COUNT(*) AS total FROM pdtconnect.mobile_event_receipts`))
          .rows[0].total,
      ),
    ).toBe(1);
    expect(
      (await pool.query(`SELECT status FROM pdtconnect.mobile_event_receipts`)).rows[0]
        .status,
    ).toBe('processed');
    expect(
      Number((await pool.query(`SELECT quantidade FROM balancoestoque`)).rows[0].quantidade),
    ).toBe(4);
  });

  it('vinte eventIds preservam a soma algébrica no mesmo item sem duplicar linha', async () => {
    const increments = [3, -1, 2, 5, -2, 1, 4, -3, 2, 1, -1, 6, -4, 2, 3, -2, 1, 5, -3, 4];
    const expected = increments.reduce((sum, value) => sum + value, 0);

    const responses = await Promise.all(
      increments.map((increment, index) =>
        service.pushEvents(user, {
          events: [balanceEvent(index + 10, increment)],
        }),
      ),
    );

    expect(
      responses.every(
        (response) => response.acknowledgements[0].status === 'processed',
      ),
    ).toBe(true);
    const rows = await pool.query(`
      SELECT quantidade FROM balancoestoque
      WHERE id_balanco = 77 AND id_produto = 191
    `);
    expect(rows.rowCount).toBe(1);
    expect(Number(rows.rows[0].quantidade)).toBe(expected);
    expect(
      Number(
        (await pool.query(`SELECT COUNT(*) AS total FROM pdtconnect.mobile_event_receipts`))
          .rows[0].total,
      ),
    ).toBe(20);
  });

  it('primeira inserção simultânea converge para uma linha com soma exata', async () => {
    await Promise.all([
      service.pushEvents(user, { events: [balanceEvent(40, 2)] }),
      service.pushEvents(user, { events: [balanceEvent(41, 3)] }),
    ]);

    const rows = await pool.query(`
      SELECT quantidade FROM balancoestoque
      WHERE id_balanco = 77 AND id_produto = 191
    `);
    expect(rows.rowCount).toBe(1);
    expect(Number(rows.rows[0].quantidade)).toBe(5);
  });

  it('produtos diferentes alcançam a seção crítica em paralelo', async () => {
    let arrivals = 0;
    let releaseBoth = () => undefined;
    const bothArrived = new Promise<void>((resolve) => {
      releaseBoth = resolve;
    });
    const transactionLog = {
      register: async (_input: unknown, client: PoolClient) => {
        arrivals += 1;
        if (arrivals === 2) releaseBoth();
        let timeout: ReturnType<typeof setTimeout> | null = null;
        try {
          await Promise.race([
            bothArrived,
            new Promise((_, reject) => {
              timeout = setTimeout(
                () => reject(new Error('global_lock_detected')),
                2_000,
              );
            }),
          ]);
        } finally {
          if (timeout) clearTimeout(timeout);
        }
        await client.query(`
          INSERT INTO logtransacao (versao, datahora) VALUES ('AUDIT', NOW())
        `);
      },
    } as unknown as TransactionLogService;
    const balanco = new BalancoService(pg, transactionLog);
    const processor = new BalanceItemRecordedProcessor(balanco);
    const concurrentService = new MobileSyncService(
      pg,
      new MobileSyncReceiptsRepository(pg, {} as never),
      { resolve: () => processor } as never,
    );

    await Promise.all([
      concurrentService.pushEvents(user, { events: [balanceEvent(50, 1, 191)] }),
      concurrentService.pushEvents(user, { events: [balanceEvent(51, 1, 192)] }),
    ]);

    expect(arrivals).toBe(2);
    const rows = await pool.query(`
      SELECT id_produto, quantidade FROM balancoestoque ORDER BY id_produto
    `);
    expect(rows.rows.map((row) => [row.id_produto, Number(row.quantidade)])).toEqual([
      [191, 1],
      [192, 1],
    ]);
  });

  it('finalização aguarda lançamento iniciado e lançamento posterior é rejeitado', async () => {
    const entered = controlledBarrier();
    const canFinish = controlledBarrier();
    const transactionLog = {
      register: async () => {
        entered.release();
        await canFinish.arrived;
      },
    } as unknown as TransactionLogService;
    const balanco = new BalancoService(pg, transactionLog);
    const processor = new BalanceItemRecordedProcessor(balanco);
    const lockingService = new MobileSyncService(
      pg,
      new MobileSyncReceiptsRepository(pg, {} as never),
      { resolve: () => processor } as never,
    );

    const finalizer = await pool.connect();
    const waiterPid = (await finalizer.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const recording = lockingService.pushEvents(user, { events: [balanceEvent(60, 1)] });
    let finalization: Promise<unknown> | undefined;
    let finalized = false;
    try {
      await waitForBarrier(entered);
      finalization = finalizer.query(`UPDATE balanco SET id_situacaobalanco = 1 WHERE id = 77`).then(() => {
        finalized = true;
      });
      await waitForLock({ waiterPid });
      expect(finalized).toBe(false);
      canFinish.release();
      await recording;
      await finalization;
      expect(finalized).toBe(true);
    } finally {
      canFinish.release();
      await Promise.allSettled(finalization ? [recording, finalization] : [recording]);
      finalizer.release();
    }

    const after = await service.pushEvents(user, {
      events: [balanceEvent(61, 1)],
    });
    expect(after.acknowledgements[0].status).toBe('permanent_error');
    expect(
      Number((await pool.query(`SELECT quantidade FROM balancoestoque`)).rows[0].quantidade),
    ).toBe(1);
  });

  it('savepoint remove escrita parcial antes de persistir receipt de erro', async () => {
    const partialProcessor: MobileSyncEventProcessor = {
      canHandle: () => true,
      process: async (context) => {
        await context.client.query(
          `INSERT INTO audit_partial_effect (event_id) VALUES ($1::uuid)`,
          [context.event.eventId],
        );
        throw new Error('controlled_processor_failure');
      },
    };
    const partialService = new MobileSyncService(
      pg,
      new MobileSyncReceiptsRepository(pg, {} as never),
      { resolve: () => partialProcessor } as never,
    );

    const response = await partialService.pushEvents(user, {
      events: [balanceEvent(70, 1)],
    });

    expect(response.acknowledgements[0].status).toBe('temporary_error');
    expect(
      Number((await pool.query(`SELECT COUNT(*) AS total FROM audit_partial_effect`)).rows[0].total),
    ).toBe(0);
    expect(
      (await pool.query(`SELECT status FROM pdtconnect.mobile_event_receipts`)).rows[0]
        .status,
    ).toBe('temporary_error');
  });

  it('resposta perdida após commit e retry mantêm um único efeito', async () => {
    const current = balanceEvent(80, 2);
    await service.pushEvents(user, { events: [current] });
    const retry = await service.pushEvents(user, { events: [current] });

    expect(retry.acknowledgements[0].status).toBe('duplicate');
    expect(
      Number((await pool.query(`SELECT quantidade FROM balancoestoque`)).rows[0].quantidade),
    ).toBe(2);
    expect(
      Number(
        (await pool.query(`SELECT COUNT(*) AS total FROM pdtconnect.mobile_event_receipts`))
          .rows[0].total,
      ),
    ).toBe(1);
  });

  it('reabre a outbox Mobile e confirma o recibo original após perder a resposta HTTP', async () => {
    const temp = await realpath(tmpdir());
    const root = await mkdtemp(join(temp, 'pdt-transmission-'));
    let app: INestApplication | undefined;
    let client: ReturnType<typeof openTransmissionClient> | undefined;
    try {
      const installationId = randomUUID();
      const device = await prisma.mobileDevice.create({ data: {
        installationId, name: 'Synthetic transmission device', platform: 'android',
        stores: { create: { storeId: 1 } },
      } });
      const secret = randomBytes(32).toString('hex');
      const jwt = new JwtService({ secret });
      const config = new ConfigService({ MOBILE_DEVICE_JWT_SECRET: secret, MOBILE_DEVICE_AUTH_SECRET: secret });
      const module = await Test.createTestingModule({
        imports: [PassportModule],
        controllers: [DeviceSyncController],
        providers: [
          { provide: DeviceJwtStrategy, useValue: new DeviceJwtStrategy(config, prisma) },
          { provide: MobileDeviceService, useValue: new MobileDeviceService(prisma, pg, jwt, config) },
          { provide: MobileSyncService, useValue: service },
          { provide: MobileSyncCatalogService, useValue: {} },
          { provide: StockWriteOffService, useValue: {} },
        ],
      }).compile();
      app = module.createNestApplication({ logger: false });
      configureHttp(app);
      let lostResponse: MobileSyncPushResponseEntity | undefined;
      app.use((request: Request, response: Response, next: NextFunction) => {
        if (request.method === 'POST' && request.path === '/api/mobile/sync/outbox') {
          const sendJson = response.json.bind(response);
          response.json = (body: MobileSyncPushResponseEntity) => {
            if (response.statusCode === 200 && !lostResponse) {
              lostResponse = body;
              request.socket.destroy();
              return response;
            }
            return sendJson(body);
          };
        }
        next();
      });
      await app.listen(0, '127.0.0.1');
      const apiUrl = `${await app.getUrl()}/api`;
      const event = { ...balanceEvent(81, 2), deviceId: installationId };
      const unauthenticated = await fetch(`${apiUrl}/mobile/sync/outbox`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ events: [event] }), signal: AbortSignal.timeout(5000),
      });
      expect(unauthenticated.status).toBe(401);
      await unauthenticated.body?.cancel();
      const token = jwt.sign({
        typ: 'device', sub: device.id, deviceId: device.id, installationId,
        tokenVersion: device.tokenVersion, scopes: DEVICE_SYNC_SCOPES,
      }, { expiresIn: '5m' });

      const open = () => openTransmissionClient({ filename: join(root, 'pdt-connect.db'), apiUrl, token });
      client = open();
      const payloadJson = JSON.stringify(event.payload);
      const createdAt = new Date().toISOString();
      await client.outbox.insertSyncOutboxEvent({
        ...event, userId: user.id, payloadJson,
        payloadHash: createHash('sha256').update(payloadJson).digest('hex'), createdAt, updatedAt: createdAt,
      });
      const jobId = randomUUID();
      const snapshot = await client.jobs.createTransmissionJobSnapshot({
        jobId, routineCode: 'balance', routineLabel: 'Balanço', eventTypePrefix: event.eventType,
        storeId: event.storeId, triggeredByUserId: user.id, triggerSource: 'user', createdAt,
      });
      expect(snapshot).toMatchObject({ created: true, job: { job_id: jobId, total_items: 1 } });
      const run = (executionId: string) => client.engine.executePersistedTransmissionJob({ jobId, executionId });
      expect(await run('first-execution')).toMatchObject({ state: 'retry', shouldNativeRetry: true });
      const firstAck = lostResponse?.acknowledgements[0];
      expect(firstAck).toMatchObject({ eventId: event.eventId, status: 'processed' });
      const readServer = async () => (await pool.query(`
        SELECT receipt_id, event_id::text, user_id, store_id, status,
          (SELECT quantidade::int FROM balancoestoque WHERE id_balanco=77 AND id_produto=191) AS quantity
        FROM pdtconnect.mobile_event_receipts
      `)).rows;
      const committed = await readServer();
      expect(committed).toEqual([{
        receipt_id: firstAck?.receiptId, event_id: event.eventId, user_id: user.id,
        store_id: event.storeId, status: 'processed', quantity: 2,
      }]);
      expect(client.requests).toEqual([{ events: [event] }]);
      client.close();
      client = undefined;

      client = open();
      const waiting = await client.outbox.getSyncOutboxEventById(event.eventId);
      expect(waiting).toMatchObject({ status: 'failed', failure_class: 'temporary',
        attempt_count: 1, payload_json: payloadJson, server_receipt_id: null });
      expect(await client.jobs.getTransmissionJobById(jobId)).toMatchObject({
        status: 'waiting_network', transmitted_items: 0, pending_items: 1,
      });
      const backoff = Date.parse(waiting.next_attempt_at) - Date.parse(waiting.updated_at);
      expect(backoff).toBeGreaterThanOrEqual(15_000);
      expect(backoff).toBeLessThan(30_000);
      await delay(Math.max(0, Date.parse(waiting.next_attempt_at) - Date.now()) + 10);

      expect(await run('second-execution')).toMatchObject({ state: 'success', shouldNativeRetry: false });
      expect(client.requests).toEqual([{ events: [event] }]);
      expect(await readServer()).toEqual(committed);
      expect(await client.outbox.getSyncOutboxEventById(event.eventId)).toMatchObject({
        status: 'success', failure_class: 'none', attempt_count: 2, payload_json: payloadJson,
        server_ack_status: 'duplicate', server_receipt_id: firstAck?.receiptId,
        server_processed_at: firstAck?.processedAt, lease_expires_at: null,
      });
      expect(await client.database.getFirstAsync('SELECT status FROM transmission_job_items WHERE job_id = ?', jobId))
        .toEqual({ status: 'transmitted' });
      expect(await client.jobs.getTransmissionJobById(jobId)).toMatchObject({
        status: 'success', transmitted_items: 1, pending_items: 0, failed_items: 0, progress_percent: 100,
      });
    } finally {
      try { client?.close(); }
      finally {
        // The PostgreSQL pool and Prisma client belong to the outer test suite.
        try { await app?.close(); }
        finally {
          expect(dirname(await realpath(root))).toBe(temp);
          await rm(root, { recursive: true, force: true });
        }
      }
    }
  });

  it('NF Saída agrupa coletas, insere o Total com desconto e gera um log por produto', async () => {
    const totalComDescontoDasCaixas = 1 * 10 - 1 * 1;
    const current = outgoingInvoiceEvent(900, [
      { id_produto: 191, total: totalComDescontoDasCaixas, qtdembalagem: 10 },
      { id_produto: 191, total: 1.5, qtdembalagem: 10 },
      { id_produto: 192, total: 2, qtdembalagem: 1 },
    ]);

    const response = await service.pushEvents(user, { events: [current] });

    expect(response.acknowledgements[0].status).toBe('processed');
    const collected = await pool.query(`
      SELECT
        id_produto,
        quantidade,
        qtdembalagem,
        data = CURRENT_DATE AS data_definida_pelo_banco
      FROM notasaidacoletor
      ORDER BY id_produto
    `);
    expect(
      collected.rows.map((row) => ({
        productId: row.id_produto,
        quantity: Number(row.quantidade),
        packageQuantity: Number(row.qtdembalagem),
        databaseDate: row.data_definida_pelo_banco,
      })),
    ).toEqual([
      {
        productId: 191,
        quantity: 10.5,
        packageQuantity: 10,
        databaseDate: true,
      },
      {
        productId: 192,
        quantity: 2,
        packageQuantity: 1,
        databaseDate: true,
      },
    ]);

    const logs = await pool.query(`
      SELECT
        referencia,
        id_formulario,
        id_tipotransacao,
        observacao,
        id_usuario,
        datamovimento = CURRENT_DATE AS data_definida_pelo_banco,
        versao,
        id_referencia,
        alteracao
      FROM logtransacao
      ORDER BY referencia
    `);
    expect(logs.rows).toEqual([
      expect.objectContaining({
        referencia: 191,
        id_formulario: 699,
        id_tipotransacao: 0,
        observacao: 'VR MOBILE(COLETOR)',
        id_usuario: 501,
        data_definida_pelo_banco: true,
        versao: 'VERSAO APP: 2.7.0',
        id_referencia: 191,
        alteracao: null,
      }),
      expect.objectContaining({
        referencia: 192,
        id_referencia: 192,
      }),
    ]);
  });

  it('NF Saída soma linha existente, deduplica retry e aceita outro evento na mesma chave', async () => {
    await pool.query(`
      INSERT INTO notasaidacoletor (
        id_loja, id_produto, senha, data, quantidade, qtdembalagem
      ) VALUES (1, 191, 123, CURRENT_DATE, 5, 1)
    `);
    const firstEvent = outgoingInvoiceEvent(910, [
      { id_produto: 191, total: 3, qtdembalagem: 2 },
    ]);

    const first = await service.pushEvents(user, { events: [firstEvent] });
    const retry = await service.pushEvents(user, { events: [firstEvent] });

    expect(first.acknowledgements[0].status).toBe('processed');
    expect(retry.acknowledgements[0].status).toBe('duplicate');
    expect(
      Number(
        (
          await pool.query(`
            SELECT quantidade FROM notasaidacoletor
            WHERE id_loja = 1 AND id_produto = 191
              AND senha = 123 AND data = CURRENT_DATE
          `)
        ).rows[0].quantidade,
      ),
    ).toBe(8);
    expect(
      Number((await pool.query(`SELECT COUNT(*) AS total FROM logtransacao`)).rows[0].total),
    ).toBe(1);

    const secondEvent = outgoingInvoiceEvent(911, [
      { id_produto: 191, total: 4, qtdembalagem: 5 },
    ]);
    const second = await service.pushEvents(user, { events: [secondEvent] });

    expect(second.acknowledgements[0].status).toBe('processed');
    const persisted = (
      await pool.query(`
        SELECT quantidade, qtdembalagem FROM notasaidacoletor
        WHERE id_loja = 1 AND id_produto = 191
          AND senha = 123 AND data = CURRENT_DATE
      `)
    ).rows[0];
    expect(Number(persisted.quantidade)).toBe(12);
    expect(Number(persisted.qtdembalagem)).toBe(5);
    expect(
      Number((await pool.query(`SELECT COUNT(*) AS total FROM logtransacao`)).rows[0].total),
    ).toBe(2);
    expect(
      Number(
        (
          await pool.query(`
            SELECT COUNT(*) AS total
            FROM pdtconnect.mobile_event_receipts
          `)
        ).rows[0].total,
      ),
    ).toBe(2);
  });

  it('NF Saída reverte upsert e logs quando o log falha', async () => {
    let logAttempts = 0;
    const failingLog = {
      register: async (_input: unknown, client: PoolClient) => {
        logAttempts += 1;
        await client.query(`
          INSERT INTO logtransacao (
            id_loja, referencia, versao, datahora, datamovimento
          ) VALUES (1, 191, 'PARCIAL', CURRENT_TIMESTAMP, CURRENT_DATE)
        `);
        throw new Error('controlled_outgoing_invoice_log_failure');
      },
    } as unknown as TransactionLogService;
    const outgoingInvoice = new NotaFiscalSaidaService(pg, failingLog);
    const processor =
      new OutgoingInvoiceConferenceSubmittedProcessor(outgoingInvoice);
    const failingService = new MobileSyncService(
      pg,
      new MobileSyncReceiptsRepository(pg, {} as never),
      { resolve: () => processor } as never,
    );
    const current = outgoingInvoiceEvent(920, [
      { id_produto: 191, total: 9, qtdembalagem: 10 },
    ]);

    const response = await failingService.pushEvents(user, {
      events: [current],
    });

    expect(response.acknowledgements[0].status).toBe('temporary_error');
    expect(logAttempts).toBe(1);
    expect(
      Number(
        (await pool.query(`SELECT COUNT(*) AS total FROM notasaidacoletor`)).rows[0]
          .total,
      ),
    ).toBe(0);
    expect(
      Number((await pool.query(`SELECT COUNT(*) AS total FROM logtransacao`)).rows[0].total),
    ).toBe(0);
    expect(
      (
        await pool.query(
          `
            SELECT status FROM pdtconnect.mobile_event_receipts
            WHERE event_id = $1::uuid
          `,
          [current.eventId],
        )
      ).rows[0].status,
    ).toBe('temporary_error');
  });

  it('vinte movimentos simultâneos no mesmo estoque preservam todos os deltas', async () => {
    const stockMovement = new StockMovementService(
      { isStockFrozen: async () => false } as never,
      {
        resolveStockMovement: async () => null,
        listCostAssociations: async () => [],
      } as never,
    );

    await Promise.all(
      Array.from({ length: 20 }, () =>
        pg.transaction((client) =>
          stockMovement.applyMovement(
            {
              storeId: 1,
              originalProductId: 191,
              codigoUsuarioVrMaster: 501,
              movementTypeId: 11,
              quantity: 1,
              stockEntryType: 1,
              updateCost: false,
              stockObservation: 'AUDIT CONCURRENCY',
            },
            client,
          ),
        ),
      ),
    );

    expect(
      Number(
        (
          await pool.query(
            `SELECT estoque FROM produtocomplemento WHERE id_produto = 191`,
          )
        ).rows[0].estoque,
      ),
    ).toBe(80);
    expect(
      Number((await pool.query(`SELECT COUNT(*) AS total FROM logestoque`)).rows[0].total),
    ).toBe(20);
  });

  it('vinte trocas simultâneas preservam estoque e acumulador do mesmo produto', async () => {
    const stockMovement = new StockMovementService(
      { isStockFrozen: async () => false } as never,
      {
        resolveStockMovement: async () => null,
        listCostAssociations: async () => [],
      } as never,
    );
    const troca = new TrocaService(pg, stockMovement, new TransactionLogService());

    await Promise.all(
      Array.from({ length: 20 }, () =>
        pg.transaction((client) =>
          troca.registerMobileEntry(
            {
              storeId: 1,
              productId: 191,
              reasonId: 1,
              signedQuantity: 1,
              totalQuantity: 1,
              quantityInput: 1,
              packageCount: 1,
              codigoUsuarioVrMaster: 501,
            },
            client,
          ),
        ),
      ),
    );

    const product = (
      await pool.query(`
        SELECT estoque, troca FROM produtocomplemento WHERE id_produto = 191
      `)
    ).rows[0];
    expect(Number(product.estoque)).toBe(80);
    expect(Number(product.troca)).toBe(20);
    expect(
      Number((await pool.query(`SELECT COUNT(*) AS total FROM logtroca`)).rows[0].total),
    ).toBe(20);
  });
});
