import type { PoolClient } from "pg";
import { MobileSyncReceiptsRepository } from "./mobile-sync.receipts.repository";

describe("MobileSyncReceiptsRepository", () => {
  const repository = new MobileSyncReceiptsRepository({} as never, {} as never);

  it("findByEventId bloqueia a linha pelo eventId técnico", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 });

    await repository.findByEventId(
      "6d35fc53-c87e-4766-b3f6-70d43f112f8c",
      { query } as unknown as PoolClient,
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE event_id = $1"),
      ["6d35fc53-c87e-4766-b3f6-70d43f112f8c"],
    );
    expect(query.mock.calls[0][0]).toContain("FOR UPDATE");
  });

  it("markProcessed falha quando não atualiza exatamente o receipt em processing", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 });

    await expect(
      repository.markProcessed(
        "receipt-1",
        JSON.stringify({ accepted: true }),
        "2026-08-03T03:00:00.000Z",
        { query } as unknown as PoolClient,
      ),
    ).rejects.toThrow("não estava em processing");
  });

  it("markProcessed conclui somente uma linha e devolve sem erro", async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [{ receipt_id: "receipt-1" }],
      rowCount: 1,
    });

    await expect(
      repository.markProcessed(
        "receipt-1",
        JSON.stringify({ accepted: true }),
        "2026-08-03T03:00:00.000Z",
        { query } as unknown as PoolClient,
      ),
    ).resolves.toBeUndefined();
    expect(query.mock.calls[0][0]).toContain("status = 'processing'");
    expect(query.mock.calls[0][0]).toContain("RETURNING receipt_id");
  });
});
