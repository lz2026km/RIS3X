// [G005 W8-Report] ReportSigningService + Certificate + TSA spec
// 覆盖: 真实摘要/RSA 签名/TSA、验签、篡改检测、证书吊销、修订取代、SM3 分支
// [v3.0.6.19] 签名持久化到 report_signatures (内存假 Prisma 模拟表), 不再使用内存 Map
import { ReportSigningService } from "./report-signing.service";
import { ReportCertificateService } from "./report-certificate.service";
import { ReportTsaService } from "./report-tsa.service";
import { sm3Hex } from "./report-sm3";
import type { SignatureContentSnapshot } from "./report-signing.types";

const content = (
  over: Partial<SignatureContentSnapshot> = {},
): SignatureContentSnapshot => ({
  findings: "右肺上叶见 5mm 磨玻璃结节影。",
  impression: "右肺上叶磨玻璃结节, 建议随访。",
  conclusion: "右肺上叶磨玻璃结节, 建议 6 个月后复查。",
  diagnosis: "右肺上叶磨玻璃结节",
  recommendations: "建议 6 个月后复查。",
  qualityScore: 90,
  version: 1,
  ...over,
});

/** 最小 Prisma 假实现: report_signatures 表 + auditLog */
const makePrisma = () => {
  const rows: Array<Record<string, any>> = [];
  let seq = 0;
  const match = (row: Record<string, any>, where: Record<string, any> = {}) => {
    if (where.reportId && row.reportId !== where.reportId) return false;
    if (where.tenantId && row.tenantId !== where.tenantId) return false;
    if (where.id && row.id !== where.id) return false;
    if (where.certificateId && row.certificateId !== where.certificateId)
      return false;
    if (where.status === "valid" && row.status !== "valid") return false;
    if (where.status?.not && row.status === where.status.not) return false;
    return true;
  };
  const prisma = {
    reportSignature: {
      create: jest.fn(async ({ data }: any) => {
        const row = {
          id: `sig-${String(++seq).padStart(6, "0")}`,
          ...data,
          supersededAt: data.supersededAt ?? null,
          createdAt: new Date(),
        };
        rows.push(row);
        return row;
      }),
      findFirst: jest.fn(async ({ where, orderBy }: any) => {
        const found = rows.filter((r) => match(r, where));
        if (orderBy?.version === "desc")
          found.sort((a, b) => b.version - a.version);
        return found[0] ?? null;
      }),
      findMany: jest.fn(async ({ where, orderBy }: any) => {
        const found = rows.filter((r) => match(r, where));
        if (orderBy?.version === "desc")
          found.sort((a, b) => b.version - a.version);
        return found;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const row of rows) {
          if (!match(row, where)) continue;
          Object.assign(row, data);
          count += 1;
        }
        return { count };
      }),
      groupBy: jest.fn(async ({ where }: any) => {
        const groups: Array<{ status: string; _count: { _all: number } }> = [];
        for (const status of ["valid", "superseded", "revoked"]) {
          const n = rows.filter(
            (r) => r.status === status && match(r, where),
          ).length;
          if (n > 0) groups.push({ status, _count: { _all: n } });
        }
        return groups;
      }),
    },
    auditLog: { create: jest.fn(async () => ({})) },
  };
  return prisma;
};

const make = () => {
  const cert = new ReportCertificateService();
  const tsa = new ReportTsaService();
  const prisma = makePrisma();
  const svc = new ReportSigningService(cert, tsa, prisma as never);
  return { cert, tsa, svc, prisma };
};

