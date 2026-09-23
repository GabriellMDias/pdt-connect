import { describe, expect, it } from "vitest";
import {
  compileNamedParameterSql,
  compileReportSqlWithDefinitions,
  mapPostgresOidToReportType,
  normalizeAuthorSql
} from "./sql-utils";

describe("sql-utils", () => {
  it("converts named parameters to PostgreSQL bind placeholders", () => {
    const compiled = compileNamedParameterSql(
      "select * from vendas where data >= :data_inicio and data <= :data_fim",
      [
        { name: "data_inicio", sampleValue: "2026-01-01" },
        { name: "data_fim", sampleValue: "2026-01-31" }
      ]
    );

    expect(compiled.text).toBe("select * from vendas where data >= $1 and data <= $2");
    expect(compiled.values).toEqual(["2026-01-01", "2026-01-31"]);
    expect(compiled.parameterNames).toEqual(["data_inicio", "data_fim"]);
  });

  it("reuses the same bind placeholder when a parameter appears more than once", () => {
    const compiled = compileNamedParameterSql(
      "select * from vendas where filial_id = :filial_id or matriz_id = :filial_id",
      [{ name: "filial_id", type: "integer", sampleValue: 10 }]
    );

    expect(compiled.text).toBe("select * from vendas where filial_id = $1 or matriz_id = $1");
    expect(compiled.values).toEqual([10]);
  });

  it("supports parameter names with underscore and number", () => {
    const compiled = compileNamedParameterSql(
      "select id, descricaocompleta from produto where id = :param_1",
      [{ name: "param_1", type: "integer", sampleValue: "42" }]
    );

    expect(compiled.text).toBe("select id, descricaocompleta from produto where id = $1");
    expect(compiled.values).toEqual([42]);
    expect(compiled.parameterNames).toEqual(["param_1"]);
  });

  it("does not treat PostgreSQL casts as named parameters", () => {
    const compiled = compileNamedParameterSql(
      "select 1::int4 as id, :data_inicio::date as data_inicio",
      [{ name: "data_inicio", sampleValue: "2026-01-01" }]
    );

    expect(compiled.text).toBe("select 1::int4 as id, $1::date as data_inicio");
    expect(compiled.values).toEqual(["2026-01-01"]);
  });

  it("does not replace parameter-like text inside SQL strings", () => {
    const compiled = compileNamedParameterSql(
      "select ':param_1' as literal, id from produto where id = :param_1",
      [{ name: "param_1", type: "integer", sampleValue: 7 }]
    );

    expect(compiled.text).toBe("select ':param_1' as literal, id from produto where id = $1");
    expect(compiled.values).toEqual([7]);
  });

  it("keeps multiple parameters in first-appearance order", () => {
    const compiled = compileNamedParameterSql(
      "select * from produto where loja_id = :idLoja and criado_em >= :data_inicio and pai_id = :idLoja",
      [
        { name: "data_inicio", type: "date", sampleValue: "2026-01-01" },
        { name: "idLoja", type: "integer", sampleValue: "3" }
      ]
    );

    expect(compiled.text).toContain("loja_id = $1");
    expect(compiled.text).toContain("criado_em >= $2");
    expect(compiled.text).toContain("pai_id = $1");
    expect(compiled.values).toEqual([3, "2026-01-01"]);
    expect(compiled.parameterNames).toEqual(["idLoja", "data_inicio"]);
  });

  it("supports named parameters in LIMIT and OFFSET", () => {
    const compiled = compileNamedParameterSql(
      "select * from produto order by id limit :limite offset :deslocamento",
      [
        { name: "limite", type: "integer", sampleValue: "20" },
        { name: "deslocamento", type: "integer", sampleValue: "10" }
      ]
    );

    expect(compiled.text).toBe("select * from produto order by id limit $1 offset $2");
    expect(compiled.values).toEqual([20, 10]);
  });

  it("returns a friendly error when the SQL parameter is not registered", () => {
    expect(() =>
      compileNamedParameterSql("select * from produto where id = :param_1", [])
    ).toThrow('O parâmetro ":param_1" foi usado na SQL, mas não está cadastrado no relatório.');
  });

  it("returns a friendly error when a registered parameter has no test or default value", () => {
    expect(() =>
      compileNamedParameterSql(
        "select * from produto where id = :param_1",
        [{ name: "param_1", type: "integer", sampleValue: "", defaultValue: "" }]
      )
    ).toThrow('Informe um valor de teste para o parâmetro "param_1" antes de validar a SQL.');
  });

  it("uses defaultValue when sampleValue is absent", () => {
    const compiled = compileNamedParameterSql(
      "select * from produto where id = :param_1",
      [{ name: "param_1", type: "integer", defaultValue: "9" }]
    );

    expect(compiled.values).toEqual([9]);
  });

  it("prefers sampleValue over defaultValue", () => {
    const compiled = compileNamedParameterSql(
      "select * from produto where id = :param_1",
      [{ name: "param_1", type: "integer", sampleValue: "5", defaultValue: "9" }]
    );

    expect(compiled.values).toEqual([5]);
  });

  it("returns a clear error when the test value is incompatible with the parameter type", () => {
    expect(() =>
      compileNamedParameterSql(
        "select * from produto where id = :param_1",
        [{ name: "param_1", type: "integer", sampleValue: "abc" }]
      )
    ).toThrow('O valor de teste do parâmetro "param_1" não é compatível com o tipo integer.');
  });

  it("resolves provided runtime values with the same parser and conversion", () => {
    const compiled = compileReportSqlWithDefinitions(
      "select * from produto where id = :param_1 or produto_pai = :param_1",
      [{ name: "param_1", type: "integer", required: true }],
      { param_1: "15" }
    );

    expect(compiled.text).toContain("id = $1 or produto_pai = $1");
    expect(compiled.values).toEqual([15]);
  });

  it("blocks dangerous statements", () => {
    expect(() => normalizeAuthorSql("select * from clientes delete from clientes")).toThrow(/DELETE/);
    expect(() => normalizeAuthorSql("/* comentario */ update clientes set nome = 'x'")).toThrow(/SELECT ou WITH/);
    expect(() => normalizeAuthorSql("with x as (drop table clientes) select * from x")).toThrow(/DROP/);
  });

  it("blocks multiple statements", () => {
    expect(() => normalizeAuthorSql("select * from clientes; select * from produtos")).toThrow(/Apenas uma instrucao/);
    expect(() => normalizeAuthorSql("select * from clientes; drop table clientes")).toThrow(/Apenas uma instrucao/);
  });

  it("allows a single trailing semicolon", () => {
    expect(normalizeAuthorSql("select * from clientes;")).toBe("select * from clientes");
  });

  it("maps basic PostgreSQL OIDs to internal types", () => {
    expect(mapPostgresOidToReportType(23)).toBe("integer");
    expect(mapPostgresOidToReportType(1700)).toBe("decimal");
    expect(mapPostgresOidToReportType(16)).toBe("boolean");
    expect(mapPostgresOidToReportType(1082)).toBe("date");
    expect(mapPostgresOidToReportType(1114)).toBe("datetime");
    expect(mapPostgresOidToReportType(114)).toBe("json");
    expect(mapPostgresOidToReportType(2950)).toBe("uuid");
    expect(mapPostgresOidToReportType(999999)).toBe("unknown");
  });
});
