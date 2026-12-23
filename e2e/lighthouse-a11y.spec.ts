// [v3.0.6.23-1] Lighthouse a11y 100 回归守卫 — 升级为全量 serious/critical 0
// ---------------------------------------------------------------------------
// [v3.0.6.24-2] Round C: 核心页从 8 页扩到 16 页, 统一执行完整 axe 扫描,
// 断言全部 serious + critical 违规为 0。
// 原「只锁 4 条 Lighthouse 规则」的口径降级为诊断信息: LH_RULES 仍会在日志中
// 单独留痕, 但不再作为唯一 pass/fail 依据。
// ---------------------------------------------------------------------------
// 豁免纪律: 本轮全部遗留提示已修复, SERIOUS_CRITICAL_EXEMPTIONS 为空。
// 若后续确有个别规则无法修复, 只允许在此逐条登记 { id, reason }, 命中时按
// 规则 id 精确豁免, 禁止整体放宽 serious/critical 断言。
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.env["E2E_BASE_URL"] ?? "http://localhost:5191";

// [v3.0.6.23-1] 原 Lighthouse 实际报出的 4 条失败规则, 仅用于诊断留痕
const LH_RULES = [
  "color-contrast",
  "aria-hidden-focus",
  "label-content-name-mismatch",
  "td-has-header",
] as const;
const LH_RULE_SET: ReadonlySet<string> = new Set<string>(LH_RULES);

// [v3.0.6.23-1] 全量 serious/critical 豁免清单 (本轮为空)
const SERIOUS_CRITICAL_EXEMPTIONS: ReadonlyArray<{
  id: string;
  reason: string;
}> = [];
const EXEMPT_IDS: ReadonlySet<string> = new Set(
  SERIOUS_CRITICAL_EXEMPTIONS.map((e) => e.id),
);

