import { ParametersController } from "../parameters/parameters.controller";
import { ParametersService } from "../parameters/parameters.service";
import { CodeJobsService } from "./code-jobs.service";

jest.mock("googleapis", () => ({
  google: { auth: { OAuth2: jest.fn() }, drive: jest.fn() },
}));

const secretCode = "backup.gdrive.client_secret";
const tokenCode = "backup.gdrive.refresh_token";
const clientId = "synthetic-client";
const secret = "AB-synthetic-secret-CD";
const original = "before-synthetic-0001";
const rotated = "second-synthetic-0002";

function driveSettings() {
  const definitions = [
    ["backup.gdrive.client_id", clientId],
    [secretCode, secret],
    [tokenCode, original],
    ["backup.gdrive.folder_id", "synthetic-folder"],
  ].map(([code, value], id) => ({
    id,
    code,
    type: "STRING",
    scope: "GLOBAL",
    values: [{ definitionId: id, tenantKey: "GLOBAL", storeId: null, value }],
  }));
  const tx = {
    parameterValue: {
      upsert: jest.fn(async ({ where, update }) => {
        const { definitionId, tenantKey } = where.definitionId_tenantKey;
        const row = definitions[definitionId].values[0];
        expect(tenantKey).toBe(row.tenantKey);
        row.value = update.value;
        return row;
      }),
    },
  };
  const parameters = new ParametersService({
    parameterDefinition: {
      findMany: async () => definitions,
      findUnique: async ({ where }) => definitions.find(d => d.code === where.code),
    },
    $transaction: async (run) => run(tx),
  } as never);
  const admin = new ParametersController(parameters);
  const jobs = Object.assign(Object.create(CodeJobsService.prototype), {
    parameters,
  }) as CodeJobsService;
  return { admin, jobs, parameters, tx };
}

it("masks Drive secrets in administrative reads but authenticates with the stored values", async () => {
  const { admin, jobs, parameters, tx } = driveSettings();
  const raw = jest.spyOn(parameters, "getRawEffectiveByCode");
  const list = await admin.list({});
  for (const code of [secretCode, tokenCode]) {
    expect(list.find(entry => entry.code === code)?.value).toBe("********");
    await expect(admin.getOne(code, {})).resolves.toMatchObject({ value: "********" });
  }
  expect(raw).not.toHaveBeenCalled();

  const { google } = jest.requireMock("googleapis");
  const auth = {
    setCredentials: jest.fn(),
    getToken: jest.fn().mockResolvedValue({ tokens: { refresh_token: rotated } }),
  };
  google.auth.OAuth2.mockImplementation(() => auth);
  const files = { list: jest.fn().mockResolvedValue({ data: { files: [] } }) };
  google.drive.mockReturnValue({ files });

  await jobs.listGoogleDriveFolders();
  expect(raw).toHaveBeenCalledWith(secretCode);
  expect(raw).toHaveBeenCalledWith(tokenCode);
  expect(google.auth.OAuth2).toHaveBeenCalledWith(clientId, secret, undefined);
  expect(auth.setCredentials).toHaveBeenCalledWith({ refresh_token: original });
  expect(google.drive).toHaveBeenCalledWith({ version: "v3", auth });
  expect(files.list).toHaveBeenCalledTimes(1);
  await expect(jobs.getGoogleDriveBackupConfig()).resolves.toMatchObject({
    clientSecretPreview: "AB********CD",
    refreshTokenPreview: "before********0001",
  });

  const redirectUri = "https://example.invalid/callback";
  const config = await jobs.exchangeGoogleDriveOauthCode({
    code: "synthetic-code",
    redirectUri,
  });
  expect(google.auth.OAuth2).toHaveBeenCalledWith(clientId, secret, redirectUri);
  expect(auth.getToken).toHaveBeenCalledWith("synthetic-code");
  expect(tx.parameterValue.upsert).toHaveBeenCalledTimes(1);
  expect(config.refreshTokenPreview).toBe("second********0002");
  for (const value of [secret, original, rotated]) {
    expect(JSON.stringify(config)).not.toContain(value);
  }
  await expect(admin.getOne(tokenCode, {})).resolves.toMatchObject({ value: "********" });
  await jobs.listGoogleDriveFolders();
  expect(auth.setCredentials).toHaveBeenLastCalledWith({ refresh_token: rotated });
  expect(files.list).toHaveBeenCalledTimes(2);
});
