import { Pool, type PoolClient } from 'pg';
import { BalancoService } from 'src/adm/balanco/balanco.service';
import { NotaFiscalSaidaService } from 'src/adm/nota-fiscal-saida/nota-fiscal-saida.service';
import { TrocaService } from 'src/adm/troca/troca.service';
import { PgService } from 'src/db/pg/pg.service';
import { StockMovementService } from 'src/stock-movement/stock-movement.service';
import { TransactionLogService } from 'src/stock-movement/transaction-log.service';
import { BalanceItemRecordedProcessor } from './processors/balance-item-recorded.processor';
import { OutgoingInvoiceConferenceSubmittedProcessor } from './processors/outgoing-invoice-conference-submitted.processor';
import { MobileSyncService } from './mobile-sync.service';
import { MobileSyncReceiptsRepository } from './mobile-sync.receipts.repository';
import type { MobileSyncEventProcessor } from './mobile-sync.types';

const auditDatabaseUrl = process.env.PDT_AUDIT_PG_URL;
const describePostgres = auditDatabaseUrl ? describe : describe.skip;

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

describePostgres('MobileSync + Balanço em PostgreSQL real', () => {
  let pool: Pool;
  let pg: PgService;
  let service: MobileSyncService;

  beforeAll(async () => {
    const parsed = new URL(auditDatabaseUrl!);
    if (
      !['127.0.0.1', 'localhost'].includes(parsed.hostname) ||
      parsed.pathname !== '/pdt_audit'
    ) {
      throw new Error(
        'PDT_AUDIT_PG_URL deve apontar exclusivamente para localhost/pdt_audit.',
      );
    }
    pool = new Pool({ connectionString: auditDatabaseUrl, max: 30 });
    pg = Object.create(PgService.prototype) as PgService;
    Object.defineProperty(pg, 'pool', { value: pool });
  });

  beforeEach(async () => {
    await pool.query(`
      DROP SCHEMA IF EXISTS pdtconnect CASCADE;
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      CREATE SCHEMA pdtconnect;

      CREATE TABLE pdtconnect.mobile_event_receipts (
        receipt_id uuid PRIMARY KEY,
        event_id uuid NOT NULL,
        event_type text NOT NULL,
        aggregate_type text,
        aggregate_key text,
        store_id integer,
        user_id integer NOT NULL,
        device_id text,
        schema_version integer NOT NULL,
        payload_hash text NOT NULL,
        request_payload_json jsonb NOT NULL,
        response_payload_json jsonb,
        status text NOT NULL,
        error_code text,
        error_message text,
        processed_at timestamptz,
        created_at timestamptz NOT NULL,
        updated_at timestamptz NOT NULL
      );
      CREATE UNIQUE INDEX uq_mobile_event_receipts_event_id
        ON pdtconnect.mobile_event_receipts(event_id);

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

    const transactionLog = new TransactionLogService();
    const balanco = new BalancoService(pg, transactionLog);
    const balanceProcessor = new BalanceItemRecordedProcessor(balanco);
    const outgoingInvoice = new NotaFiscalSaidaService(pg, transactionLog);
    const outgoingInvoiceProcessor =
      new OutgoingInvoiceConferenceSubmittedProcessor(outgoingInvoice);
    const processors: MobileSyncEventProcessor[] = [
      balanceProcessor,
      outgoingInvoiceProcessor,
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

  afterAll(async () => {
    await pool.end();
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

    const recording = lockingService.pushEvents(user, {
      events: [balanceEvent(60, 1)],
    });
    await entered.arrived;
    let finalized = false;
    const finalization = pool
      .query(`UPDATE balanco SET id_situacaobalanco = 1 WHERE id = 77`)
      .then(() => {
        finalized = true;
      });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(finalized).toBe(false);

    canFinish.release();
    await recording;
    await finalization;
    expect(finalized).toBe(true);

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
