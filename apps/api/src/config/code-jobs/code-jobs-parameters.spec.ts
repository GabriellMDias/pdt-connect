import {
  InvalidParameterJsonError,
  ParametersService,
} from "../parameters/parameters.service";
import { CodeJobsService } from "./code-jobs.service";

function employeeSync(value: string) {
  const findUnique = jest.fn().mockResolvedValue({
    code: "vr.prest_serv",
    type: "JSON",
    scope: "GLOBAL",
    values: [{ tenantKey: "GLOBAL", storeId: null, value }],
  });
  const parameters = new ParametersService({
    parameterDefinition: { findUnique },
  } as never);
  const stop = new Error("Stopped at the first Sankhya query");
  const snk = { executeQueryTyped: jest.fn().mockRejectedValue(stop) };
  const pg = { query: jest.fn(), transaction: jest.fn() };
  const service = Object.assign(Object.create(CodeJobsService.prototype), {
    parameters,
    snk,
    pg,
  });

  const sync: Promise<unknown> = service.syncFuncionariosClubeVantagem();
  const expectNoVrAccess = () => {
    expect(pg.query).not.toHaveBeenCalled();
    expect(pg.transaction).not.toHaveBeenCalled();
  };
  const expectNoErpAccess = () => {
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { code: "vr.prest_serv" } }),
    );
    expect(snk.executeQueryTyped).not.toHaveBeenCalled();
    expectNoVrAccess();
  };
  return { sync, stop, snk, expectNoErpAccess, expectNoVrAccess };
}

it("stops the employee sync before any ERP access when the contractor JSON is invalid", async () => {
  const marker = "SYN_BAD";
  const { sync, expectNoErpAccess } = employeeSync(marker);
  await expect(sync).rejects.toBeInstanceOf(InvalidParameterJsonError);
  await expect(sync).rejects.toMatchObject({
    code: "parameter_invalid_json",
    source: "GLOBAL",
    message: expect.not.stringContaining(marker),
  });
  expectNoErpAccess();
});

it.each([
  ["null", "null"],
  ["a missing list", "{}"],
  ["a bare array", "[]"],
  ["a string instead of a list", '{"cpfs":"SYN_BAD_1"}'],
  ["a nonnumeric entry after a valid one", '{"cpfs":["000.000.000-00","SYN_BAD"]}'],
  ["an object entry", '{"cpfs":[{"value":"SYN_BAD_1"}]}'],
])("rejects %s before any ERP access without disclosing the stored value", async (_, value) => {
  const { sync, expectNoErpAccess } = employeeSync(value);
  await expect(sync).rejects.toBeInstanceOf(Error);
  await expect(sync).rejects.toThrow(/cpfs/i);
  await expect(sync).rejects.not.toThrow(value);
  await expect(sync).rejects.not.toThrow(/SYN_BAD|000\.000|000000/);
  expectNoErpAccess();
});

it.each([
  ["an explicitly empty list", '{"cpfs":[]}'],
  ["formatted strings and numbers", '{"cpfs":["000.000.000-00",11111111111]}'],
])("reaches the first Sankhya query with %s", async (_, value) => {
  const { sync, stop, snk, expectNoVrAccess } = employeeSync(value);
  await expect(sync).rejects.toBe(stop);
  expect(snk.executeQueryTyped).toHaveBeenCalledTimes(1);
  expectNoVrAccess();
});
