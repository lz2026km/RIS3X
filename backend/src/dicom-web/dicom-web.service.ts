/**
 * G005 放射RIS系统 v3.0.2.2 - DICOMweb 服务
 * 实现 PS 3.18 QIDO-RS / WADO-RS / STOW-RS 简化版
 * v3.0.6.11-60: DICOM 文件读写统一走 StorageDriver (本地 / S3 双驱动)
 * v3.0.6.11-91 Wave 4A (PACS P0-2): 影像预取队列 (内存 + seed, 模拟大型 PACS 工作列表预加载)
 */
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  Inject,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as path from "node:path";
import { PrismaService } from "../prisma/prisma.service";
import { STORAGE_DRIVER } from "../common/storage/storage.module";
import { LocalStorageDriver } from "../common/storage/local-storage.driver";
import {
  assertSafeRelativePath,
  UnsafePathError,
} from "../common/utils/safe-path";
import { currentTenantId } from "../common/tenant/tenant-utils";
import type { StorageDriver } from "../common/storage/storage.interface";
import { DicomDimseService } from "../dicom-dimse/dicom-dimse.service";

export type PrefetchStudyStatus = "queued" | "fetching" | "cached" | "failed";

export interface PrefetchStudyEntry {
  studyUid: string;
  status: PrefetchStudyStatus;
  source: "seed" | "queue";
  error?: string;
  instances?: number;
  updatedAt?: string;
}

export interface PrefetchStatus {
  total: number;
  cached: number;
  pending: number;
  failed: number;
  studies: PrefetchStudyEntry[];
}

@Injectable()
export class DicomWebService {
  private readonly storage: StorageDriver;
  private readonly storageRoot: string;

