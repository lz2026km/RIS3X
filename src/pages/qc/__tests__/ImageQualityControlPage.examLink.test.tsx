// [G005 1B P0] 影像质控页: examId 缺失禁用回写 / 通过走状态机 / 重拍用 examId
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImageQualityControlPage from "../ImageQualityControlPage";

const mocks = vi.hoisted(() => ({
  listResults: vi.fn(),
  getStatsV2: vi.fn(),
  scoreV2: vi.fn(),
  updateState: vi.fn(),
  requestRetake: vi.fn(),
  getById: vi.fn(),
}));

vi.mock("../../../services/api/qcImageAiApi", () => ({
  qcImageAiApi: {
    listResults: mocks.listResults,
    getStatsV2: mocks.getStatsV2,
    scoreV2: mocks.scoreV2,
  },
}));

vi.mock("../../../services/api/worklistApi", () => ({
  RETAKE_REASON_OPTIONS: [],
  worklistApi: {
    updateState: mocks.updateState,
    requestRetake: mocks.requestRetake,
    getById: mocks.getById,
  },
}));

const baseRecord = {
  id: "rec-1",
  studyId: "EX-1",
  examId: "EX-1",
  instanceId: "inst-1",
  accessionNumber: "ACC-1",
  patientName: "张三",
  modality: "CT",
  device: "QC-AI v2",
  examDate: "2026-01-01",
  score: 4,
  maxScore: 5,
  issues: [],
  aiModel: "qc-ai-v2.1",
  status: "pending" as const,
  createdAt: "2026-01-01T00:00:00Z",
};

const stats = {
  totalScores: 1,
  avgArtifactMotion: 4,
  avgArtifactMetal: 4,
  avgArtifactRing: 4,
  avgArtifactOverall: 4,
  avgPositioningSetup: 4,
  avgPositioningRotation: 4,
  avgPositioningOffset: 4,
  avgPositioningOverall: 4,
  avgExposureScore: 4,
  avgOverall: 4,
  byModality: {},
  byDate: {},
  byOperator: {},
};

describe("ImageQualityControlPage exam linkage", () => {
  // [v3.0.6.24-3] DataTable 挂载后列配置 effect 会 setState 重建 tbody;
  // 若点击落在重建前的旧按钮节点上, React 收不到 onClick。先冲刷挂起渲染再交互。
  const flushPendingRenders = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

  beforeEach(() => {
    mocks.getStatsV2.mockResolvedValue({ success: true, data: stats });
    mocks.updateState.mockResolvedValue({ success: true });
    mocks.getById.mockResolvedValue({
      success: true,
      data: { id: "EX-1", state: "IMAGE_READY" },
    });
  });

  it("disables QC actions for records without examId", async () => {
    mocks.listResults.mockResolvedValue({
      success: true,
      data: [
        baseRecord,
        {
          ...baseRecord,
          id: "rec-2",
          studyId: "",
          examId: undefined,
          instanceId: "inst-2",
          accessionNumber: undefined,
          patientName: "--",
        },
      ],
    });

    render(<ImageQualityControlPage />);
    await waitFor(() => expect(screen.getByText("张三")).toBeInTheDocument());
    await flushPendingRenders();

    const passButtons = screen.getAllByRole("button", { name: /通过/ });
    const rejectButtons = screen.getAllByRole("button", { name: /驳回/ });
    expect(passButtons).toHaveLength(2);
    expect(rejectButtons).toHaveLength(2);
    expect(passButtons[0]).not.toBeDisabled();
    expect(passButtons[1]).toBeDisabled();
    expect(rejectButtons[0]).not.toBeDisabled();
    expect(rejectButtons[1]).toBeDisabled();
    expect(screen.getAllByText("未关联检查").length).toBeGreaterThan(0);
  });

  it("advances COMPLETED → IMAGE_READY → QC_PASS using the real examId", async () => {
    mocks.listResults.mockResolvedValue({ success: true, data: [baseRecord] });
    mocks.getById.mockResolvedValue({
      success: true,
      data: { id: "EX-1", state: "COMPLETED" },
    });

    render(<ImageQualityControlPage />);
    await waitFor(() => expect(screen.getByText("张三")).toBeInTheDocument());
    await flushPendingRenders();

    await userEvent.click(screen.getByRole("button", { name: /通过/ }));

    await waitFor(() => expect(mocks.updateState).toHaveBeenCalledTimes(2));
    expect(mocks.updateState).toHaveBeenNthCalledWith(1, "EX-1", "IMAGE_READY");
    expect(mocks.updateState).toHaveBeenNthCalledWith(
      2,
      "EX-1",
      "QC_PASS",
      "影像质控通过",
    );
    expect(mocks.getById).toHaveBeenCalledWith("EX-1");
    expect(mocks.updateState).not.toHaveBeenCalledWith(
      "inst-1",
      expect.anything(),
      expect.anything(),
    );
  });

  it("requires manual scores before saving", async () => {
    mocks.listResults.mockResolvedValue({ success: true, data: [] });

    render(<ImageQualityControlPage />);
    await waitFor(() => expect(mocks.getStatsV2).toHaveBeenCalled());

    await userEvent.type(
      screen.getByPlaceholderText("检查实例 ID"),
      "inst-manual",
    );
    await userEvent.click(screen.getByRole("button", { name: /保存人工评分/ }));

    expect(mocks.scoreV2).not.toHaveBeenCalled();
  });

  it("registers a retake against the real examId with the selected reason", async () => {
    mocks.listResults.mockResolvedValue({
      success: true,
      data: [{ ...baseRecord, status: "rejected" as const }],
    });
    mocks.requestRetake.mockResolvedValue({ success: true });

    render(<ImageQualityControlPage />);
    await waitFor(() => expect(screen.getByText("张三")).toBeInTheDocument());
    await flushPendingRenders();

    fireEvent.click(screen.getByRole("button", { name: /重拍登记/ }));
    await userEvent.click(
      await screen.findByRole(
        "button",
        { name: /确认重拍登记/ },
        { timeout: 5000 },
      ),
    );

    await waitFor(() => expect(mocks.requestRetake).toHaveBeenCalledTimes(1));
    expect(mocks.requestRetake.mock.calls[0]![0]).toBe("EX-1");
  });
});
