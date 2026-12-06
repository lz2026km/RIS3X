/**
 * [G005 v3.0.6.11-90 Wave 4B (G-10)] DL 降噪确定性处理 spec
 * - PNG 编解码 roundtrip
 * - 中值滤波去噪效果 (PSNR 提升)
 * - 合成帧确定性 (同种子 → 同结果)
 * - AiPlatformService.denoiseImage: 真实图路径 / 合成回退路径 / 指标范围 / 审计不阻断
 */
import { AiPlatformService } from "./aiplatform.service";
import {
  decodePng,
  encodePng,
  hashString,
  medianFilter,
  psnr,
  ssim,
  syntheticFrame,
} from "./denoise-processor";
import { estimateNoise } from "./noise-estimator";

const makePrisma = () =>
  ({
    auditLog: { create: jest.fn() },
  }) as never;

describe("denoise-processor PNG 编解码", () => {
  it("encode → decode 灰度 roundtrip 保真", () => {
    const w = 16;
    const h = 12;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = (i * 7) % 256;
    const png = encodePng(w, h, gray, 1);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    const decoded = decodePng(png)!;
    expect(decoded.width).toBe(w);
    expect(decoded.height).toBe(h);
    expect(decoded.channels).toBe(1);
    expect([...decoded.data]).toEqual([...gray]);
  });

  it("encode → decode RGB roundtrip 保真", () => {
    const w = 8;
    const h = 8;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < rgb.length; i++) rgb[i] = (i * 11) % 256;
    const decoded = decodePng(encodePng(w, h, rgb, 3))!;
    expect(decoded.channels).toBe(3);
    expect([...decoded.data]).toEqual([...rgb]);
  });

  it("非法输入返回 null (非 PNG / 截断)", () => {
    expect(decodePng(Buffer.from("not-a-png"))).toBeNull();
    expect(decodePng(Buffer.alloc(0))).toBeNull();
  });
});

describe("denoise-processor 滤波与指标", () => {
  it("中值滤波降低 MSE (PSNR 提升)", () => {
    const { noisy, clean } = syntheticFrame(42, 60);
    const filtered = medianFilter(noisy, 256, 256, 1);
    expect(psnr(filtered, clean)).toBeGreaterThan(psnr(noisy, clean));
    expect(ssim(filtered, clean)).toBeGreaterThan(ssim(noisy, clean));
  });

  it("完全相同图像 PSNR=100 / SSIM 接近 1", () => {
    const a = new Uint8Array(64).fill(128);
    expect(psnr(a, a)).toBe(100);
    expect(ssim(a, a)).toBeGreaterThan(0.99);
  });

  it("合成帧确定性: 同种子同强度 → 逐字节一致", () => {
    const f1 = syntheticFrame(7, 50);
    const f2 = syntheticFrame(7, 50);
    expect([...f1.noisy]).toEqual([...f2.noisy]);
    expect([...f1.clean]).toEqual([...f2.clean]);
    const f3 = syntheticFrame(8, 50);
    expect([...f3.noisy]).not.toEqual([...f1.noisy]);
    expect(hashString("abc")).toBe(hashString("abc"));
  });
});

