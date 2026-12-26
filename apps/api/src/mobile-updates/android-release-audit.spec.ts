import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as archive from "../backup/backup-archive";
import { auditAndroidReleases, ReleaseRecord } from "./android-release-audit";

const apk = Buffer.from("PK synthetic");
const mobile = "mobile-updates/android/";
const display = "display-updates/android/";
const record = (id: number, storagePath: string): ReleaseRecord => ({
  id,
  product: "PDT_MOBILE",
  storagePath,
  fileSizeBytes: String(apk.length),
  sha256: createHash("sha256").update(apk).digest("hex"),
});

describe("Android release audit", () => {
  let root: string;
  let uploads: string;

  async function put(key: string, content = apk) {
    const path = join(uploads, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }

  beforeEach(async () => {
    root = await mkdtemp(join(await realpath(tmpdir()), "pdt-audit-"));
    uploads = join(root, "uploads");
    await mkdir(uploads);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  it("keeps historical names, channels, unmatched files and active uploads separate", async () => {
    const legacy = mobile + "1770000000000-10-1.2.0.apk";
    const current =
      display + "15e58703-e634-4c15-8907-96f15eac475b-10-1.2.0.apk";
    await put(legacy);
    await put(current);
    await put(display + "pending.apk");
    await put("mobile-updates/tmp/in-progress.apk");
    await put("display-updates/tmp/active.APK");
    await put("backups/other.apk");
    await put("mobile-updates/android/nested/unmanaged.apk");
    await put("mobile-updates/android/notes.txt");
    const hash = jest.spyOn(archive, "hashFile");

    const report = await auditAndroidReleases(uploads, [
      record(1, legacy),
      { ...record(2, current), product: "PDT_DISPLAY" },
    ]);
    expect(report.PDT_MOBILE).toEqual({
      records: 1,
      verified: 1,
      temporary: 1,
      unreferenced: 0,
      issues: [],
    });
    expect(report.PDT_DISPLAY).toEqual({
      records: 1,
      verified: 1,
      temporary: 1,
      unreferenced: 1,
      issues: [],
    });
    expect(hash).toHaveBeenCalledTimes(2);
    expect(await readFile(join(uploads, display, "pending.apk"))).toEqual(apk);
  });

  it("distinguishes missing, truncated, altered and unverifiable APKs without disclosing metadata", async () => {
    const rows = ["missing", "short", "changed", "no-hash", "bad-size"].map(
      (name, i) => record(i + 1, mobile + name + ".apk"),
    );
    await put(rows[1].storagePath, apk.subarray(1));
    await put(rows[2].storagePath, Buffer.alloc(apk.length));
    rows[3].sha256 = "";
    rows[4].fileSizeBytes = "-1";
    const hash = jest.spyOn(archive, "hashFile");
    const { PDT_MOBILE: result } = await auditAndroidReleases(uploads, rows);
    expect(result).toEqual({
      records: 5,
      verified: 0,
      temporary: 0,
      unreferenced: 0,
      issues: [
        { id: 1, reason: "missing" },
        { id: 2, reason: "size" },
        { id: 3, reason: "sha256" },
        { id: 4, reason: "metadata" },
        { id: 5, reason: "metadata" },
      ],
    });
    expect(hash).toHaveBeenCalledTimes(1);
  });

  it("does not read outside uploads or mistake conflicting references for abandoned files", async () => {
    await put(mobile + "duplicate.apk");
    await put(mobile + "old.apk");
    await put(display + "other.apk");
    await writeFile(join(root, "outside.apk"), apk);
    const hash = jest.spyOn(archive, "hashFile");
    const report = await auditAndroidReleases(uploads, [
      record(1, mobile + "duplicate.apk"),
      record(2, mobile + "duplicate.apk"),
      record(3, "mobile-updates\\android\\old.apk"),
      record(4, display + "other.apk"),
      record(5, mobile + "../../../outside.apk"),
      record(6, join(root, "outside.apk")),
    ]);
    expect(report.PDT_MOBILE.issues).toEqual([
      { id: 1, reason: "duplicate" },
      { id: 2, reason: "duplicate" },
      { id: 3, reason: "path" },
      { id: 4, reason: "path" },
      { id: 5, reason: "path" },
      { id: 6, reason: "path" },
    ]);
    expect(report.PDT_MOBILE.unreferenced).toBe(0);
    expect(report.PDT_DISPLAY.unreferenced).toBe(0);
    expect(hash).not.toHaveBeenCalled();
  });

  it("refuses missing or relative roots and does not follow linked directories", async () => {
    await expect(auditAndroidReleases("uploads", [])).rejects.toThrow();
    await expect(
      auditAndroidReleases(join(root, "absent"), []),
    ).rejects.toThrow();
    const outside = join(root, "other");
    await mkdir(outside);
    await symlink(outside, join(uploads, "mobile-updates"), "junction");
    await expect(auditAndroidReleases(uploads, [])).rejects.toThrow(/links/i);
    await expect(
      auditAndroidReleases(join(uploads, "mobile-updates"), []),
    ).rejects.toThrow();
  });

  it("stops if the file changes during verification", async () => {
    const row = record(1, mobile + "changed.apk");
    await put(row.storagePath);
    jest.spyOn(archive, "hashFile").mockImplementationOnce(async () => {
      await put(row.storagePath, apk.subarray(1));
      return row.sha256;
    });
    await expect(auditAndroidReleases(uploads, [row])).rejects.toThrow(
      /alterado/,
    );
  });
});