  // [v3.0.6.17-3] 预取队列: 真实 QIDO/WADO-RS 结果 (queued → fetching → cached/failed)
  private readonly prefetchState = new Map<string, PrefetchStudyEntry>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Optional() @Inject(STORAGE_DRIVER) storageDriver?: StorageDriver,
    @Optional() private readonly dicomDimse?: DicomDimseService,
  ) {
    const root =
      this.config.get<string>("DICOM_STORAGE_DIR", "dicom") || "dicom";
    this.storageRoot = path.resolve(root);
    this.storage = storageDriver ?? new LocalStorageDriver({ root });

    const seedRaw = this.config.get<string>("DICOM_PREFETCH_SEED", "") ?? "";
    const seeds = seedRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const uid of seeds) {
      this.prefetchState.set(uid, {
        studyUid: uid,
        status: "queued",
        source: "seed",
        updatedAt: new Date().toISOString(),
      });
    }
  }

  /**
   * [v3.0.6.17-3] 影像预取: 真实调用 QIDO-RS (dicomInstance) + WADO-RS (StorageDriver 读取实例)。
   * 只有至少一个实例真实读回才标记 cached; 无实例/读取失败 → failed + 原因。
   */
  async prefetchStudies(
    studyUids: string[],
  ): Promise<{ queued: number; cached: number }> {
    let queued = 0;
    let cached = 0;
    const uids = Array.from(
      new Set((studyUids ?? []).map((s) => String(s).trim()).filter(Boolean)),
    );
    for (const uid of uids) {
      const existing = this.prefetchState.get(uid);
      if (existing?.status === "cached") {
        cached += 1;
        continue;
      }
      if (existing?.status === "fetching") {
        queued += 1;
        continue;
      }
      this.prefetchState.set(uid, {
        studyUid: uid,
        status: "fetching",
        source: existing?.source ?? "queue",
        updatedAt: new Date().toISOString(),
      });
      queued += 1;
      const result = await this.fetchStudy(uid);
      if (result.ok) {
        this.prefetchState.set(uid, {
          studyUid: uid,
          status: "cached",
          source: existing?.source ?? "queue",
          instances: result.instances,
          updatedAt: new Date().toISOString(),
        });
        cached += 1;
      } else {
        this.prefetchState.set(uid, {
          studyUid: uid,
          status: "failed",
          source: existing?.source ?? "queue",
          error: result.error,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    return { queued, cached };
  }

  private async fetchStudy(
    studyUid: string,
  ): Promise<{ ok: boolean; instances?: number; error?: string }> {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findMany)
      return { ok: false, error: "DICOM 持久化不可用 (QIDO-RS)" };
    let rows: any[];
    try {
      rows = await model.findMany({ where: { studyInstanceUid: studyUid } });
    } catch (error) {
      return {
        ok: false,
        error: `QIDO-RS 查询失败: ${(error as Error).message}`,
      };
    }
    if (!rows || rows.length === 0)
      return { ok: false, error: `QIDO-RS 未返回实例 (study=${studyUid})` };
    let fetched = 0;
    const errors: string[] = [];
    for (const row of rows) {
      if (!row.storagePath) {
        errors.push(`${row.sopInstanceUid}: 无存储路径`);
        continue;
      }
      try {
        const data = await this.storage.get(row.storagePath);
        if (data && data.length > 0) fetched += 1;
        else errors.push(`${row.sopInstanceUid}: WADO-RS 空响应`);
      } catch (error) {
        errors.push(`${row.sopInstanceUid}: ${(error as Error).message}`);
      }
    }
    if (fetched > 0) return { ok: true, instances: fetched };
    return {
      ok: false,
      error: `WADO-RS 实例读取失败: ${errors.slice(0, 3).join("; ")}`,
    };
  }

  /**
   * [v3.0.6.17-3] 预取队列状态 → { total, cached, pending, failed, studies[] }
   */
  getPrefetchStatus(): PrefetchStatus {
    const studies = Array.from(this.prefetchState.values());
    const cached = studies.filter((s) => s.status === "cached").length;
    const failed = studies.filter((s) => s.status === "failed").length;
    const pending = studies.filter(
      (s) => s.status === "queued" || s.status === "fetching",
    ).length;
    return { total: studies.length, cached, pending, failed, studies };
  }

  /**
   * QIDO-RS: Search for Studies
   * GET /dicom-web/studies?PatientID=...&Modality=...&limit=...
   */
  async searchStudies(filter: {
    PatientID?: string;
    Modality?: string;
    StudyInstanceUID?: string;
    limit?: number;
    offset?: number;
  }) {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findMany) return [];
    const where: any = {};
    if (filter.PatientID) where.patientId = filter.PatientID;
    if (filter.Modality) where.modality = filter.Modality;
    if (filter.StudyInstanceUID)
      where.studyInstanceUid = filter.StudyInstanceUID;
    return model.findMany({
      where,
      take: filter.limit ?? 50,
      skip: filter.offset ?? 0,
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * QIDO-RS: Search for Series
   * GET /dicom-web/studies/{study}/series
   */
  async searchSeries(studyInstanceUid: string) {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findMany) return [];
    return model.findMany({
      where: { studyInstanceUid },
      orderBy: { createdAt: "asc" },
    });
  }

  /**
   * QIDO-RS: Search for Instances
   */
  async searchInstances(studyInstanceUid: string, seriesInstanceUid?: string) {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findMany) return [];
    const where: any = { studyInstanceUid };
    if (seriesInstanceUid) where.seriesInstanceUid = seriesInstanceUid;
    return model.findMany({ where });
  }

  /**
   * WADO-RS: Retrieve Instance
   * GET /dicom-web/studies/{study}/series/{series}/instances/{sop}
   * 优先读取 StorageDriver 中的真实 DICOM 文件; 无文件时回退构建 Part 10 占位 buffer
   */
  async retrieveInstance(sopInstanceUid: string): Promise<{
    id: string;
    storagePath: string;
    size: number;
    mimeType: string;
    buffer: Buffer;
  }> {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findUnique) {
      throw new NotFoundException(`DICOM Web not available`);
    }
    const inst = await model.findUnique({ where: { sopInstanceUid } });
    if (!inst)
      throw new NotFoundException(`Instance ${sopInstanceUid} not found`);

    let buffer: Buffer | null = null;
    if (inst.storagePath) {
      try {
        const raw = await this.storage.get(inst.storagePath);
        buffer = raw && raw.length > 0 ? raw : null;
      } catch {
        buffer = null;
      }
    }
    if (!buffer) {
      buffer = this.buildPart10Buffer(inst);
    }
    return {
      id: inst.id,
      storagePath: inst.storagePath ?? `wado-rs://default/${sopInstanceUid}`,
      size: buffer.length,
      mimeType: "application/dicom",
      buffer,
    };
  }

  /**
   * 构建真实 DICOM Part 10 格式 buffer
   * 128 preamble + DICM + File Meta Information (Group 0002 Explicit VR LE) + Data Set
   */
  private buildPart10Buffer(inst: any): Buffer {
    const sopClass = inst.sopClassUid ?? "1.2.840.10008.5.1.4.1.1.2";
    const sopUid = inst.sopInstanceUid;
    const studyUid = inst.studyInstanceUid ?? "";
    const seriesUid = inst.seriesInstanceUid ?? "";
    const transferSyntax = inst.transferSyntax ?? "1.2.840.10008.1.2.1";
    const isExplicit = transferSyntax !== "1.2.840.10008.1.2";

    const valBytes = (s: string): Buffer => {
      const b = Buffer.from(s, "utf8");
      return s.length % 2 !== 0 ? Buffer.concat([b, Buffer.from([0])]) : b;
    };
    const u16le = (n: number): Buffer => {
      const b = Buffer.alloc(2);
      b.writeUInt16LE(n, 0);
      return b;
    };
    const u32le = (n: number): Buffer => {
      const b = Buffer.alloc(4);
      b.writeUInt32LE(n, 0);
      return b;
    };

    const encodeElement = (
      g: number,
      e: number,
      vr: string,
      value: Buffer,
    ): Buffer => {
      const parts: Buffer[] = [u16le(g), u16le(e)];
      if (isExplicit) {
        parts.push(Buffer.from(vr.padEnd(2, " "), "ascii"));
        const longVr = ["OB", "OD", "OF", "OL", "OW", "SQ", "UC", "UN", "UR"];
        if (longVr.includes(vr)) {
          parts.push(u16le(0), u32le(value.length));
        } else {
          parts.push(u16le(value.length));
        }
      } else {
        parts.push(u32le(value.length));
      }
      parts.push(value);
      if (value.length % 2 !== 0) parts.push(Buffer.from([0]));
      return Buffer.concat(parts);
    };

    const metaElements: Buffer[] = [];
    metaElements.push(
      encodeElement(0x0002, 0x0001, "OB", Buffer.from([0x01, 0x00])),
    );
    metaElements.push(encodeElement(0x0002, 0x0002, "UI", valBytes(sopClass)));
    metaElements.push(encodeElement(0x0002, 0x0003, "UI", valBytes(sopUid)));
    metaElements.push(encodeElement(0x0002, 0x000d, "UI", valBytes(studyUid)));
    metaElements.push(encodeElement(0x0002, 0x000e, "UI", valBytes(seriesUid)));
    metaElements.push(
      encodeElement(0x0002, 0x0010, "UI", valBytes(transferSyntax)),
    );
    metaElements.push(
      encodeElement(
        0x0002,
        0x0012,
        "UI",
        valBytes("1.2.840.10008.5.1.4.1.2.1.1"),
      ),
    );
    metaElements.push(
      encodeElement(0x0002, 0x0013, "SH", valBytes("G005-RIS-WADO-3.0")),
    );

    const metaBody = Buffer.concat(metaElements);
    const glBuf = u32le(metaBody.length);
    const groupLen = encodeElement(0x0002, 0x0000, "UL", glBuf);

    const fileMeta = Buffer.concat([groupLen, metaBody]);
    const preamble = Buffer.alloc(128, 0);
    const dicm = Buffer.from("DICM", "ascii");

    const dsElements: Buffer[] = [];
    const ed = (g: number, e: number, vr: string, v: Buffer) => {
      dsElements.push(encodeElement(g, e, vr, v));
    };
    if (inst.patientName) ed(0x0010, 0x0010, "PN", valBytes(inst.patientName));
    if (inst.patientId) ed(0x0010, 0x0020, "LO", valBytes(inst.patientId));
    if (inst.modality) ed(0x0008, 0x0060, "CS", valBytes(inst.modality));
    ed(0x0008, 0x0016, "UI", valBytes(sopClass));
    ed(0x0008, 0x0018, "UI", valBytes(sopUid));
    ed(0x0020, 0x000d, "UI", valBytes(studyUid));
    ed(0x0020, 0x000e, "UI", valBytes(seriesUid));
    ed(0x0028, 0x0002, "US", u16le(1));
    ed(0x0028, 0x0010, "US", u16le(1));
    ed(0x0028, 0x0011, "US", u16le(1));
    ed(0x0028, 0x0100, "US", u16le(8));
    ed(0x0028, 0x0004, "CS", valBytes("MONOCHROME2"));

    const dataset = Buffer.concat(dsElements);
    return Buffer.concat([preamble, dicm, fileMeta, dataset]);
  }

  /**
   * WADO-RS: Retrieve Metadata
   */
  async retrieveMetadata(sopInstanceUid: string) {
    const inst = await this.retrieveInstance(sopInstanceUid);
    return {
      "00020002": { vr: "UI", Value: ["1.2.840.10008.5.1.4.1.1.2"] },
      "00080018": { vr: "UI", Value: [sopInstanceUid] },
      sopInstanceUID: sopInstanceUid,
      size: inst.buffer.length,
    };
  }

  /**
   * STOW-RS: Store Instance
   * POST /dicom-web/studies/{study}
   */
  async storeInstance(
    studyInstanceUid: string,
    seriesInstanceUid: string,
    sopInstanceUid: string,
    modality: string,
    sopClassUid: string,
    sizeBytes: number,
    storagePath: string,
    patientId?: string,
    transferSyntax?: string,
  ) {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.create) {
      throw new NotFoundException("DICOM Web persistence not available");
    }
    let safePath: string;
    try {
      safePath = assertSafeRelativePath(this.storageRoot, storagePath);
    } catch (e) {
      if (e instanceof UnsafePathError) {
        throw new BadRequestException(`Invalid storagePath: ${e.message}`);
      }
      throw e;
    }
    const created = await model.create({
      data: {
        tenantId: currentTenantId(),
        studyInstanceUid,
        seriesInstanceUid,
        sopInstanceUid,
        sopClassUid,
        modality,
        patientId,
        sizeBytes,
        storagePath: safePath,
        transferSyntax,
      },
    });
    try {
      await this.dicomDimse?.maybeRequestStorageCommitment([studyInstanceUid]);
    } catch {}
    return created;
  }

  /**
   * [G005 W3-BackendParity] WADO-RS study 级元数据 (DICOM JSON, PS3.18)
   * GET /dicom-web/studies/{study}
   * 有 DB 时从实例派生 (patientName/modality/series 数), 无 DB 时返回最小 DICOM JSON 占位。
   */
  async getStudyMetadata(
    studyInstanceUid: string,
  ): Promise<Record<string, unknown>> {
    let modality = "CT";
    let patientName = "UNKNOWN^PATIENT";
    let seriesCount = 0;
    const model = (this.prisma as any).dicomInstance;
    if (model?.findMany) {
      try {
        const rows: any[] = await model.findMany({
          where: { studyInstanceUid },
        });
        if (rows.length > 0) {
          modality = rows[0]?.modality ?? modality;
          patientName = rows[0]?.patientName ?? patientName;
          seriesCount = new Set(
            rows.map((r) => r.seriesInstanceUid).filter(Boolean),
          ).size;
        }
      } catch {
        // DB 不可用 → 占位
      }
    }
    return {
      "0020000D": { vr: "UI", Value: [studyInstanceUid] },
      "00100010": { vr: "PN", Value: [{ Alphabetic: patientName }] },
      "00080061": { vr: "CS", Value: [modality] },
      "00201206": { vr: "IS", Value: [seriesCount || 1] },
    };
  }

  /**
   * [G005 W3-BackendParity] WADO-RS series 级元数据 (DICOM JSON)
   * GET /dicom-web/studies/{study}/series/{series}
   */
  async getSeriesMetadata(
    studyInstanceUid: string,
    seriesInstanceUid: string,
  ): Promise<Record<string, unknown>> {
    let modality = "CT";
    let seriesNumber = 1;
    let instances = 0;
    const model = (this.prisma as any).dicomInstance;
    if (model?.findMany) {
      try {
        const rows: any[] = await model.findMany({
          where: { studyInstanceUid, seriesInstanceUid },
        });
        if (rows.length > 0) {
          modality = rows[0]?.modality ?? modality;
          seriesNumber = Number(rows[0]?.seriesNumber ?? 1) || 1;
          instances = rows.length;
        }
      } catch {
        // DB 不可用 → 占位
      }
    }
    return {
      "0020000E": { vr: "UI", Value: [seriesInstanceUid] },
      "00080060": { vr: "CS", Value: [modality] },
      "00201209": { vr: "IS", Value: [seriesNumber] },
      "00201208": { vr: "IS", Value: [instances || 1] },
    };
  }

  /**
   * Get Capabilities
   */
  getCapabilities() {
    return {
      version: "3.0.2.2",
      qido: { search: true, limit: 100, maxResults: 10000 },
      wado: { retrieve: true, metadata: true, frame: true, bulkData: false },
      stow: { store: true, scp: true, scu: false },
      transferSyntaxes: [
        "1.2.840.10008.1.2.1", // Explicit VR Little Endian
        "1.2.840.10008.1.2", // Implicit VR Little Endian
        "1.2.840.10008.1.2.4.70", // JPEG Lossless
      ],
    };
  }
}