describe("AiPlatformService.denoiseImage (G-10)", () => {
  const svc = new AiPlatformService(makePrisma());

  it("无图 → 合成回退: 指标在合理范围且确定性", async () => {
    const r1 = await svc.denoiseImage({ strength: 50, modelId: "unet" });
    const d1 = r1.data as any;
    expect(d1.source).toBe("synthetic");
    expect(d1.algorithm).toBe("synthetic-phantom");
    expect(d1.width).toBe(256);
    expect(d1.height).toBe(256);
    expect(d1.psnr).toBeGreaterThan(10);
    expect(d1.psnr).toBeLessThan(80);
    expect(d1.ssim).toBeGreaterThan(0.3);
    expect(d1.ssim).toBeLessThan(1);
    expect(d1.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(d1.denoisedBase64).toContain("iVBORw0KGgo");
    const r2 = await svc.denoiseImage({ strength: 50, modelId: "unet" });
    expect((r2.data as any).psnr).toBe(d1.psnr);
    expect((r2.data as any).ssim).toBe(d1.ssim);
  });

  it("studyId 种子化: 同 studyId 结果一致, 不同 studyId 结果不同", async () => {
    const a = await svc.denoiseImage({ studyId: "EX-100", strength: 40 });
    const b = await svc.denoiseImage({ studyId: "EX-100", strength: 40 });
    const c = await svc.denoiseImage({ studyId: "EX-200", strength: 40 });
    expect((a.data as any).psnr).toBe((b.data as any).psnr);
    expect((a.data as any).denoisedBase64).toBe((b.data as any).denoisedBase64);
    expect((c.data as any).denoisedBase64).not.toBe(
      (a.data as any).denoisedBase64,
    );
  });

  it("真实 PNG 图 → median 路径: 输出可解码, 尺寸一致, source=backend", async () => {
    const { noisy } = syntheticFrame(1, 30);
    const png = encodePng(256, 256, noisy, 1).toString("base64");
    const r = await svc.denoiseImage({
      imageBase64: png,
      strength: 30,
      modelId: "cnn",
    });
    const d = r.data as any;
    expect(d.source).toBe("backend");
    expect(d.algorithm).toBe("median-3x3");
    expect(d.width).toBe(256);
    expect(d.height).toBe(256);
    const decoded = decodePng(Buffer.from(d.denoisedBase64, "base64"))!;
    expect(decoded.width).toBe(256);
    expect(decoded.height).toBe(256);
    expect(d.psnr).toBeGreaterThan(15);
    expect(d.psnr).toBeLessThan(60);
    expect(d.ssim).toBeGreaterThan(0.5);
  });

  it("strength 边界钳制 (负数/超 100)", async () => {
    const lo = await svc.denoiseImage({ strength: -10 });
    const hi = await svc.denoiseImage({ strength: 999 });
    expect(Number.isFinite((lo.data as any).psnr)).toBe(true);
    expect(Number.isFinite((hi.data as any).psnr)).toBe(true);
    expect((hi.data as any).strength).toBe(100);
    expect((lo.data as any).strength).toBe(0);
  });
});

describe("AiPlatformService.denoiseImage (G-10 Wave 1B: 可配置核/噪声估计/预设)", () => {
  const svc = new AiPlatformService(makePrisma());

  it("kernel=gaussian: 输出可解码, 算法名含 gaussian, 噪声水平下降", async () => {
    const { noisy } = syntheticFrame(2, 50);
    const png = encodePng(256, 256, noisy, 1).toString("base64");
    const r = await svc.denoiseImage({
      imageBase64: png,
      strength: 50,
      kernel: "gaussian",
    });
    const d = r.data as any;
    expect(d.source).toBe("backend");
    expect(d.algorithm).toContain("gaussian");
    expect(d.kernel).toBe("gaussian");
    const decoded = decodePng(Buffer.from(d.denoisedBase64, "base64"))!;
    expect(decoded.width).toBe(256);
    // 噪声 σ 估计下降 (Laplacian-MAD)
    const afterSigma = estimateNoise(
      new Uint8Array(decoded.data),
      256,
      256,
      1,
    ).sigma;
    const beforeSigma = estimateNoise(noisy, 256, 256, 1).sigma;
    expect(afterSigma).toBeLessThan(beforeSigma);
    expect(d.noiseReduction).toBeGreaterThan(0);
  });

  it("kernel=bilateral / nlmeans: 均返回 backend 结果且预设标记正确", async () => {
    const { noisy } = syntheticFrame(2, 50);
    const png = encodePng(256, 256, noisy, 1).toString("base64");
    for (const kernel of ["bilateral", "nlmeans"] as const) {
      const r = await svc.denoiseImage({
        imageBase64: png,
        strength: 50,
        kernel,
      });
      const d = r.data as any;
      expect(d.source).toBe("backend");
      expect(d.algorithm).toContain(kernel);
      expect(d.preset).toBe("standard");
    }
  });

  it("kernel=dl: 走模型接口 (mock 后端), backendProvider 标注 deterministic-mock", async () => {
    const { noisy } = syntheticFrame(2, 50);
    const png = encodePng(256, 256, noisy, 1).toString("base64");
    const r = await svc.denoiseImage({
      imageBase64: png,
      strength: 50,
      kernel: "dl",
      modelId: "unet",
    });
    const d = r.data as any;
    expect(d.source).toBe("backend");
    expect(d.algorithm).toBe("dl-model");
    expect(d.backend).toContain("deterministic-mock");
    const decoded = decodePng(Buffer.from(d.denoisedBase64, "base64"))!;
    expect(decoded.width).toBe(256);
  });

  it("noiseEstimate: 合成路径自动估计噪声等级 (σ/类型/level)", async () => {
    const r = await svc.denoiseImage({ strength: 60, noiseEstimate: true });
    const d = r.data as any;
    expect(d.noiseEstimate).toBeDefined();
    expect(d.noiseEstimate.sigma).toBeGreaterThan(0);
    expect(["gaussian", "poisson", "mixed"]).toContain(d.noiseEstimate.type);
    expect(d.noiseEstimate.level).toBeGreaterThan(0);
    expect(d.noiseEstimate.level).toBeLessThanOrEqual(100);
  });

  it("noiseEstimate: false 时不返回估计", async () => {
    const r = await svc.denoiseImage({ strength: 40, noiseEstimate: false });
    expect((r.data as any).noiseEstimate).toBeUndefined();
  });

  it("preset=strong: 强度映射 + passes=2", async () => {
    const { noisy } = syntheticFrame(2, 50);
    const png = encodePng(256, 256, noisy, 1).toString("base64");
    const r = await svc.denoiseImage({
      imageBase64: png,
      strength: 30,
      preset: "strong",
      kernel: "median",
    });
    const d = r.data as any;
    expect(d.preset).toBe("strong");
    expect(d.passes).toBe(2);
    expect(d.algorithm).toBe("median-3x3-x2");
  });

  it("preset=light 显式: passes=1 即使 strength>=50", async () => {
    const { noisy } = syntheticFrame(2, 50);
    const png = encodePng(256, 256, noisy, 1).toString("base64");
    const r = await svc.denoiseImage({
      imageBase64: png,
      strength: 60,
      preset: "light",
      kernel: "median",
    });
    const d = r.data as any;
    expect(d.preset).toBe("light");
    expect(d.passes).toBe(1);
  });

  it("处理历史: denoise 后 history 有记录, clear 后为空", async () => {
    const h1 = await svc.denoiseHistory();
    const countBefore = (h1.data as any[]).length;
    await svc.denoiseImage({ strength: 50, modelId: "unet" });
    const h2 = await svc.denoiseHistory();
    const items = h2.data as any[];
    expect(items.length).toBe(countBefore + 1);
    expect(items[0]?.kernel).toBe("median");
    expect(items[0]?.psnr).toBeGreaterThan(0);
    expect(items[0]?.id).toContain("dn-");
    const cleared = await svc.clearDenoiseHistory();
    expect((cleared.data as any).cleared).toBe(true);
    const h3 = await svc.denoiseHistory();
    expect((h3.data as any[]).length).toBe(0);
  });
});

describe("AiPlatformService 演示数据标记", () => {
  const model = {
    id: "model-demo",
    name: "肺结节模型",
    version: "1.0.0",
    endpoint: "http://localhost:9999",
    status: "DEPLOYED",
  };
  const makeSvc = () =>
    new AiPlatformService({
      aiModel: { findUnique: jest.fn().mockResolvedValue(model) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as never);

  it("testAiModel latency 固定且标记 simulated, 两次一致", async () => {
    const svc = makeSvc();
    const a = await svc.testAiModel("model-demo");
    const b = await svc.testAiModel("model-demo");
    const da = a.data[0] as any;
    const db = b.data[0] as any;
    expect(da.latencyMs).toBe(120);
    expect(db.latencyMs).toBe(da.latencyMs);
    expect(da.simulated).toBe(true);
    expect(da.reachable).toBe(true);
    expect(da.status).toBe("OK");
  });

  it("buildMockResult 确定性且假病灶标注 source=demo", () => {
    const svc = makeSvc();
    const a = (svc as any).buildMockResult("model-x");
    const b = (svc as any).buildMockResult("model-x");
    expect(b).toEqual(a);
    expect(a.simulated).toBe(true);
    expect(a.source).toBe("demo");
    expect(a.summary).toContain("演示");
    expect((a.findings as any[]).length).toBeGreaterThan(0);
    for (const finding of a.findings as any[])
      expect(finding.source).toBe("demo");
  });
});

function varianceOfArray(data: Uint8Array): number {
  let s = 0;
  for (let i = 0; i < data.length; i++) s += data[i]!;
  const m = s / data.length;
  let v = 0;
  for (let i = 0; i < data.length; i++) {
    const d = data[i]! - m;
    v += d * d;
  }
  return v / data.length;
}
