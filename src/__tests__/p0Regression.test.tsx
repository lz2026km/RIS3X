// [v3.0.6.21-1] 4 个 P0 修复的回归测试: Time-Out 双人核对 / QC examId 关联 /
// 登记 register 闭环 / 报告归属与书写入口
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TimeoutVerifyModal from "../components/worklist/TimeoutVerifyModal";
import type { TimeoutChecklistDto } from "../services/api/worklistApi";
import {
  qcImageAiApi,
  type QcImageAiResult,
  type QcImageAiScoreV2Result,
} from "../services/api/qcImageAiApi";
import { registrationApi } from "../services/api/registrationApi";
import ReportWritePage from "../pages/ReportWritePage";

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
  getList: vi.fn(),
}));

// [v3.0.6.21-1] 统一拦截 API client: 被测试代码仍走真实服务/组件路径,
// 只在最底层替换请求, 以便断言真实 URL / body 与真实错误对象
vi.mock("../services/api/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../services/api/client")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      get: apiMocks.get,
      post: apiMocks.post,
      patch: apiMocks.patch,
      put: apiMocks.put,
      delete: apiMocks.delete,
      getList: apiMocks.getList,
    },
    invalidateApiCache: vi.fn().mockResolvedValue(undefined),
    invalidateApiCacheByPrefix: vi.fn().mockResolvedValue(undefined),
  };
});

// [v3.0.6.21-1] 富文本编辑器在 jsdom 下 innerText 未实现会抛出未捕获拒绝;
// 书写入口回归只关心"加载了哪个报告", 用空壳替换编辑器, 不触碰生产组件
vi.mock("@components/report/v3/R3.WRITING/ReportRichEditor", () => ({
  ReportRichEditor: () => null,
}));

const AUTH_KEY = "ris_current_user";
const TEST_USER = {
  id: "witness-2",
  name: "李医生",
  role: "医生",
  department: "放射科",
  phone: "",
  username: "witness2",
};
const NO_STUB = {
  success: false,
  error: { code: "NO_TEST_STUB", message: "no stub" },
};

beforeEach(() => {
  localStorage.setItem(AUTH_KEY, JSON.stringify(TEST_USER));
  apiMocks.get.mockResolvedValue(NO_STUB);
  apiMocks.post.mockResolvedValue(NO_STUB);
  apiMocks.patch.mockResolvedValue(NO_STUB);
  apiMocks.put.mockResolvedValue(NO_STUB);
  apiMocks.delete.mockResolvedValue(NO_STUB);
  apiMocks.getList.mockResolvedValue({
    success: true,
    data: { items: [], total: 0 },
  });
});

afterEach(() => {
  localStorage.removeItem(AUTH_KEY);
});

// ── P0-1 Time-Out 双人核对 ──────────────────────────────────────────────
function checklistOf(
  overrides: Partial<TimeoutChecklistDto> = {},
): TimeoutChecklistDto {
  return {
    examId: "EX-1",
    verified: true,
    verifiedBy: "verifier-1",
    verifiedAt: "2026-01-01T00:00:00Z",
    patient: {
      id: "P1",
      name: "张三",
      gender: "M",
      age: 50,
      identityPrimary: "P1",
      identitySecondary: "110101199001010001",
      identitySecondaryType: "idCard",
      allergyHistory: null,
      pregnancyStatus: "not_applicable",
      isolationFlag: false,
    },
    exam: {
      id: "EX-1",
      accessionNumber: "ACC-1",
      modality: "CT",
      bodyPart: "胸部",
    },
    consent: { required: true, status: "signed" },
    items: [{ key: "identity", required: true, passed: true, detail: "张三" }],
    checklist: null,
    ...overrides,
  };
}

