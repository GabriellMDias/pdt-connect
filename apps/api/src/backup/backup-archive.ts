import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  lstat,
  mkdir,
  open,
  rm,
  stat,
  statfs,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip, createGunzip } from "node:zlib";
import * as tar from "tar-stream";
import { BACKUP_DOMAINS, positiveLimit } from "./backup-config";

// v1: magic(8) + HKDF salt(16) + chunk size(4), then length(4)/ciphertext/tag(16).
// Each <=8MiB record uses AES-256-GCM with a per-backup derived key, counter nonce, header+
// length as AAD. An authenticated zero-length final record proves completion.
// Chunking avoids GCM's per-message size limit for large video/APK backups.
// Never extract until EVERY record and the final marker have been authenticated.
const MAGIC = Buffer.from("PDTBKP01");
const HEADER_SIZE = 28;
const CHUNK_SIZE = 8 * 1024 ** 2;
const METADATA_ALLOWANCE = 512 * 1024 ** 2;
export type BackupEntry = { path: string; size: number; sha256: string };
export type BackupManifest = {
  formatVersion: 1;
  installationId: string;
  backupId: string;
  startedAt: string;
  completedAt: string;
  consistency: "coordinated-maintenance";
  applicationVersion: string;
  applicationCommit?: string | null;
  database: {
    name: string;
    serverVersion: string;
    dumpVersion: string;
    migrations: string[];
  };
  domains: { name: string; files: number; bytes: number; references: number }[];
  files: BackupEntry[];
};

export function safeArchivePath(name: string) {
  if (
    name.length > 1024 ||
    name.includes("\\") ||
    name.includes(":") ||
    name
      .split("/")
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /[\x00-\x1f<>"|?*]/.test(part) ||
          /[. ]$/.test(part) ||
          /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
      )
  ) {
    throw new Error("Caminho inválido no pacote de backup.");
  }
  return name;
}

export async function hashFile(filename: string, algorithm = "sha256") {
  const hash = createHash(algorithm);
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest("hex");
}

export function validateManifest(input: unknown): BackupManifest {
  const value = input as BackupManifest;
  if (
    !value ||
    value.formatVersion !== 1 ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,63}$/.test(value.installationId) ||
    !/^[a-f0-9-]{36}$/.test(value.backupId) ||
    value.consistency !== "coordinated-maintenance" ||
    !value.database ||
    typeof value.database.name !== "string" ||
    !Array.isArray(value.database.migrations) ||
    !Array.isArray(value.domains) ||
    !Array.isArray(value.files) ||
    value.files.length > 100_000 ||
    Buffer.byteLength(JSON.stringify(value)) > 64 * 1024 ** 2
  ) {
    throw new Error("Manifesto de backup inválido ou versão não suportada.");
  }
  const paths = new Set<string>();
  for (const file of value.files) {
    if (
      !file ||
      typeof file.path !== "string" ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0 ||
      !/^[a-f0-9]{64}$/.test(file.sha256)
    )
      throw new Error("Entrada inválida no manifesto.");
    safeArchivePath(file.path);
    const domain = file.path.split("/")[1];
    if (
      file.path !== "database/main.dump" &&
      file.path !== "runtime/environment.json" &&
      !(
        file.path.startsWith("files/") &&
        (BACKUP_DOMAINS as readonly string[]).includes(domain) &&
        file.path.split("/").length >= 3
      )
    )
      throw new Error("Domínio desconhecido no pacote.");
    if (paths.has(file.path.toLowerCase()))
      throw new Error("Caminho duplicado no pacote.");
    paths.add(file.path.toLowerCase());
  }
  if (
    !paths.has("database/main.dump") ||
    !paths.has("runtime/environment.json")
  )
    throw new Error("Backup sem banco ou configuração de recuperação.");
  return value;
}

