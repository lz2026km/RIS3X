// [v3.0.6.19-4b] 双签表单: 选择双签医师 + 备注 + 提交真实 /cosign 端点
// 签名人由后端从 JWT 推导 (coSignerId/coSignedAt 落库); 前端只允许当前登录医师本人双签。
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Input,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from "antd";
import { ShieldCheck, UserCheck } from "lucide-react";
import { reportApi, type ReportIntegrityDto } from "@services/api/reportApi";
import { userApi, type UserDto } from "@services/api/userApi";
import { getCurrentUser } from "@utils/auth";
import { AppSelectField } from "@components/common/AppSelectField";
import { t } from "@i18n/appI18n";
import { describeReportError } from "./reportErrorText";

type DoctorOption = UserDto & { title?: string; seniority?: string };

export interface CosignApproveFormProps {
  reportId: string;
  onDone?: (approved: boolean) => void;
}

export default function CosignApproveForm({
  reportId,
  onDone,
}: CosignApproveFormProps) {
  const self = getCurrentUser();
  const [report, setReport] = useState<ReportIntegrityDto | null>(null);
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      const [reportRes, usersRes] = await Promise.allSettled([
        reportApi.getById(reportId),
        userApi.list(0, 200),
      ]);
      if (cancelled) return;
      if (reportRes.status === "fulfilled" && reportRes.value.success) {
        setReport(reportRes.value.data ?? null);
      } else if (reportRes.status === "fulfilled") {
        setError(
          describeReportError(reportRes.value.error?.message) ||
            t("reportIntegrity.cosign.loadFailed"),
        );
      }
      const list =
        usersRes.status === "fulfilled" && usersRes.value.success
          ? ((usersRes.value.data ?? []) as DoctorOption[])
          : [];
      const eligible = list.filter(
        (u) =>
          u.active !== false &&
          ["DOCTOR", "DIRECTOR", "ADMIN"].includes(String(u.role)),
      );
      const withSelf =
        self?.id && !eligible.some((u) => u.id === self.id)
          ? [
              ...eligible,
              {
                id: self.id,
                username: self.name,
                fullName: self.name,
                role: (self.role as UserDto["role"]) ?? "DOCTOR",
              } as DoctorOption,
            ]
          : eligible;
      setDoctors(withSelf);
      const authorId =
        reportRes.status === "fulfilled" && reportRes.value.success
          ? (reportRes.value.data?.doctorId ?? "")
          : "";
      if (self?.id && self.id !== authorId) setSelected(self.id);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [reportId, self?.id, self?.name, self?.role]);

  const authorId = report?.doctorId ?? "";
  const authorName = authorId;
  const options = useMemo(
    () =>
      doctors
        .filter((d) => d.id !== authorId)
        .map((d) => ({
          value: d.id,
          label: `${d.fullName || d.username}${d.department ? ` · ${d.department}` : ""}${d.role ? ` · ${d.role}` : ""}`,
        })),
    [doctors, authorId],
  );

  const validate = useCallback((): boolean => {
    if (!selected) {
      setError(t("reportIntegrity.cosign.selectRequired"));
      return false;
    }
    if (authorId && selected === authorId) {
      setError(t("reportIntegrity.cosign.selfForbidden"));
      return false;
    }
    if (!self?.id || selected !== self.id) {
      setError(t("reportIntegrity.cosign.identityMismatch"));
      return false;
    }
    return true;
  }, [selected, authorId, self?.id]);

  const handleApprove = useCallback(async () => {
    setError(null);
    if (!validate()) return;
    setBusy("approve");
    try {
      const res = await reportApi.cosign(reportId, selected, note);
      if (res.success) {
        message.success(t("reportIntegrity.cosign.success"));
        onDone?.(true);
      } else {
        setError(
          describeReportError(res.error?.message) ||
            t("reportIntegrity.cosign.failed"),
        );
      }
    } catch (err) {
      setError(
        describeReportError((err as Error)?.message) ||
          t("reportIntegrity.cosign.failed"),
      );
    } finally {
      setBusy(null);
    }
  }, [reportId, selected, note, validate, onDone]);

  const handleReject = useCallback(async () => {
    setError(null);
    if (!note.trim()) {
      setError(t("reportIntegrity.cosign.rejectReasonRequired"));
      return;
    }
    setBusy("reject");
    try {
      const res = await reportApi.rejectCosign(reportId, note.trim());
      if (res.success) {
        message.success(t("reportIntegrity.cosign.rejected"));
        onDone?.(false);
      } else {
        setError(
          describeReportError(res.error?.message) ||
            t("reportIntegrity.cosign.failed"),
        );
      }
    } catch (err) {
      setError(
        describeReportError((err as Error)?.message) ||
          t("reportIntegrity.cosign.failed"),
      );
    } finally {
      setBusy(null);
    }
  }, [reportId, note, onDone]);

  if (loading) {
    return (
      <div style={{ padding: 16, textAlign: "center" }}>
        <Spin size="small" />
      </div>
    );
  }

  return (
    <div data-testid="cosign-approve-form">
      <Space size={6} wrap style={{ marginBottom: 8 }}>
        <Tag color="orange" icon={<ShieldCheck size={11} />}>
          {t("reportIntegrity.cosign.waiting")}
        </Tag>
        {authorId && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t("reportIntegrity.cosign.author")}: {authorName}
          </Typography.Text>
        )}
      </Space>
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 8 }}
        />
      )}
      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-secondary)",
            marginBottom: 4,
          }}
        >
          {t("reportIntegrity.cosign.cosigner")}
        </div>
        <AppSelectField
          value={selected || undefined}
          onChange={(v) => setSelected(String(v ?? ""))}
          options={options}
          placeholder={t("reportIntegrity.cosign.cosignerPlaceholder")}
          notFoundContent={
            <span style={{ fontSize: 12 }}>
              {t("reportIntegrity.cosign.noCosigner")}
            </span>
          }
          style={{ width: "100%" }}
          data-testid="cosign-physician-select"
        />
      </div>
      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-secondary)",
            marginBottom: 4,
          }}
        >
          {t("reportIntegrity.cosign.note")}
        </div>
        <Input.TextArea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder={t("reportIntegrity.cosign.notePlaceholder")}
          data-testid="cosign-note"
        />
      </div>
      <Space size={8}>
        <Button
          type="primary"
          icon={<UserCheck size={14} />}
          loading={busy === "approve"}
          disabled={busy !== null}
          onClick={() => void handleApprove()}
          data-testid="cosign-approve-submit"
        >
          {busy === "approve"
            ? t("reportIntegrity.cosign.submitting")
            : t("reportIntegrity.cosign.approve")}
        </Button>
        <Button
          danger
          loading={busy === "reject"}
          disabled={busy !== null}
          onClick={() => void handleReject()}
        >
          {t("reportIntegrity.cosign.reject")}
        </Button>
      </Space>
    </div>
  );
}