describe("P0: Time-Out 双人核对", () => {
  it("主核对已完成后由第二人复核: cosign 携带备注并触发放行", async () => {
    apiMocks.get.mockResolvedValue({ success: true, data: checklistOf() });
    apiMocks.post.mockResolvedValue({
      success: true,
      data: {
        ok: true,
        examId: "EX-1",
        cosignedBy: "witness-2",
        cosignedAt: "2026-01-01T01:00:00Z",
        cosignNote: "身份与部位复核一致",
      },
    });
    const onVerified = vi.fn();

    render(
      <TimeoutVerifyModal
        open
        examId="EX-1"
        onCancel={vi.fn()}
        onVerified={onVerified}
      />,
    );

    const note = await screen.findByTestId("timeout-cosign-note");
    fireEvent.change(note, { target: { value: "身份与部位复核一致" } });
    fireEvent.click(screen.getByTestId("timeout-cosign-confirm"));

    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1));
    expect(apiMocks.post).toHaveBeenCalledWith(
      "/worklist/EX-1/timeout-cosign",
      { note: "身份与部位复核一致" },
    );
  });

  it("原核对人不可自复核: 确认按钮禁用, 不提交也不放行", async () => {
    localStorage.setItem(
      AUTH_KEY,
      JSON.stringify({ ...TEST_USER, id: "verifier-1", name: "王医生" }),
    );
    apiMocks.get.mockResolvedValue({
      success: true,
      data: checklistOf({ verifiedBy: "verifier-1" }),
    });
    const onVerified = vi.fn();

    render(
      <TimeoutVerifyModal
        open
        examId="EX-1"
        onCancel={vi.fn()}
        onVerified={onVerified}
      />,
    );

    const confirm = await screen.findByTestId("timeout-cosign-confirm");
    expect(confirm).toBeDisabled();
    expect(screen.getByText(/不能与主核对人相同/)).toBeInTheDocument();
    fireEvent.click(confirm);
    expect(apiMocks.post).not.toHaveBeenCalled();
    expect(onVerified).not.toHaveBeenCalled();
  });

  it("仅主核对提交不放行: 未取得第二人核对时不触发 onVerified", async () => {
    apiMocks.get
      .mockResolvedValueOnce({
        success: true,
        data: checklistOf({
          verified: false,
          verifiedBy: null,
          verifiedAt: null,
        }),
      })
      .mockResolvedValueOnce({ success: true, data: checklistOf() });
    apiMocks.post.mockResolvedValue({
      success: true,
      data: { ok: true, examId: "EX-1", timeoutVerified: true },
    });
    const onVerified = vi.fn();

    render(
      <TimeoutVerifyModal
        open
        examId="EX-1"
        onCancel={vi.fn()}
        onVerified={onVerified}
      />,
    );

    const item = await screen.findByTestId("timeout-item-identity");
    fireEvent.click(within(item).getByRole("checkbox"));
    const okButton = document.querySelector(
      ".ant-modal-footer button.ant-btn-primary",
    ) as HTMLButtonElement;
    expect(okButton).not.toBeDisabled();
    fireEvent.click(okButton);

    await waitFor(() =>
      expect(apiMocks.post).toHaveBeenCalledWith(
        "/worklist/EX-1/timeout-verify",
        expect.objectContaining({
          checklist: expect.objectContaining({ identity: true }),
        }),
      ),
    );
    expect(onVerified).not.toHaveBeenCalled();
    expect(
      await screen.findByTestId("timeout-cosign-note"),
    ).toBeInTheDocument();
  });
});

// ── P0-2 QC examId 关联 ─────────────────────────────────────────────────
const V2_SCORE: QcImageAiScoreV2Result = {
  id: "score-1",
  instanceId: "inst-1",
  modality: "CT",
  artifactScores: { motion: 4, metal: 4, ring: 4 },
  positioningScores: { setup: 4, rotation: 4, offset: 4 },
  exposure: { value: "正常", score: 4 },
  overall: 4,
  examId: "EX-1",
  accessionNumber: "ACC-1",
  patientName: "张三",
  createdAt: "2026-01-01T00:00:00Z",
};

function asV1Rows(
  res: Awaited<ReturnType<typeof qcImageAiApi.listResults>>,
): QcImageAiResult[] {
  if (!res.success || !Array.isArray(res.data)) throw new Error("无评分数据");
  const rows = res.data as QcImageAiResult[];
  if (rows.length === 0 || !("studyId" in rows[0]!))
    throw new Error("评分结果未按 V1 展示形状映射");
  return rows;
}

describe("P0: QC 评分 examId 关联", () => {
  it("后端返回真实 examId 时映射为 studyId/examId", async () => {
    apiMocks.get.mockResolvedValue({ success: true, data: [V2_SCORE] });

    const res = await qcImageAiApi.listResults();

    expect(apiMocks.get).toHaveBeenCalledWith("/qc/image-ai/result-v2?");
    const rows = asV1Rows(res);
    expect(rows[0]?.studyId).toBe("EX-1");
    expect(rows[0]?.examId).toBe("EX-1");
    expect(rows[0]?.patientName).toBe("张三");
  });

  it("examId 缺失时 studyId 为空, 不把 instanceId 冒充检查 ID", async () => {
    apiMocks.get.mockResolvedValue({
      success: true,
      data: [
        {
          ...V2_SCORE,
          examId: undefined,
          accessionNumber: undefined,
          patientName: undefined,
        },
      ],
    });

    const res = await qcImageAiApi.listResults();

    const rows = asV1Rows(res);
    expect(rows[0]?.studyId).toBe("");
    expect(rows[0]?.examId).toBeUndefined();
    expect(rows[0]?.instanceId).toBe("inst-1");
    expect(rows[0]?.studyId).not.toBe("inst-1");
  });
});