export async function encryptBackupPayload(
  source: AsyncIterable<Uint8Array>,
  target: string,
  key: Buffer,
) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(CHUNK_SIZE);
  const header = Buffer.concat([MAGIC, randomBytes(16), size]);
  const derivedKey = Buffer.from(
    hkdfSync("sha256", key, header.subarray(8, 24), "pdt-backup-v1", 32),
  );
  async function* records() {
    yield header;
    let counter = 0;
    const encode = (plaintext: Buffer) => {
      if (counter >= 0xffffffff)
        throw new Error("Backup excede o limite de registros criptográficos.");
      const nonce = Buffer.alloc(12);
      nonce.writeUInt32BE(counter++, 8);
      const length = Buffer.alloc(4);
      length.writeUInt32BE(plaintext.length);
      const cipher = createCipheriv("aes-256-gcm", derivedKey, nonce);
      cipher.setAAD(Buffer.concat([header, length]));
      return Buffer.concat([
        length,
        cipher.update(plaintext),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
    };
    let buffer = Buffer.alloc(CHUNK_SIZE);
    let used = 0;
    for await (const chunk of source) {
      const input = Buffer.from(chunk);
      let offset = 0;
      while (offset < input.length) {
        const amount = Math.min(CHUNK_SIZE - used, input.length - offset);
        input.copy(buffer, used, offset, offset + amount);
        used += amount;
        offset += amount;
        if (used === CHUNK_SIZE) {
          yield encode(buffer);
          buffer = Buffer.alloc(CHUNK_SIZE);
          used = 0;
        }
      }
    }
    if (used) yield encode(buffer.subarray(0, used));
    yield encode(Buffer.alloc(0));
  }
  try {
    await pipeline(
      Readable.from(records()),
      createWriteStream(target, { flags: "wx", mode: 0o600 }),
    );
  } finally {
    derivedKey.fill(0);
  }
}

async function* decryptBackupPayload(archive: string, key: Buffer) {
  const handle = await open(archive, "r");
  let derivedKey: Buffer | undefined;
  let position = 0;
  const read = async (size: number) => {
    const buffer = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const result = await handle.read(buffer, offset, size - offset, position);
      if (!result.bytesRead) throw new Error("Backup truncado.");
      offset += result.bytesRead;
      position += result.bytesRead;
    }
    return buffer;
  };
  try {
    const header = await read(HEADER_SIZE);
    if (
      !header.subarray(0, 8).equals(MAGIC) ||
      header.readUInt32BE(24) !== CHUNK_SIZE
    )
      throw new Error("Formato de backup não suportado.");
    derivedKey = Buffer.from(
      hkdfSync("sha256", key, header.subarray(8, 24), "pdt-backup-v1", 32),
    );
    let counter = 0;
    while (true) {
      if (counter >= 0xffffffff)
        throw new Error("Backup excede os limites criptográficos.");
      const length = await read(4);
      const size = length.readUInt32BE();
      if (size > CHUNK_SIZE)
        throw new Error("Registro criptográfico inválido.");
      const nonce = Buffer.alloc(12);
      nonce.writeUInt32BE(counter++, 8);
      const ciphertext = await read(size);
      const tag = await read(16);
      const decipher = createDecipheriv("aes-256-gcm", derivedKey, nonce);
      decipher.setAAD(Buffer.concat([header, length]));
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]);
      if (!size) {
        if (position !== (await handle.stat()).size)
          throw new Error("Conteúdo após o fim do backup.");
        break;
      }
      yield plaintext;
    }
  } finally {
    derivedKey?.fill(0);
    await handle.close();
  }
}

export async function writeEncryptedArchive(
  root: string,
  manifest: BackupManifest,
  target: string,
  key: Buffer,
) {
  validateManifest(manifest);
  const pack = tar.pack();
  const compressed = createGzip({ level: 1 });
  const compressing = pipeline(pack, compressed);
  void compressing.catch(() => undefined);
  const writing = encryptBackupPayload(compressed, target, key);
  // Register a handler immediately, even while the producer is awaiting backpressure.
  void writing.catch((error) => {
    // A disk/output failure can occur before encryption starts consuming gzip.
    // Explicitly stop the producer so an awaited TAR entry cannot hang forever.
    pack.destroy(error);
    compressed.destroy(error);
  });
  try {
    await new Promise<void>((yes, no) =>
      pack.entry(
        { name: "manifest.json", mode: 0o600 },
        JSON.stringify(manifest),
        (error) => (error ? no(error) : yes()),
      ),
    );
    for (const file of manifest.files) {
      await pipeline(
        createReadStream(join(root, file.path)),
        pack.entry({
          name: file.path,
          size: file.size,
          mode: 0o600,
          type: "file",
        }),
      );
    }
    pack.finalize();
    await Promise.all([compressing, writing]);
  } catch (error) {
    pack.destroy();
    compressed.destroy();
    await compressing.catch(() => undefined);
    await writing.catch(() => undefined);
    await rm(target, { force: true });
    throw error;
  }
}

