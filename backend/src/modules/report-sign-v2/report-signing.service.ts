// [G005 W8-Report] 报告数据签名服务 — 真实密码学摘要 + RSA-SHA256 签名 + TSA + 验签。
// 无真实 HSM: 使用内嵌演示 CA 密钥 (见 report-signing-keys.ts), 但摘要/签名/验签均为真实算法。
// [v3.0.6.19] 签名记录持久化到 report_signatures 表 (原内存 Map), 所有查询带 tenantId。
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { createHash, createSign, createVerify } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { currentTenantId } from "../../common/tenant/tenant-utils";
import { ReportCertificateService } from "./report-certificate.service";
import { ReportTsaService } from "./report-tsa.service";
import {
  DEMO_CA_PRIVATE_KEY_PEM,
  DEMO_CA_PUBLIC_KEY_PEM,
} from "./report-signing-keys";
import { sm3Hex } from "./report-sm3";
import type {
  DigestAlgorithm,
  ReportSignature,
  SignatureContentSnapshot,
  SignatureStatus,
  SignatureVerification,
  SignReportInput,
} from "./report-signing.types";

interface SignatureRow {
  id: string;
  reportId: string;
  signerId: string;
  signerName: string;
  algorithm: string;
  contentHash: string;
  signature: string;
  tsaToken: string;
  certificateId: string;
  content: unknown;
  status: string;
  signedAt: Date;
  supersededAt: Date | null;
  version: number;
}

const emptyContent = (): SignatureContentSnapshot => ({
  findings: "",
  impression: "",
  conclusion: "",
  diagnosis: "",
  recommendations: "",
  qualityScore: null,
  version: 0,
});

@Injectable()
export class ReportSigningService {
  private readonly logger = new Logger(ReportSigningService.name);

  constructor(
    private readonly certificates: ReportCertificateService,
    private readonly tsa: ReportTsaService,
    private readonly prisma: PrismaService,
  ) {}

  /** 规范序列化报告内容 (字段顺序固定 → 确定性摘要) */
  canonicalContent(content: SignatureContentSnapshot): string {
    return JSON.stringify({
      findings: content.findings ?? "",
      impression: content.impression ?? "",
      conclusion: content.conclusion ?? "",
      diagnosis: content.diagnosis ?? "",
      recommendations: content.recommendations ?? "",
      qualityScore: content.qualityScore ?? null,
      version: content.version ?? 0,
    });
  }

  /** 真实摘要: SHA-256 (node:crypto) 或 SM3 (纯 JS 实现) */
  computeDigest(
    content: SignatureContentSnapshot,
    algorithm: DigestAlgorithm = "SHA-256",
  ): string {
    const canonical = this.canonicalContent(content);
    if (algorithm === "SM3") return sm3Hex(canonical);
    return createHash("sha256").update(canonical).digest("hex");
  }

  private toSignature(row: SignatureRow): ReportSignature {
    return {
      reportId: row.reportId,
      signatureId: row.id,
      algorithm: row.algorithm as DigestAlgorithm,
      digest: row.contentHash,
      signature: row.signature,
      signedById: row.signerId,
      signedAt: row.signedAt.toISOString(),
      tsaToken: row.tsaToken,
      certificateSerial: row.certificateId,
      status: row.status as SignatureStatus,
      content: {
        ...emptyContent(),
        ...(row.content as Partial<SignatureContentSnapshot> | null),
      },
      supersededAt: row.supersededAt?.toISOString(),
    };
  }

