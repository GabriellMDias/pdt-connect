import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  getStorageLayout,
  getStorageSources,
  pathInside,
} from "./storage-layout";
import { walkStorage } from "./storage-inventory";

@Injectable()
export class StorageActivationService implements OnModuleInit {
  constructor(private readonly config: ConfigService) {}
  async onModuleInit() {
    const layout = getStorageLayout(this.config);
    if (layout.mode !== "centralized") return;
    try {
      const receipt = JSON.parse(
        await readFile(join(layout.root!, ".pdt-storage-state.json"), "utf8"),
      );
      if (receipt.version !== 1 || receipt.state !== "complete")
        throw new Error("Migração do armazenamento incompleta.");
      return;
    } catch (error: any) {
      if (error.code !== "ENOENT")
        throw new Error(
          "Armazenamento central não está pronto. Conclua a migração ou restauração antes de iniciar a API.",
        );
    }
    const legacy = {
      get: <T>(key: string) =>
        key === "PDT_STORAGE_PATH" ? undefined : this.config.get<T>(key),
    };
    for (const source of getStorageSources(legacy)) {
      if (pathInside(layout.root!, source.root)) continue;
      for await (const _file of walkStorage(source)) {
        throw new Error(
          "Arquivos existentes nas pastas antigas. Execute storage:migrate com a API parada antes de ativar PDT_STORAGE_PATH.",
        );
      }
    }
    // A new installation has no legacy files to migrate. Never move files automatically.
  }
}
