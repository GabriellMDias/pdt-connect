import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { DisplayHeartbeatDto } from "./display-heartbeat.dto";

describe("DisplayHeartbeatDto", () => {
  it("carrega e valida a telemetria aninhada de produtos sem referência antecipada", async () => {
    const dto = plainToInstance(DisplayHeartbeatDto, {
      content: {
        products: {
          configuredRevision: "a".repeat(64),
          activeRevision: "a".repeat(64),
          storedListingCount: 1,
          productCount: 7,
          imageCount: 6,
          imageBytes: 4096,
          pendingImageDownloads: 0,
          pendingImageBytes: 0,
          lastSuccessfulSyncAt: "2026-09-07T14:00:00.000Z",
          lastError: null,
        },
      },
      updater: {
        available: true,
        availableVersion: "1.1.0",
        availableBuild: 11,
        state: "AVAILABLE",
        lastError: null,
      },
    });

    await expect(validate(dto)).resolves.toEqual([]);
  });
});