  /** 对报告内容执行服务端签名 (含 TSA token), 并作废旧的有效签名 (superseded) */
  async signReport(input: SignReportInput): Promise<ReportSignature> {
    const certSerial =
      input.certificateSerial ?? this.certificates.defaultCertificateSerial();
    const cert = this.certificates.get(certSerial);
    if (cert.status === "revoked") {
      throw new NotFoundException(`证书 ${certSerial} 已吊销, 不可用于签名`);
    }
    const signedAt = input.signedAt ?? new Date().toISOString();
    const digest = this.computeDigest(input.content, cert.algorithm);
    const signature = createSign("RSA-SHA256")
      .update(digest)
      .sign(DEMO_CA_PRIVATE_KEY_PEM, "base64");
    const tsaToken = this.tsa.issue({
      digest,
      serial: certSerial,
      algorithm: cert.algorithm,
      tsaTime: signedAt,
    });

    await this.supersede(input.reportId, signedAt);

    const tenantId = currentTenantId();
    const latest = await this.prisma.reportSignature.findFirst({
      where: { reportId: input.reportId, tenantId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const row = (await this.prisma.reportSignature.create({
      data: {
        tenantId,
        reportId: input.reportId,
        signerId: input.signedById,
        signerName: input.signerName ?? input.signedById,
        algorithm: cert.algorithm,
        contentHash: digest,
        signature,
        tsaToken,
        certificateId: certSerial,
        content: {
          ...input.content,
          qualityScore: input.content.qualityScore ?? null,
          version: input.content.version ?? 0,
        } as unknown as Prisma.InputJsonValue,
        status: "valid",
        signedAt: new Date(signedAt),
        version: (latest?.version ?? 0) + 1,
      },
    })) as unknown as SignatureRow;

    void this.persistAudit("REPORT_SIGNED_CRYPTO", {
      reportId: input.reportId,
      signatureId: row.id,
      algorithm: cert.algorithm,
      digest,
      certificateSerial: certSerial,
    });
    return this.toSignature(row);
  }

  /** 作废某报告当前有效签名 (修订/补发时调用) — 状态置 superseded */
  async supersede(
    reportId: string,
    at = new Date().toISOString(),
  ): Promise<number> {
    const res = await this.prisma.reportSignature.updateMany({
      where: { reportId, tenantId: currentTenantId(), status: "valid" },
      data: { status: "superseded", supersededAt: new Date(at) },
    });
    if (res.count > 0)
      void this.persistAudit("REPORT_SIGNATURE_SUPERSEDED", {
        reportId,
        count: res.count,
        at,
      });
    return res.count;
  }

  /** 证书吊销联动: 作废所有使用该证书的签名 */
  async revokeByCertificate(
    serial: string,
    at = new Date().toISOString(),
  ): Promise<number> {
    const res = await this.prisma.reportSignature.updateMany({
      where: {
        certificateId: serial,
        tenantId: currentTenantId(),
        status: { not: "revoked" },
      },
      data: { status: "revoked", supersededAt: new Date(at) },
    });
    if (res.count > 0)
      void this.persistAudit("REPORT_SIGNATURE_CERT_REVOKED", {
        serial,
        count: res.count,
        at,
      });
    return res.count;
  }

  /** 吊销某报告签名 (证书吊销联动) */
  async revokeByReport(
    reportId: string,
    at = new Date().toISOString(),
  ): Promise<number> {
    const res = await this.prisma.reportSignature.updateMany({
      where: {
        reportId,
        tenantId: currentTenantId(),
        status: { not: "revoked" },
      },
      data: { status: "revoked", supersededAt: new Date(at) },
    });
    return res.count;
  }

  /** 该报告最新签名 (无则 null) */
  async getSignature(reportId: string): Promise<ReportSignature | null> {
    const row = await this.prisma.reportSignature.findFirst({
      where: { reportId, tenantId: currentTenantId() },
      orderBy: { version: "desc" },
    });
    return row ? this.toSignature(row as unknown as SignatureRow) : null;
  }

  /** 签名历史 (新→旧) */
  async listSignatures(reportId: string): Promise<ReportSignature[]> {
    const rows = await this.prisma.reportSignature.findMany({
      where: { reportId, tenantId: currentTenantId() },
      orderBy: { version: "desc" },
    });
    return rows.map((r) => this.toSignature(r as unknown as SignatureRow));
  }

  /** 统计 */
  async stats(): Promise<{
    total: number;
    valid: number;
    superseded: number;
    revoked: number;
    reports: number;
  }> {
    const tenantId = currentTenantId();
    const groups = await this.prisma.reportSignature.groupBy({
      by: ["status"],
      where: { tenantId },
      _count: { _all: true },
    });
    const count = (status: string) =>
      groups.find((g) => g.status === status)?._count._all ?? 0;
    const reports = await this.prisma.reportSignature.findMany({
      where: { tenantId },
      distinct: ["reportId"],
      select: { reportId: true },
    });
    return {
      total: groups.reduce((sum, g) => sum + g._count._all, 0),
      valid: count("valid"),
      superseded: count("superseded"),
      revoked: count("revoked"),
      reports: reports.length,
    };
  }

  /**
   * 验签: 证书有效性 + CRL 未吊销 + 摘要匹配 + RSA 签名 + TSA 校验。
   * 可选传入 content: 若与签名时快照不同 → 摘要不匹配 (篡改检测)。
   */
  async verifySignature(
    reportId: string,
    input?: { content?: SignatureContentSnapshot; signatureId?: string },
  ): Promise<SignatureVerification> {
    const tenantId = currentTenantId();
    const row = input?.signatureId
      ? await this.prisma.reportSignature.findFirst({
          where: { reportId, tenantId, id: input.signatureId },
        })
      : await this.prisma.reportSignature.findFirst({
          where: { reportId, tenantId },
          orderBy: { version: "desc" },
        });
    const verifiedAt = new Date().toISOString();
    if (!row) {
      return {
        valid: false,
        reportId,
        signatureId: null,
        algorithm: null,
        reasons: ["NO_SIGNATURE: 该报告没有签名记录"],
        digestMatch: false,
        signatureMatch: false,
        certificateValid: false,
        notRevoked: false,
        tsaValid: false,
        certificate: null,
        signedAt: null,
        signedById: null,
        computedDigest: null,
        verifiedAt,
      };
    }
    const sig = this.toSignature(row as unknown as SignatureRow);
    const content = input?.content ?? sig.content;
    const computedDigest = this.computeDigest(content, sig.algorithm);
    const digestMatch = computedDigest === sig.digest;
    const certificate = this.certificates.find(sig.certificateSerial);
    const certificateValid = certificate
      ? this.certificates.isValidAt(sig.certificateSerial, sig.signedAt)
      : false;
    const notRevoked = certificate
      ? !this.certificates.isRevoked(sig.certificateSerial)
      : false;
    const tsaValid = this.tsa.verify(
      sig.tsaToken,
      sig.digest,
      sig.certificateSerial,
    );
    let signatureMatch = false;
    try {
      signatureMatch = createVerify("RSA-SHA256")
        .update(sig.digest)
        .verify(DEMO_CA_PUBLIC_KEY_PEM, sig.signature, "base64");
    } catch {
      signatureMatch = false;
    }

    const reasons: string[] = [];
    if (!digestMatch)
      reasons.push("DIGEST_MISMATCH: 内容摘要与签名不一致 (疑似篡改)");
    if (!signatureMatch) reasons.push("SIGNATURE_INVALID: 数字签名校验失败");
    if (!certificateValid) reasons.push("CERT_EXPIRED: 签名证书不在有效期内");
    if (!notRevoked) reasons.push("CERT_REVOKED: 签名证书已被吊销 (CRL)");
    if (!tsaValid) reasons.push("TSA_INVALID: 时间戳令牌校验失败");
    if (sig.status === "superseded")
      reasons.push("SUPERSEDED: 该签名已被后续修订签名取代");
    if (sig.status === "revoked") reasons.push("REVOKED: 该签名已被吊销");

    const valid =
      digestMatch &&
      signatureMatch &&
      certificateValid &&
      notRevoked &&
      tsaValid &&
      sig.status === "valid";
    void this.persistAudit("REPORT_SIGNATURE_VERIFIED", {
      reportId,
      signatureId: sig.signatureId,
      valid,
      reasons,
    });
    return {
      valid,
      reportId,
      signatureId: sig.signatureId,
      algorithm: sig.algorithm,
      reasons,
      digestMatch,
      signatureMatch,
      certificateValid,
      notRevoked,
      tsaValid,
      certificate,
      signedAt: sig.signedAt,
      signedById: sig.signedById,
      computedDigest,
      verifiedAt,
    };
  }

  private async persistAudit(
    action: string,
    detail: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          action,
          resource: "report-signature",
          detail: detail as Prisma.InputJsonValue,
          tenantId: currentTenantId(),
        },
      });
    } catch (err) {
      this.logger.warn(
        `[ReportSigning] persist ${action} failed: ${(err as Error).message}`,
      );
    }
  }
}
