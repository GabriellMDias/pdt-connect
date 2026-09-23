import { ConfigService } from "@nestjs/config";
import { describe, expect, it } from "vitest";
import { SqlSafetyService } from "./sql-safety.service";

const configValues: Record<string, number> = {
  SQL_STATEMENT_TIMEOUT_MS: 30000,
  PDF_MAX_ROWS: 10000
};

const service = new SqlSafetyService({
  get: (key: string) => configValues[key]
} as unknown as ConfigService);

describe("SqlSafetyService", () => {
  it("allows a simple SELECT", () => {
    expect(service.validate("select id, nome from clientes")).toBe("select id, nome from clientes");
  });

  it("allows a WITH query", () => {
    expect(service.validate("with ativos as (select id from clientes) select * from ativos")).toContain("with ativos");
  });

  it.each(["update clientes set nome = 'x'", "delete from clientes", "drop table clientes"])(
    "blocks non-read command: %s",
    (sql) => {
      expect(() => service.validate(sql)).toThrow(/SELECT ou WITH|nao permitido/);
    }
  );

  it("blocks dangerous commands inside a WITH query", () => {
    expect(() =>
      service.validate("with removidos as (delete from clientes returning id) select * from removidos")
    ).toThrow(/DELETE/);
  });

  it("blocks multiple statements", () => {
    expect(() => service.validate("select 1; select 2")).toThrow(/Apenas uma instrucao/);
  });

  it("blocks a second statement even when comments try to disguise it", () => {
    expect(() =>
      service.validate("select 1 /* consulta inicial */; -- comando escondido abaixo\n drop table clientes")
    ).toThrow(/Apenas uma instrucao/);
  });

  it("does not treat inert commands inside comments as executable SQL", () => {
    expect(service.validate("select 1 /* drop table clientes; delete from clientes */")).toContain("select 1");
  });

  it("reuses the same bind for a duplicated named parameter", () => {
    const compiled = service.compile(
      "select * from vendas where filial_id = :filial_id or matriz_id = :filial_id",
      { filial_id: 10 }
    );

    expect(compiled.text).toContain("filial_id = $1 or matriz_id = $1");
    expect(compiled.values).toEqual([10]);
  });

  it("returns a clear error for a missing parameter", () => {
    expect(() => service.compile("select * from vendas where filial_id = :filial_id", {})).toThrow(
      /O parâmetro ":filial_id".*nenhum valor foi informado/
    );
  });

  it("validates registered parameters before sending SQL to PostgreSQL", () => {
    expect(() =>
      service.compileNamed(
        "select id from produto where id = :param_1",
        [{ name: "outro_parametro", type: "integer", sampleValue: 1 }]
      )
    ).toThrow(/não está cadastrado no relatório/);
  });

  it("enforces endpoint limits and only permits a smaller statement timeout", () => {
    expect(service.resolveLimit("sample", 900)).toBe(500);
    expect(service.resolveLimit("preview", 9000)).toBe(5000);
    expect(service.resolveLimit("pdf", 20000)).toBe(10000);
    expect(service.resolveLimit("options", 900)).toBe(500);
    expect(service.resolveStatementTimeout(5000)).toBe(5000);
    expect(service.resolveStatementTimeout(60000)).toBe(30000);
  });
});