describe("ReportSigningService (W8 真实签名)", () => {
  it("SM3 摘要与标准向量一致", () => {
    expect(sm3Hex("abc")).toBe(
      "66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0",
    );
  });

  it("签名产出 SHA-256 摘要 + base64 RSA 签名 + TSA, 且验签通过", async () => {
    const { svc } = make();
    const sig = await svc.signReport({
      reportId: "RPT-1",
      content: content(),
      signedById: "D001",
    });
    expect(sig.algorithm).toBe("SHA-256");
    expect(sig.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(sig.signature.length).toBeGreaterThan(100);
    expect(sig.certificateSerial).toBeTruthy();
    const tsa = Buffer.from(sig.tsaToken, "base64").toString("utf8");
    expect(tsa).toContain(sig.digest);

    const v = await svc.verifySignature("RPT-1");
    expect(v.valid).toBe(true);
    expect(v.digestMatch).toBe(true);
    expect(v.signatureMatch).toBe(true);
    expect(v.certificateValid).toBe(true);
    expect(v.notRevoked).toBe(true);
    expect(v.tsaValid).toBe(true);
  });

  it("签名持久化: 新服务实例 (共享同一存储) 仍能读到签名", async () => {
    const { svc, prisma, cert, tsa } = make();
    const sig = await svc.signReport({
      reportId: "RPT-P",
      content: content(),
      signedById: "D001",
    });
    const restarted = new ReportSigningService(cert, tsa, prisma as never);
    const loaded = await restarted.getSignature("RPT-P");
    expect(loaded?.signatureId).toBe(sig.signatureId);
    expect(loaded?.digest).toBe(sig.digest);
  });

  it("内容被篡改 → digestMatch=false, valid=false", async () => {
    const { svc } = make();
    await svc.signReport({
      reportId: "RPT-2",
      content: content(),
      signedById: "D001",
    });
    const v = await svc.verifySignature("RPT-2", {
      content: content({ conclusion: "被篡改的结论" }),
    });
    expect(v.digestMatch).toBe(false);
    expect(v.valid).toBe(false);
    expect(v.reasons.join(" ")).toContain("DIGEST_MISMATCH");
  });

  it("证书吊销后验签失败 (CRL)", async () => {
    const { svc, cert } = make();
    const sig = await svc.signReport({
      reportId: "RPT-3",
      content: content(),
      signedById: "D001",
    });
    cert.revoke(sig.certificateSerial, "私钥泄露");
    const v = await svc.verifySignature("RPT-3");
    expect(v.notRevoked).toBe(false);
    expect(v.valid).toBe(false);
    expect(v.reasons.join(" ")).toContain("CERT_REVOKED");
    const crl = cert.crl();
    expect(crl.entries.some((e) => e.serial === sig.certificateSerial)).toBe(
      true,
    );
  });

  it("SM3 证书 → algorithm=SM3 且摘要 64 位 hex", async () => {
    const { svc, cert } = make();
    const sm3Serial = cert.list({ keyword: "国密" }).data[0]!.serial;
    const sig = await svc.signReport({
      reportId: "RPT-4",
      content: content(),
      signedById: "D001",
      certificateSerial: sm3Serial,
    });
    expect(sig.algorithm).toBe("SM3");
    expect(sig.digest).toMatch(/^[0-9a-f]{64}$/);
    expect((await svc.verifySignature("RPT-4")).valid).toBe(true);
  });

  it("修订后再次签名 → 旧签名 superseded, 新签名有效", async () => {
    const { svc } = make();
    const first = await svc.signReport({
      reportId: "RPT-5",
      content: content(),
      signedById: "D001",
    });
    const second = await svc.signReport({
      reportId: "RPT-5",
      content: content({ conclusion: "修订结论" }),
      signedById: "D002",
    });
    expect(second.signatureId).not.toBe(first.signatureId);
    const history = await svc.listSignatures("RPT-5");
    const old = history.find((s) => s.signatureId === first.signatureId)!;
    expect(old.status).toBe("superseded");
    expect(old.supersededAt).toBeTruthy();
    expect((await svc.getSignature("RPT-5"))!.signatureId).toBe(
      second.signatureId,
    );
    expect((await svc.verifySignature("RPT-5")).valid).toBe(true);
  });

  it("未签名报告验签 → NO_SIGNATURE", async () => {
    const { svc } = make();
    const v = await svc.verifySignature("RPT-NONE");
    expect(v.valid).toBe(false);
    expect(v.reasons.join(" ")).toContain("NO_SIGNATURE");
  });
});

describe("ReportCertificateService (证书注册表持久化)", () => {
  it("onModuleInit 从 report_certificates 加载证书 (不再只靠内存数组)", async () => {
    const dbRow = {
      serial: "05DB000000000001",
      subject: "CN=DB 证书, OU=放射科",
      issuer: "CN=G005 Test CA",
      algorithm: "SHA-256",
      usage: "signature",
      notBefore: new Date(Date.now() - 86_400_000),
      notAfter: new Date(Date.now() + 86_400_000),
      status: "valid",
      keyId: "k1",
      revocationReason: null,
      revokedAt: null,
    };
    const prisma = {
      reportCertificate: {
        findMany: jest.fn(async () => [dbRow]),
        upsert: jest.fn(async () => dbRow),
      },
    };
    const cert = new ReportCertificateService(prisma as never);
    await cert.onModuleInit();
    expect(prisma.reportCertificate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: expect.any(String) }),
      }),
    );
    expect(cert.get("05DB000000000001")).toMatchObject({
      serial: "05DB000000000001",
      status: "valid",
    });
  });
});