function limitStream(max: number) {
  let seen = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      seen += chunk.length;
      callback(
        seen > max ? new Error("Pacote excede o limite de extração.") : null,
        chunk,
      );
    },
  });
}

// destination MUST be new. All plaintext is confined to this private recovery directory.
export async function extractEncryptedArchive(
  archive: string,
  destination: string,
  key: Buffer,
): Promise<BackupManifest> {
  await mkdir(destination, { mode: 0o700 });
  const compressed = join(destination, ".authenticated.tar.gz");
  try {
    const info = await lstat(archive);
    if (!info.isFile() || info.size <= HEADER_SIZE + 20)
      throw new Error("Arquivo de backup inválido.");
    const maxBytes = positiveLimit(process.env.BACKUP_MAX_BYTES, 1024 ** 4);
    const disk = await statfs(destination);
    if (
      info.size > maxBytes + METADATA_ALLOWANCE ||
      disk.bavail * disk.bsize < info.size + 64 * 1024 ** 2
    )
      throw new Error(
        "Pacote excede o limite ou não há espaço para a recuperação.",
      );
    try {
      await pipeline(
        Readable.from(decryptBackupPayload(archive, key)),
        createWriteStream(compressed, { flags: "wx", mode: 0o600 }),
      );
    } catch {
      throw new Error(
        "Não foi possível autenticar o backup: chave incorreta ou arquivo corrompido.",
      );
    }

    let manifest: BackupManifest | undefined;
    let expected = new Map<string, BackupEntry>();
    const seen = new Set<string>();
    const extract = tar.extract();
    const reading = pipeline(
      createReadStream(compressed),
      createGunzip(),
      limitStream(maxBytes + METADATA_ALLOWANCE),
      extract,
    );
    void reading.catch(() => undefined);
    try {
      for await (const entry of extract) {
        const name = safeArchivePath(entry.header.name);
        if (entry.header.type !== "file" || seen.has(name.toLowerCase()))
          throw new Error(
            "Entrada duplicada ou tipo de arquivo não permitido no pacote.",
          );
        seen.add(name.toLowerCase());
        if (!manifest) {
          if (name !== "manifest.json" || entry.header.size > 64 * 1024 ** 2)
            throw new Error("Manifesto ausente ou excessivo.");
          const chunks: Buffer[] = [];
          for await (const chunk of entry)
            chunks.push(Buffer.from(chunk as Uint8Array));
          let parsed: unknown;
          try {
            parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            throw new Error("JSON do manifesto inválido.");
          }
          manifest = validateManifest(parsed);
          expected = new Map(manifest.files.map((file) => [file.path, file]));
          const total = manifest.files.reduce(
            (sum, file) => sum + file.size,
            0,
          );
          if (!Number.isSafeInteger(total) || total > maxBytes)
            throw new Error("Pacote excede o limite de extração.");
          const remainingDisk = await statfs(destination);
          if (
            remainingDisk.bavail * remainingDisk.bsize <
            total + 64 * 1024 ** 2
          )
            throw new Error(
              "Espaço insuficiente para extrair os arquivos de recuperação.",
            );
          continue;
        }
        const file = expected.get(name);
        if (!file || file.size !== entry.header.size)
          throw new Error("Arquivo fora do inventário do backup.");
        const filename = resolve(destination, name);
        await mkdir(dirname(filename), { recursive: true, mode: 0o700 });
        const hash = createHash("sha256");
        const hashing = new Transform({
          transform(chunk, _encoding, callback) {
            hash.update(chunk);
            callback(null, chunk);
          },
        });
        await pipeline(
          entry,
          limitStream(file.size),
          hashing,
          createWriteStream(filename, { flags: "wx", mode: 0o600 }),
        );
        if (
          (await stat(filename)).size !== file.size ||
          hash.digest("hex") !== file.sha256
        )
          throw new Error("Integridade de arquivo inválida no backup.");
        expected.delete(name);
      }
      await reading;
    } catch (error) {
      extract.destroy();
      await reading.catch(() => undefined);
      throw error;
    }
    if (!manifest || expected.size)
      throw new Error("Backup incompleto: arquivos ausentes.");
    await writeFile(
      join(destination, "manifest.json"),
      JSON.stringify(manifest, null, 2),
      { mode: 0o600, flag: "wx" },
    );
    await rm(compressed);
    return manifest;
  } catch (error) {
    // This directory was created by this invocation only. Never remove a pre-existing target.
    await rm(destination, { recursive: true, force: true });
    throw error;
  }
}
