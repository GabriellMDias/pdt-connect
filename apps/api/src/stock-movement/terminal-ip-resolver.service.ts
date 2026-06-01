import { Injectable } from "@nestjs/common";
import { networkInterfaces } from "os";

@Injectable()
export class TerminalIpResolverService {
  resolve(): string {
    return this.formatIpTerminal(
      process.env.PDT_TERMINAL_IP || this.findFirstNonInternalIpv4() || "127.0.0.1",
    );
  }

  formatIpTerminal(value: string): string {
    const terminal = value.trim().replace(/^\/+/, "");
    return `/${terminal || "127.0.0.1"}`;
  }

  private findFirstNonInternalIpv4(): string | null {
    const interfaces = networkInterfaces();

    for (const entries of Object.values(interfaces)) {
      for (const entry of entries ?? []) {
        if (entry.family !== "IPv4") continue;
        if (entry.internal) continue;
        if (!entry.address || entry.address === "127.0.0.1") continue;
        return entry.address;
      }
    }

    return null;
  }
}
