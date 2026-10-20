import { SSE_METADATA } from "@nestjs/common/constants";
import { of } from "rxjs";
import { BackupCoordinationInterceptor } from "./backup-coordination.module";

describe("Backup HTTP coordination", () => {
  it("waits for a disconnected request handler to settle before releasing its lease", async () => {
    let finish: (value: string) => void;
    let release: () => void;
    const released = jest.fn();
    const work = new Promise<string>((yes) => {
      finish = yes;
    });
    const complete = new Promise<void>((yes) => {
      release = yes;
    });
    const coordination = {
      withShared: async (action) => {
        try {
          return await action();
        } finally {
          released();
          release();
        }
      },
    };
    const interceptor = new BackupCoordinationInterceptor(coordination as any);
    const subscription = interceptor
      .intercept({ getHandler: () => function handler() {} } as any, {
        handle: () => require("rxjs").from(work),
      })
      .subscribe();
    subscription.unsubscribe();
    expect(released).not.toHaveBeenCalled();
    finish("finished");
    await complete;
    expect(released).toHaveBeenCalledTimes(1);
  });

  it("preserves the read-only notification event stream without a permanent backup lock", () => {
    const handler = function events() {};
    Reflect.defineMetadata(SSE_METADATA, true, handler);
    const coordination = { withShared: jest.fn() };
    const stream = of({ data: "event" });
    expect(
      new BackupCoordinationInterceptor(coordination as any).intercept(
        { getHandler: () => handler } as any,
        { handle: () => stream },
      ),
    ).toBe(stream);
    expect(coordination.withShared).not.toHaveBeenCalled();
  });
});