// [v3.0.6.23-1] 核心页清单 (与主 agent 的 Lighthouse 采集口径一致)
// [v3.0.6.24-2] Round C 扩至 16 页: 新增 /qc /patients /dicom-viewer-classic
// /critical-value?tab=alert /report-delivery /patients/:id/360
// /critical-value?tab=5step /device-fault
// [v3.0.6.25-1] Round D 扩至 24 页: 新增 /ai-qc /report-export /export/approval
// /publish /tele-sign /smart-route /qc/pdca /dicom-viewer。
// 候选清单中 /device /dicom-dimse /hanging-protocol /patient 无精确路由, 已跳过:
// 实际路由分别是 /devices、/dicom/dimse、/dicom/hanging-protocols、/patients (含 /patient/* 子路径)。
const CORE_ROUTES = [
  { name: "首页", path: "/" },
  { name: "检查工作列表", path: "/worklist" },
  { name: "登记工作站", path: "/registration" },
  { name: "检查记录", path: "/exams" },
  { name: "检查预约", path: "/appointments" },
  { name: "书写报告", path: "/write-report?reportId=R001" },
  { name: "审核中心", path: "/review-center" },
  { name: "危急值管理", path: "/critical-value" },
  { name: "质控中心", path: "/qc" },
  { name: "患者管理", path: "/patients" },
  { name: "DICOM 经典查看器", path: "/dicom-viewer-classic" },
  { name: "危急值告警", path: "/critical-value?tab=alert" },
  { name: "报告推送中心", path: "/report-delivery" },
  { name: "患者 360 视图", path: "/patients/P000001/360" },
  { name: "危急值 5 步闭环", path: "/critical-value?tab=5step" },
  { name: "设备故障", path: "/device-fault" },
  // [v3.0.6.25-1] Round D 新增 8 页
  { name: "AI 质控 (质控中心 AI Tab)", path: "/ai-qc" },
  { name: "报告导出中心", path: "/report-export" },
  { name: "导出审批中心", path: "/export/approval" },
  { name: "报告发布管理", path: "/publish" },
  { name: "远程签署", path: "/tele-sign" },
  { name: "智能路由", path: "/smart-route" },
  { name: "质控 PDCA 闭环", path: "/qc/pdca" },
  { name: "DICOM 专业查看器", path: "/dicom-viewer" },
  // [v3.0.6.26-1] Round A 新增 8 页
  { name: "统计分析", path: "/statistics" },
  { name: "设备管理", path: "/devices" },
  { name: "远程会诊", path: "/consultation" },
  { name: "诊断词库", path: "/finding-library" },
  { name: "模板管理", path: "/template-management" },
  { name: "医保审核", path: "/insurance-audit" },
  { name: "肿瘤筛查", path: "/cancer-screen" },
  { name: "设备全生命周期", path: "/equipment-lifecycle" },
  // [v3.0.6.27-1] Round A 新增 8 页
  { name: "乳腺科运营", path: "/mammo/operations" },
  { name: "骨科专科", path: "/ortho-specialty" },
  { name: "神经专科", path: "/neuro-specialty" },
  { name: "心血管数据库", path: "/cardiac/database" },
  { name: "医联体", path: "/hie/medical-alliance" },
  { name: "FHIR 服务", path: "/integration/fhir-server" },
  { name: "科室质量", path: "/quality/department" },
  { name: "会签中心", path: "/cosign" },
  // [v3.0.6.28-1] Round A 新增 8 页
  { name: "临床工作台", path: "/workbench" },
  { name: "检查申请单", path: "/exam-orders" },
  { name: "报告列表", path: "/reports" },
  { name: "剂量追踪", path: "/dose-track" },
  { name: "排队叫号", path: "/queue-call" },
  { name: "DICOM 专业工作站", path: "/dicom-viewer-pro" },
  { name: "典型病例库", path: "/typical-cases" },
  { name: "操作日志", path: "/operation-log" },
  // [v3.0.6.29-1] Round A 新增 8 页
  { name: "通知中心", path: "/notification-center" },
  { name: "区域影像", path: "/regional-imaging" },
  { name: "科研管理", path: "/research" },
  { name: "乳腺专科", path: "/mammo/breast-specialty" },
  { name: "AI 医疗器械", path: "/ai-medical-device" },
  { name: "打印管理", path: "/print-management" },
  { name: "多学科协作", path: "/collaboration" },
  { name: "绿色 IT", path: "/green-it" },
  // [v3.0.6.30-1] Round A 新增 8 页
  { name: "报告检索 V2", path: "/report-search-v2" },
  { name: "危急值规则", path: "/critical-value-rule" },
  { name: "特殊评估", path: "/special-assessment" },
  { name: "CA 签名", path: "/ca-signature" },
  { name: "区块链存证", path: "/blockchain-proof" },
  { name: "用户管理", path: "/user-management" },
  { name: "院长驾驶舱", path: "/director-dashboard" },
  { name: "科室驾驶舱", path: "/department-dashboard" },
  // [v3.0.6.31-1] Round C 新增 8 页
  { name: "对比剂注射工作站", path: "/contrast/injection-workstation" },
  { name: "对比剂库存", path: "/contrast/inventory" },
  { name: "心血管质控", path: "/cardiac/qc" },
  { name: "质量管理", path: "/mammo/quality" },
  { name: "技师工作台", path: "/tech/workbench" },
  { name: "KPI 墙", path: "/ops/kpi-wall" },
  { name: "患者宣教", path: "/education/patient-education" },
  { name: "患者服务中心", path: "/patient/service-center" },
  // [v3.0.6.32-1] Round E 新增 8 页 (流程相关)
  { name: "分诊工作台", path: "/triage" },
  { name: "缺陷管理", path: "/defect-management" },
  { name: "流程设计器", path: "/workflow-designer" },
  { name: "路由规则", path: "/routing-rules" },
  { name: "SLA 策略", path: "/sla-policy" },
  { name: "报告审核", path: "/report-review" },
  { name: "报告修订", path: "/report-revisions" },
  { name: "报告书写 V3", path: "/reports/v3-write" },
  // [v3.0.6.33-1] Round B 新增 8 页
  { name: "科研导出中心", path: "/research/export-center" },
  { name: "报告短语库", path: "/report-phrase-bank" },
  { name: "报告 KPI 看板", path: "/report-kpi-dashboard" },
  { name: "医生工作量", path: "/doctor-workload" },
  { name: "诊断准确率", path: "/diagnosis-accuracy" },
  { name: "报告时效", path: "/report-timeliness" },
  { name: "收费项目", path: "/charge-items" },
  { name: "应收账龄", path: "/accounts-receivable" },
  // [v3.0.6.34-1] Round C 新增 8 页
  { name: "用户中心", path: "/user/center" },
  { name: "权限管理", path: "/authority" },
  { name: "临床配置中心", path: "/admin/config" },
  { name: "文件管理", path: "/system/files" },
  { name: "DICOM 打印", path: "/system/dicom-print" },
  { name: "HL7 控制台", path: "/hl7/console" },
  { name: "移动推送", path: "/mobile/push" },
  { name: "数据字典", path: "/dictionary" },
  // [v3.0.6.35-1] Round C 新增 8 页
  { name: "SMART 授权", path: "/integration/smart-auth" },
  { name: "接口监控", path: "/integration/monitor" },
  { name: "HL7 构建器", path: "/integration/hl7-builder" },
  { name: "HL7 归档", path: "/integration/hl7-archive" },
  { name: "VNA 看板", path: "/vna-dashboard" },
  { name: "云存储看板", path: "/cloud-storage" },
  { name: "多院区看板", path: "/multi-site" },
  { name: "区域协作", path: "/regional/collaboration" },
  // [v3.0.6.36-1] Round E 新增 8 页 (全链路)
  { name: "归档报告", path: "/reports/archived" },
  { name: "离线报告包", path: "/reports/offline" },
  { name: "报告缺陷库", path: "/report-defect-library" },
  { name: "报告评分规则", path: "/report-score-rule" },
  { name: "技师排班", path: "/ops/tech-schedule" },
  { name: "教学讲座", path: "/teaching/lecture" },
  { name: "科室委员会", path: "/committee-room" },
  { name: "教学病例库", path: "/teaching/cases" },
  // [v3.0.6.37-1] Round C 新增 7 页 (+ 随访页在 A 项重构后加入)
  { name: "不良事件", path: "/safety/adverse-events" },
  { name: "持续质量改进", path: "/safety/cqi" },
  { name: "患者安全目标", path: "/safety/patient-safety-goals" },
  { name: "根因分析", path: "/safety/rca-analysis" },
  { name: "患者移动端", path: "/mobile/patient" },
  { name: "医生移动端", path: "/mobile/doctor" },
  { name: "护士移动端", path: "/mobile/nurse" },
  { name: "随访管理", path: "/follow-up" },
  // [v3.0.6.38-1] Round B 新增 8 页
  { name: "数据上报中心", path: "/data-report-center" },
  { name: "运营中心", path: "/operations-center" },
  { name: "模板设计器", path: "/template-designer" },
  { name: "模板继承", path: "/template-inheritance" },
  { name: "模板分类", path: "/template-category" },
  { name: "关键词检查", path: "/keyword-check" },
  { name: "AI 报告草稿", path: "/ai-report-draft" },
  { name: "危急值统计", path: "/critical-value-stats" },
  // [v3.0.6.39-1] Round E 新增 8 页
  { name: "耗材管理", path: "/materials" },
  { name: "患者自助服务", path: "/patient/self-service" },
  { name: "患者服务管理", path: "/patient/service-management" },
  { name: "DIMSE 集成", path: "/integration/dimse" },
  { name: "MLLP 配置", path: "/integration/mllp-config" },
  { name: "术语服务器", path: "/terminology-server" },
  { name: "术语同义图", path: "/term-synonym-graph" },
  { name: "技师移动端", path: "/mobile/tech" },
] as const;