// ── P0-3 登记 register 闭环 ─────────────────────────────────────────────
describe("P0: 登记 register 闭环", () => {
  it("携带真实 appointmentId/examId 完成登记并返回检查状态", async () => {
    const body = {
      appointmentId: "APT-9",
      examId: "EX-9",
      patientId: "P9",
      prepConfirmed: true,
      consent: true,
    };
    apiMocks.post.mockResolvedValue({
      success: true,
      data: {
        alreadyRegistered: false,
        patientId: "P9",
        patientName: "张三",
        appointmentId: "APT-9",
        appointmentState: "REGISTERED",
        examId: "EX-9",
        examState: "ARRIVED",
        accessionNumber: "ACC-9",
        registrationNo: "REG-9",
        visitId: "EX-9",
        registeredAt: "2026-01-01T08:00:00Z",
      },
    });

    const res = await registrationApi.register(body);

    expect(apiMocks.post).toHaveBeenCalledWith("/registration/register", body);
    expect(res.success).toBe(true);
    expect(res.data?.examId).toBe("EX-9");
    expect(res.data?.appointmentState).toBe("REGISTERED");
    expect(res.data?.examState).toBe("ARRIVED");
  });

  it("后端拒绝登记时返回真实错误码, 不伪造登记结果", async () => {
    apiMocks.post.mockResolvedValue({
      success: false,
      error: { code: "REGISTRATION_CONFLICT", message: "预约已登记或已取消" },
    });

    const res = await registrationApi.register({
      patientId: "P9",
      examId: "EX-9",
    });

    expect(res.success).toBe(false);
    expect(res.error?.code).toBe("REGISTRATION_CONFLICT");
    expect(res.error?.message).toBe("预约已登记或已取消");
    expect(res.data).toBeUndefined();
  });
});

// ── P0-4 报告归属 / 书写入口 ────────────────────────────────────────────
const REPORT = {
  reportId: "RPT-A",
  id: "RPT-A",
  patientId: "P1",
  patientName: "张三",
  examId: "EX-1",
  modality: "CT",
  status: "WRITING",
  state: "WRITING",
  findings: "",
  impression: "",
  conclusion: "",
  updatedTime: "2026-01-01T00:00:00Z",
};

function renderWritePage(search: string) {
  return render(
    <MemoryRouter initialEntries={[`/write-report${search}`]}>
      <ReportWritePage />
    </MemoryRouter>,
  );
}

describe("P0: 报告归属与书写入口", () => {
  it("指定 reportId 时只加载该报告并展示患者/报告号供核对", async () => {
    apiMocks.get.mockImplementation((path: string) => {
      if (path === "/reports/RPT-A")
        return Promise.resolve({ success: true, data: REPORT });
      return Promise.resolve(NO_STUB);
    });

    renderWritePage("?reportId=RPT-A");

    await waitFor(() =>
      expect(apiMocks.get).toHaveBeenCalledWith("/reports/RPT-A"),
    );
    expect(
      await screen.findByText(/当前报告 RPT-A · 患者 张三/),
    ).toBeInTheDocument();
    expect(apiMocks.get).not.toHaveBeenCalledWith("/reports/RPT-OTHER");
  });

  it("未指定 reportId 时展示空态, 不自动打开列表中的其它患者报告", async () => {
    apiMocks.getList.mockResolvedValue({
      success: true,
      data: {
        items: [
          { reportId: "RPT-OTHER", patientName: "李四", status: "WRITING" },
        ],
        total: 1,
      },
    });

    renderWritePage("");

    expect(await screen.findByText(/尚未指定报告/)).toBeInTheDocument();
    expect(apiMocks.get).not.toHaveBeenCalledWith("/reports/RPT-OTHER");
    expect(
      screen.getByRole("button", { name: /RPT-OTHER/ }),
    ).toBeInTheDocument();
  });

  it("目标报告不存在时展示后端真实错误, 不回退到别的报告", async () => {
    apiMocks.get.mockImplementation((path: string) => {
      if (path === "/reports/MISSING")
        return Promise.resolve({
          success: false,
          error: { code: "NOT_FOUND", message: "Report MISSING not found" },
        });
      return Promise.resolve(NO_STUB);
    });

    renderWritePage("?reportId=MISSING");

    expect(await screen.findByText("报告不存在或无权访问")).toBeInTheDocument();
    expect(screen.getByText(/报告 MISSING 不存在/)).toBeInTheDocument();
    expect(apiMocks.get).not.toHaveBeenCalledWith("/reports/RPT-OTHER");
  });
});
