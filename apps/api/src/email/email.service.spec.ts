import { createTransport } from "nodemailer";
import { ParametersService } from "../config/parameters/parameters.service";
import { EmailService } from "./email.service";

jest.mock("nodemailer", () => ({ createTransport: jest.fn() }));

function mailWithPort(port: string) {
  const findUnique = async ({ where: { code } }: { where: { code: string } }) => ({
    code,
    type: code === "SMTP_PORT" ? "INT" : "STRING",
    scope: "GLOBAL",
    values: [{
      tenantKey: "GLOBAL",
      storeId: null,
      value: code === "SMTP_PORT" ? port : "fixture@example.invalid",
    }],
  });
  const parameters = new ParametersService({ parameterDefinition: { findUnique } } as never);
  return new EmailService(parameters);
}

beforeEach(() => {
  jest.clearAllMocks();
});

it("rejects an inexact stored port before creating an SMTP transport", async () => {
  const mail = mailWithPort("587.00000000000000001");
  await expect(mail.sendTestMail("test@example.invalid")).rejects.toMatchObject({
    code: "parameter_invalid_integer", source: "GLOBAL",
  });
  expect(createTransport).not.toHaveBeenCalled();
});

it.each(["0", "65536"])("keeps the SMTP port range check for integer %s", async port => {
  await expect(mailWithPort(port).sendTestMail("test@example.invalid")).rejects.toThrow("SMTP_PORT");
  expect(createTransport).not.toHaveBeenCalled();
});

it("uses the exact port for the simulated transport", async () => {
  const transport = { sendMail: jest.fn(), close: jest.fn() };
  jest.mocked(createTransport).mockReturnValueOnce(transport as never);
  await mailWithPort(" 0587.00 ").sendTestMail("test@example.invalid");
  expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587 }));
  expect(transport.sendMail).toHaveBeenCalledTimes(1);
  expect(transport.close).toHaveBeenCalledTimes(1);
});
