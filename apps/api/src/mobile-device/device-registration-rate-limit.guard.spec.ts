import { HttpException } from "@nestjs/common";
import { DeviceRegistrationRateLimitGuard } from "./device-registration-rate-limit.guard";

function context(ip: string, installationId: string): any {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ ip, body: { installationId } }),
    }),
  };
}

describe("DeviceRegistrationRateLimitGuard", () => {
  it("limita por IP mesmo quando o cliente alterna installationId", () => {
    const config = {
      get: jest.fn((key: string) =>
        key === "MOBILE_DEVICE_REGISTRATION_RATE_LIMIT" ? "2" : "900",
      ),
    };
    const guard = new DeviceRegistrationRateLimitGuard(config as any);

    expect(
      guard.canActivate(context("10.0.0.1", "installation-1")),
    ).toBe(true);
    expect(
      guard.canActivate(context("10.0.0.1", "installation-2")),
    ).toBe(true);
    expect(() =>
      guard.canActivate(context("10.0.0.1", "installation-3")),
    ).toThrow(HttpException);
  });

  it("limita o mesmo installationId em enderecos diferentes", () => {
    const config = {
      get: jest.fn((key: string) =>
        key === "MOBILE_DEVICE_REGISTRATION_RATE_LIMIT" ? "2" : "900",
      ),
    };
    const guard = new DeviceRegistrationRateLimitGuard(config as any);

    expect(guard.canActivate(context("10.0.0.1", "same"))).toBe(true);
    expect(guard.canActivate(context("10.0.0.2", "same"))).toBe(true);
    expect(() => guard.canActivate(context("10.0.0.3", "same"))).toThrow(
      HttpException,
    );
  });
});
