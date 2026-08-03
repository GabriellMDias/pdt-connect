import type { PoolClient } from "pg";
import { PgService } from "./pg.service";

function createService(query: jest.Mock) {
  const release = jest.fn();
  const client = { query, release } as unknown as PoolClient;
  const service = Object.create(PgService.prototype) as PgService;
  Object.defineProperty(service, "pool", {
    value: { connect: jest.fn().mockResolvedValue(client) },
  });
  return { service, release };
}

describe("PgService.transaction", () => {
  it("devolve o ACK montado somente depois do COMMIT", async () => {
    const order: string[] = [];
    const query = jest.fn().mockImplementation(async (sql: string) => {
      order.push(sql);
      return { rows: [], rowCount: 0 };
    });
    const { service, release } = createService(query);

    const result = await service.transaction(async (client) => {
      await client.query("BUSINESS EFFECT");
      order.push("ACK BUILT");
      return { status: "processed" };
    });
    order.push("ACK RETURNED");

    expect(result).toEqual({ status: "processed" });
    expect(order).toEqual([
      "BEGIN",
      "BUSINESS EFFECT",
      "ACK BUILT",
      "COMMIT",
      "ACK RETURNED",
    ]);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("falha de COMMIT rejeita a chamada e tenta ROLLBACK sem retornar sucesso", async () => {
    const query = jest.fn().mockImplementation(async (sql: string) => {
      if (sql === "COMMIT") throw new Error("commit_failed");
      return { rows: [], rowCount: 0 };
    });
    const { service, release } = createService(query);

    await expect(
      service.transaction(async () => ({ status: "processed" })),
    ).rejects.toThrow("commit_failed");

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN",
      "COMMIT",
      "ROLLBACK",
    ]);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("erro do callback executa ROLLBACK e propaga a falha", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 });
    const { service } = createService(query);

    await expect(
      service.transaction(async () => {
        throw new Error("processor_failed");
      }),
    ).rejects.toThrow("processor_failed");

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN",
      "ROLLBACK",
    ]);
  });
});