// [v3.0.6.26-1] 浅色 + 深色双主题回归: 此前仅扫浅色, 深色对比度从未被守卫覆盖
const A11Y_THEMES = [
  { key: "light", label: "浅色" },
  { key: "dark", label: "深色" },
] as const;

interface ViolationLike {
  id: string;
  impact?: string | null;
  nodes: Array<{
    target: unknown[];
    html?: string;
    failureSummary?: string;
  }>;
}

function formatViolations(violations: ViolationLike[]): string {
  return violations
    .map((v) => {
      const nodes = v.nodes
        .slice(0, 5)
        .map(
          (n) =>
            `    - ${JSON.stringify(n.target)} ${(n.html ?? "").replace(/\s+/g, " ").slice(0, 120)}\n      ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 160)}`,
        )
        .join("\n");
      return `[${v.impact ?? "unknown"}] ${v.id} (${v.nodes.length} nodes)\n${nodes}`;
    })
    .join("\n");
}

async function openPage(
  page: import("@playwright/test").Page,
  path: string,
): Promise<void> {
  await page.goto(`${BASE}${path}`, {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  // 等待懒加载路由与异步数据落地, 避免扫到骨架屏阶段
  await page.waitForTimeout(2500);
  // [v3.0.6.33-1] 关闭动画/过渡后再扫描: 淡入动画的中间透明度会让 axe 误判对比度,
  // 对比度应在最终态评估 (不影响静态颜色问题)。
  await page
    .addStyleTag({
      content:
        "*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; transition-delay: 0s !important; }",
    })
    .catch(() => undefined);
  await page.waitForTimeout(100);

  // [v3.0.6.34-1] 原始 i18n 键泄漏守卫: 页面可见文本不应出现形如 `v3report.xxx.yyy` 的键。
  // 用于验证 locales 死键清理没有误删运行期使用的键。
  const bodyText = await page.locator("body").innerText();
  const rawKey = bodyText.match(
    /\b(?:v3report|v3exam|v3form|v3stats|v3ui|v3dicom|v3time|v3keyword|v3sign|v3security|v3error|insuranceAudit)\.[a-zA-Z][\w.]{4,}/,
  );
  expect(
    rawKey?.[0] ?? null,
    `页面出现未翻译的原始 i18n 键: ${rawKey?.[0]}`,
  ).toBeNull();
}

async function seedA11ySession(
  page: import("@playwright/test").Page,
  theme: "light" | "dark",
): Promise<void> {
  await page.addInitScript((mode: string) => {
    try {
      // [v3.0.6.26-1] 固定主题, 避免系统偏好让对比度结果不稳定
      window.localStorage.setItem("g005-ris-theme", mode);
      window.localStorage.setItem(
        "ris_current_user",
        JSON.stringify({
          id: "A001",
          name: "系统管理员",
          role: "管理员",
          department: "信息科",
          token: "admin-200x200",
        }),
      );
      window.localStorage.setItem(
        "g005_auth",
        JSON.stringify({
          token: "admin-200x200",
          role: "管理员",
          userId: "A001",
          username: "系统管理员",
        }),
      );
    } catch (_) {
      /* localStorage 在部分上下文不可用 */
    }
  }, theme);
}

test.describe("Lighthouse a11y 核心页回归守卫 [v3.0.6.24-2]", () => {
  // [v3.0.6.25-1] 24 页 x 完整 axe 扫描在并行 worker 下较重, 默认 30s 容易超时
  test.describe.configure({ timeout: 120_000 });

  // 避免旧 service worker 缓存页面掩盖真实 DOM (dev / preview 都适用)
  test.use({ serviceWorkers: "block" });

  test.beforeEach(async ({ page }) => {
    await seedA11ySession(page, "light");
  });

  for (const theme of A11Y_THEMES) {
    for (const route of CORE_ROUTES) {
      test(`[${theme.label}] ${route.name} (${route.path}) 全量 serious/critical axe 违规为 0`, async ({
        page,
      }) => {
        if (theme.key !== "light") {
          await seedA11ySession(page, theme.key);
        }
        await openPage(page, route.path);

        // [v3.0.6.23-1] 完整 axe 扫描: 所有 serious/critical 均纳入断言
        const full = await new AxeBuilder({ page }).analyze();
        const seriousCritical = full.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );

        // [v3.0.6.23-1] 诊断信息: 原 Lighthouse 4 规则命中情况
        const lhHits = seriousCritical.filter((v) => LH_RULE_SET.has(v.id));
        if (lhHits.length > 0) {
          console.info(
            `[a11y-guard] ${route.path} Lighthouse 规则提示:\n${formatViolations(lhHits)}`,
          );
        }

        // [v3.0.6.23-1] 诊断信息: 逐条登记的豁免 (正常应为空)
        const exempted = seriousCritical.filter((v) => EXEMPT_IDS.has(v.id));
        if (exempted.length > 0) {
          const detail = SERIOUS_CRITICAL_EXEMPTIONS.filter((e) =>
            exempted.some((v) => v.id === e.id),
          )
            .map((e) => `${e.id}: ${e.reason}`)
            .join("\n");
          console.info(
            `[a11y-guard] ${route.path} 已登记豁免:\n${detail}\n${formatViolations(exempted)}`,
          );
        }

        const blocking = seriousCritical.filter((v) => !EXEMPT_IDS.has(v.id));
        expect(
          blocking,
          `全量 serious/critical axe 违规:\n${formatViolations(blocking)}`,
        ).toEqual([]);

        // [v3.0.6.23-1] 非阻断提示仅留痕 (minor/moderate/best-practice)
        const informational = full.violations.filter(
          (v) => v.impact !== "serious" && v.impact !== "critical",
        );
        if (informational.length > 0) {
          console.info(
            `[a11y-guard] ${route.path} 非阻断提示 (${informational.length} 条规则):\n${formatViolations(informational)}`,
          );
        }
      });
    }
  }
});
