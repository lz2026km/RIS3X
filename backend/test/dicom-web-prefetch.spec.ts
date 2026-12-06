import { Test } from "@nestjs/testing";
import { DicomWebController } from "../src/dicom-web/dicom-web.controller";
import { DicomWebService } from "../src/dicom-web/dicom-web.service";

function makeConfig(extra: Record<string, string> = {}): any {
  return { get: (key: string, fallback?: string) => extra[key] ?? fallback };
}

function makeStorage(): any {
  return {
    name: "fake",
    get: jest.fn().mockResolvedValue(Buffer.from("DICM")),
    put: jest.fn(),
    delete: jest.fn(),
    list: jest.fn(),
    stat: jest.fn(),
    testConnection: jest.fn(),
  };
}

describe("DicomWebService - prefetch (PACS P0-2 影像预取)", () => {
  it("无 seed 时初始队列为空 (不伪造已缓存)", () => {
    const svc = new DicomWebService({} as any, makeConfig(), undefined);
    const status = svc.getPrefetchStatus();
    expect(status.total).toBe(0);
    expect(status.cached).toBe(0);
    expect(status.pending).toBe(0);
    expect(status.failed).toBe(0);
  });

  it("环境 seed DICOM_PREFETCH_SEED 仅登记为 queued (未真实取回不算 cached)", () => {
    const s = new DicomWebService(
      {} as any,
      makeConfig({ DICOM_PREFETCH_SEED: "ST1,ST2" }),
      undefined,
    );
    const status = s.getPrefetchStatus();
    expect(status.total).toBe(2);
    expect(status.studies.map((x) => x.studyUid)).toEqual(["ST1", "ST2"]);
    expect(
      status.studies.every((x) => x.status === "queued" && x.source === "seed"),
    ).toBe(true);
    expect(status.cached).toBe(0);
  });

  it("prefetchStudies: QIDO 无实例时标记 failed 并带原因", async () => {
    const prisma: any = {
      dicomInstance: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svc = new DicomWebService(prisma, makeConfig(), makeStorage());
    const r = await svc.prefetchStudies(["ST-NEW-1"]);
    expect(r).toEqual({ queued: 1, cached: 0 });
    const status = svc.getPrefetchStatus();
    const entry = status.studies.find((s) => s.studyUid === "ST-NEW-1");
    expect(entry?.status).toBe("failed");
    expect(entry?.error).toContain("QIDO-RS 未返回实例");
    expect(status.failed).toBe(1);
    expect(status.cached).toBe(0);
  });

  it("prefetchStudies: 真实取回实例后才 cached", async () => {
    const prisma: any = {
      dicomInstance: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { storagePath: "a/b.dcm", sopInstanceUid: "1.2.3" },
          ]),
      },
    };
    const storage = makeStorage();
    const svc = new DicomWebService(prisma, makeConfig(), storage);
    const r = await svc.prefetchStudies(["ST-OK"]);
    expect(r).toEqual({ queued: 1, cached: 1 });
    const entry = svc
      .getPrefetchStatus()
      .studies.find((s) => s.studyUid === "ST-OK");
    expect(entry?.status).toBe("cached");
    expect(entry?.instances).toBe(1);
    expect(storage.get).toHaveBeenCalledWith("a/b.dcm");
  });

  it("prefetchStudies: WADO-RS 读取失败标记 failed", async () => {
    const prisma: any = {
      dicomInstance: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { storagePath: "a/b.dcm", sopInstanceUid: "1.2.3" },
          ]),
      },
    };
    const storage = makeStorage();
    storage.get.mockRejectedValue(new Error("ENOENT"));
    const svc = new DicomWebService(prisma, makeConfig(), storage);
    await svc.prefetchStudies(["ST-BAD"]);
    const entry = svc
      .getPrefetchStatus()
      .studies.find((s) => s.studyUid === "ST-BAD");
    expect(entry?.status).toBe("failed");
    expect(entry?.error).toContain("WADO-RS 实例读取失败");
  });

  it("去重 + 空 uid 过滤", async () => {
    const prisma: any = {
      dicomInstance: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svc = new DicomWebService(prisma, makeConfig(), makeStorage());
    const r = await svc.prefetchStudies(["ST-1", "ST-1", "", "  ", "ST-2"]);
    expect(r).toEqual({ queued: 2, cached: 0 });
  });

  it("getPrefetchStatus 汇总 total = cached + pending + failed", async () => {
    const prisma: any = {
      dicomInstance: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svc = new DicomWebService(prisma, makeConfig(), makeStorage());
    await svc.prefetchStudies(["ST-Y1", "ST-Y2"]);
    const status = svc.getPrefetchStatus();
    expect(status.total).toBe(status.cached + status.pending + status.failed);
    expect(status.studies).toHaveLength(status.total);
  });
});

describe("DicomWebController - prefetch", () => {
  let ctrl: DicomWebController;
  let svc: jest.Mocked<DicomWebService>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DicomWebController],
      providers: [
        {
          provide: DicomWebService,
          useValue: {
            getCapabilities: jest.fn(),
            searchStudies: jest.fn(),
            searchSeries: jest.fn(),
            searchInstances: jest.fn(),
            retrieveInstance: jest.fn(),
            retrieveMetadata: jest.fn(),
            storeInstance: jest.fn(),
            prefetchStudies: jest.fn(),
            getPrefetchStatus: jest.fn(),
          },
        },
      ],
    }).compile();
    ctrl = module.get(DicomWebController);
    svc = module.get(DicomWebService);
  });

  beforeEach(() => jest.clearAllMocks());

  it("POST /dicom-web/prefetch 委托 service.prefetchStudies", async () => {
    svc.prefetchStudies.mockResolvedValue({ queued: 2, cached: 1 });
    const r = await ctrl.prefetch({ studyUids: ["A", "B"] });
    expect(svc.prefetchStudies).toHaveBeenCalledWith(["A", "B"]);
    expect(r).toEqual({ queued: 2, cached: 1 });
  });

  it("GET /dicom-web/prefetch/status 委托 service.getPrefetchStatus", () => {
    svc.getPrefetchStatus.mockReturnValue({
      total: 5,
      cached: 3,
      pending: 2,
      failed: 0,
      studies: [],
    });
    const r = ctrl.prefetchStatus();
    expect(svc.getPrefetchStatus).toHaveBeenCalled();
    expect(r.total).toBe(5);
    expect(r.pending).toBe(2);
  });
});
