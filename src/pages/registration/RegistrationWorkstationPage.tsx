import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppStaffField } from "../../components/common/AppStaffField";
import { useStaff } from "../../hooks/useStaff";
import {
  Card,
  Row,
  Col,
  Input,
  Button,
  Select,
  Descriptions,
  Checkbox,
  InputNumber,
  Tag,
  Space,
  message,
  Alert,
  Divider,
  Typography,
  Empty,
  List,
  Modal,
  Popconfirm,
} from "antd";
import {
  ScanLine,
  UserCheck,
  CreditCard,
  ShieldAlert,
  Siren,
  ClipboardCheck,
  FileSignature,
  RefreshCw,
  Printer,
  Plus,
  Merge,
  CheckCircle2,
} from "lucide-react";
import { t } from "../../i18n/appI18n";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import {
  registrationApi,
  type ScanResultDto,
  type PrepItemDto,
  type PrepConfirmResultDto,
  type ConsentRecordDto,
  type ChargeDto,
  type ChargeItemDto,
  type RegistrationCandidatesDto,
  type RegistrationClinicalProfileDto,
  type RegisterResultDto,
} from "../../services/api/registrationApi";
import { paymentApi } from "../../services/api/w12PatientApi";
import {
  triageApi,
  type TriageScoreResult,
  type VitalSigns,
} from "../../services/api/triageApi";
import type {
  RegistrationPatientDto,
  StructuredAllergyCodeDto,
} from "../../types/dto";
import {
  printRegistrationLabel,
  settleRegistrationPayment,
} from "./registrationFlow";

const { Text, Title } = Typography;

const DEFAULT_PREP: PrepItemDto[] = [
  {
    key: "identity",
    label: "患者身份双标识核对 (姓名 + 证件号)",
    required: true,
    checked: false,
  },
  {
    key: "order",
    label: "申请单与检查项目核对",
    required: true,
    checked: false,
  },
  { key: "consent", label: "知情同意已签署", required: true, checked: false },
  {
    key: "allergy",
    label: "过敏史 / 对比剂禁忌评估",
    required: true,
    checked: false,
  },
  {
    key: "pregnancy",
    label: "育龄女性妊娠状态确认",
    required: true,
    checked: false,
  },
  {
    key: "renal",
    label: "肾功能 (eGFR) 评估",
    required: false,
    checked: false,
  },
  {
    key: "isolation",
    label: "隔离 / 感染防护确认",
    required: false,
    checked: false,
  },
  {
    key: "prep",
    label: "检查前准备 (禁食/肠道准备/金属物品)",
    required: false,
    checked: false,
  },
  { key: "barcode", label: "条码 / 腕带打印", required: false, checked: false },
];

const PREP_LABEL_KEYS: Record<string, string> = {
  identity: "coreWorkflowC.reg.prep.identity",
  order: "coreWorkflowC.reg.prep.order",
  consent: "coreWorkflowC.reg.prep.consent",
  allergy: "coreWorkflowC.reg.prep.allergy",
  pregnancy: "coreWorkflowC.reg.prep.pregnancy",
  renal: "coreWorkflowC.reg.prep.renal",
  isolation: "coreWorkflowC.reg.prep.isolation",
  prep: "coreWorkflowC.reg.prep.prep",
  barcode: "coreWorkflowC.reg.prep.barcode",
};

const idTypeLabel: Record<string, string> = {
  ID_CARD: "w6Reg.identity.idCard",
  PASSPORT: "w6Reg.identity.passport",
  OFFICER_CARD: "w6Reg.identity.officerCard",
  BIRTH_CERT: "w6Reg.identity.birthCert",
  OTHER: "w6Reg.identity.other",
};

const isolationLabel: Record<string, string> = {
  NONE: "w6Reg.safety.isolation.none",
  CONTACT: "w6Reg.safety.isolation.contact",
  DROPLET: "w6Reg.safety.isolation.droplet",
  AIRBORNE: "w6Reg.safety.isolation.airborne",
  PROTECTIVE: "w6Reg.safety.isolation.protective",
};

const pregLabel: Record<string, string> = {
  NONE: "w6Reg.safety.preg.none",
  PREGNANT: "w6Reg.safety.preg.pregnant",
  UNKNOWN: "w6Reg.safety.preg.unknown",
  NOT_APPLICABLE: "w6Reg.safety.preg.notApplicable",
  POSTPARTUM: "w6Reg.safety.preg.postpartum",
};

const chargeStatusLabel: Record<string, string> = {
  UNPAID: "w6Reg.charge.unpaid",
  PARTIAL: "w6Reg.charge.partial",
  PAID: "w6Reg.charge.paidStatus",
};

const PREG_OPTIONS = [
  { value: "NONE", labelKey: "w6Reg.safety.preg.none" },
  { value: "PREGNANT", labelKey: "w6Reg.safety.preg.pregnant" },
  { value: "UNKNOWN", labelKey: "w6Reg.safety.preg.unknown" },
  { value: "NOT_APPLICABLE", labelKey: "w6Reg.safety.preg.notApplicable" },
  { value: "POSTPARTUM", labelKey: "w6Reg.safety.preg.postpartum" },
];

const ISOLATION_OPTIONS = [
  { value: "NONE", labelKey: "w6Reg.safety.isolation.none" },
  { value: "CONTACT", labelKey: "w6Reg.safety.isolation.contact" },
  { value: "DROPLET", labelKey: "w6Reg.safety.isolation.droplet" },
  { value: "AIRBORNE", labelKey: "w6Reg.safety.isolation.airborne" },
  { value: "PROTECTIVE", labelKey: "w6Reg.safety.isolation.protective" },
];

const COMMON_ALLERGIES: StructuredAllergyCodeDto[] = [
  { code: "373255001", display: "碘对比剂过敏", severity: "MODERATE" },
  { code: "294595009", display: "青霉素过敏", severity: "MILD" },
  { code: "419511003", display: "钆对比剂过敏", severity: "MODERATE" },
  { code: "300916003", display: "乳胶过敏", severity: "MILD" },
];

export function esiLabel(level?: number): string {
  if (!level) return "-";
  return t(`w6Reg.triage.esi${level}`);
}

const RegistrationWorkstationPage: React.FC = () => {
  const navigate = useNavigate();
  const [scanCode, setScanCode] = useState("");
  const [scanType, setScanType] = useState<string | undefined>(undefined);
  const [scanResult, setScanResult] = useState<ScanResultDto | null>(null);
  const [scanning, setScanning] = useState(false);

  const [patient, setPatient] = useState<RegistrationPatientDto | null>(null);
  const [profile, setProfile] = useState<RegistrationClinicalProfileDto | null>(
    null,
  );
  const [vitals, setVitals] = useState<VitalSigns>({});
  const [prepItems, setPrepItems] = useState<PrepItemDto[]>(DEFAULT_PREP);
  const [prepResult, setPrepResult] = useState<PrepConfirmResultDto | null>(
    null,
  );
  const [prepSaving, setPrepSaving] = useState(false);

  const [candidates, setCandidates] =
    useState<RegistrationCandidatesDto | null>(null);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [encounterReloadKey, setEncounterReloadKey] = useState(0);
  const [appointmentId, setAppointmentId] = useState<string | undefined>(
    undefined,
  );
  const [examId, setExamId] = useState<string | undefined>(undefined);
  const [registering, setRegistering] = useState(false);
  const [registerResult, setRegisterResult] =
    useState<RegisterResultDto | null>(null);

  const [consentType, setConsentType] = useState("registration");
  const [consentProcedure, setConsentProcedure] = useState("影像检查登记");
  const [consentSignedBy, setConsentSignedBy] = useState("");
  const [consentWitness, setConsentWitness] = useState("");
  const [consentAgreed, setConsentAgreed] = useState(true);
  const [consentList, setConsentList] = useState<ConsentRecordDto[]>([]);
  const [consentSaving, setConsentSaving] = useState(false);

  const [charge, setCharge] = useState<ChargeDto | null>(null);
  const [payMethod, setPayMethod] = useState("CASH");
  const [paying, setPaying] = useState(false);
  const [chargeBusy, setChargeBusy] = useState(false);
  const [qtyEditing, setQtyEditing] = useState<{
    code: string;
    quantity: number;
  } | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState<number | undefined>(
    undefined,
  );
  const [refundReason, setRefundReason] = useState("");
  const [refunding, setRefunding] = useState(false);

  const [allergyCodeInput, setAllergyCodeInput] = useState("");
  const [allergyDisplayInput, setAllergyDisplayInput] = useState("");
  const [clinicalSaving, setClinicalSaving] = useState(false);

  const [nurseId, setNurseId] = useState<string | undefined>(undefined);
  // [v3.0.6.16-1] 护士清单 (用于派发时回填姓名)
  const { options: nurseOptions } = useStaff("NURSE");
  const [triageResult, setTriageResult] = useState<TriageScoreResult | null>(
    null,
  );
  const [triaging, setTriaging] = useState(false);
  const [esiBusy, setEsiBusy] = useState(false);

  const visitId = examId ?? appointmentId ?? "";
  const selectedExam = candidates?.exams.find((e) => e.id === examId);
  const selectedAppointment = candidates?.appointments.find(
    (a) => a.id === appointmentId,
  );

  const selectPatient = useCallback(async (p: RegistrationPatientDto) => {
    setPatient(p);
    setVitals({ ...p.vitals });
    setPrepItems(DEFAULT_PREP.map((i) => ({ ...i })));
    setPrepResult(null);
    setConsentList([]);
    setTriageResult(null);
    setRegisterResult(null);
    setCharge(null);
    setCandidates(null);
    setAppointmentId(undefined);
    setExamId(undefined);
    setEncounterReloadKey((k) => k + 1);
    try {
      const res = await registrationApi.getClinicalProfile(p.patientId);
      if (res.success && res.data) {
        setProfile(res.data);
        setVitals({ ...res.data.vitals });
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    }
    setCandidatesLoading(true);
    try {
      const res = await registrationApi.getCandidates(p.patientId);
      if (res.success && res.data) {
        setCandidates(res.data);
        const firstAppointment = res.data.appointments[0];
        const firstExam = res.data.exams[0];
        if (firstAppointment) {
          setAppointmentId(firstAppointment.id);
          setExamId(firstAppointment.examId);
        } else if (firstExam) {
          setExamId(firstExam.id);
        }
      } else {
        message.error(
          res.error?.message ?? t("w6RegFlow.candidatesLoadFailed"),
        );
      }
    } catch {
      message.error(t("w6RegFlow.candidatesLoadFailed"));
    } finally {
      setCandidatesLoading(false);
    }
  }, []);

  const doScan = useCallback(
    async (code?: string) => {
      const q = (code ?? scanCode).trim();
      if (!q) {
        message.warning(t("w6Reg.scan.placeholder"));
        return;
      }
      setScanning(true);
      try {
        const res = await registrationApi.scan(q, scanType);
        if (res.success && res.data) {
          setScanResult(res.data);
          if (res.data.matched) {
            await selectPatient(res.data.matched);
            message.success(
              `${t("w6Reg.scan.matcher")}: ${res.data.matched.name}`,
            );
          } else {
            message.info(t("w6Reg.scan.noMatch"));
          }
        } else {
          message.error(res.error?.message ?? t("w6Reg.loadFailed"));
        }
      } catch {
        message.error(t("w6Reg.loadFailed"));
      } finally {
        setScanning(false);
      }
    },
    [scanCode, scanType, selectPatient],
  );

  // 默认载入演示患者, 保证页面首屏即有内容 (确定性)
  useEffect(() => {
    doScan("110101196803120011");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!visitId || !patient) {
      setCharge(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const [prepRes, consentRes, chargeRes] = await Promise.all([
        registrationApi.getPrepConfirm(visitId).catch(() => null),
        registrationApi.listConsents(visitId).catch(() => null),
        registrationApi
          .getCharge(visitId, patient.patientId, patient.name)
          .catch(() => null),
      ]);
      if (cancelled) return;
      if (prepRes?.success && prepRes.data) {
        setPrepResult(prepRes.data);
        setPrepItems(prepRes.data.items);
      } else {
        setPrepResult(null);
        setPrepItems(DEFAULT_PREP.map((i) => ({ ...i })));
      }
      if (consentRes?.success && consentRes.data)
        setConsentList(consentRes.data);
      else setConsentList([]);
      if (chargeRes?.success && chargeRes.data) setCharge(chargeRes.data);
      else setCharge(null);
    };
    void load();
    return () => {
      cancelled = true;
    };
    // 依赖已按 patient 的 id/name 精确跟踪；补入整个 patient 对象会在同值新对象时重复请求。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitId, patient?.patientId, patient?.name, encounterReloadKey]);

  const togglePrep = (key: string, checked: boolean) => {
    setPrepItems((items) =>
      items.map((i) => (i.key === key ? { ...i, checked } : i)),
    );
  };

  const submitPrep = async () => {
    if (!patient || !visitId) {
      message.warning(t("w6RegFlow.noEncounter"));
      return;
    }
    setPrepSaving(true);
    try {
      const res = await registrationApi.prepConfirm(visitId, {
        items: prepItems,
      });
      if (res.success && res.data) {
        setPrepResult(res.data);
        if (res.data.allRequiredChecked)
          message.success(t("w6Reg.prep.success"));
        else message.warning(t("w6Reg.prep.pending"));
      } else {
        message.error(res.error?.message ?? t("w6Reg.saveFailed"));
      }
    } catch {
      message.error(t("w6Reg.saveFailed"));
    } finally {
      setPrepSaving(false);
    }
  };

  const submitConsent = async () => {
    if (!patient) return;
    if (!examId) {
      message.warning(t("w6RegFlow.consentExamRequired"));
      return;
    }
    setConsentSaving(true);
    try {
      const res = await registrationApi.consent(visitId, {
        examId,
        patientId: patient.patientId,
        consentType,
        procedure: consentProcedure,
        agreed: consentAgreed,
        signedBy: consentSignedBy || patient.name,
        witnessName: consentWitness || undefined,
      });
      if (res.success && res.data) {
        setConsentList((l) => [...l, res.data]);
        message.success(t("w6Reg.consent.success"));
      } else {
        message.error(res.error?.message ?? t("w6Reg.saveFailed"));
      }
    } catch {
      message.error(t("w6Reg.saveFailed"));
    } finally {
      setConsentSaving(false);
    }
  };

  const completeRegistration = async () => {
    if (!patient) {
      message.warning(t("w6RegFlow.selectPatientFirst"));
      return;
    }
    if (!appointmentId && !examId) {
      message.warning(t("w6RegFlow.noEncounter"));
      return;
    }
    if (prepResult && !prepResult.allRequiredChecked) {
      message.warning(t("w6RegFlow.prepConfirmFirst"));
    }
    setRegistering(true);
    try {
      const res = await registrationApi.register({
        appointmentId: appointmentId || undefined,
        examId: examId || undefined,
        patientId: patient.patientId,
        prepConfirmed: prepResult?.allRequiredChecked ?? false,
        consent: consentList.some((c) => c.status === "signed"),
        paymentId: charge?.paymentOrderId,
      });
      if (res.success && res.data) {
        setRegisterResult(res.data);
        message.success(
          res.data.alreadyRegistered
            ? t("w6RegFlow.alreadyRegistered")
            : t("w6RegFlow.registerSuccess"),
        );
        const [candRes, chargeRes] = await Promise.all([
          registrationApi.getCandidates(patient.patientId).catch(() => null),
          registrationApi
            .getCharge(res.data.visitId, patient.patientId, patient.name)
            .catch(() => null),
        ]);
        if (candRes?.success && candRes.data) setCandidates(candRes.data);
        if (chargeRes?.success && chargeRes.data) setCharge(chargeRes.data);
      } else {
        message.error(res.error?.message ?? t("w6Reg.saveFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("w6Reg.saveFailed"));
    } finally {
      setRegistering(false);
    }
  };

  const pay = async () => {
    if (!patient || !charge || !visitId) return;
    setPaying(true);
    try {
      const result = await settleRegistrationPayment(
        {
          createFromRegistration: (body) =>
            paymentApi.createFromRegistration(body),
          payOrder: (id, body) => paymentApi.pay(id, body),
          recordLedger: (id, body) => registrationApi.pay(id, body),
        },
        {
          visitId,
          patientId: patient.patientId,
          patientName: patient.name,
          amount: charge.balance,
          method: payMethod,
        },
      );
      if (result.ok) {
        setCharge(result.charge);
        message.success(t("w6RegFlow.paymentSuccess"));
      } else if (result.stage === "ledger") {
        message.warning(t("w6RegFlow.paymentLedgerFailed"));
      } else {
        message.error(result.message || t("w6RegFlow.paymentFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("w6RegFlow.paymentFailed"));
    } finally {
      setPaying(false);
    }
  };

  const refund = async () => {
    if (!charge?.paymentOrderId) {
      message.warning(t("w6RegFlow.noPaymentOrder"));
      return;
    }
    setRefunding(true);
    try {
      const refundRes = await paymentApi.refund(charge.paymentOrderId, {
        amount: refundAmount,
        reason: refundReason || undefined,
      });
      if (!refundRes.success || !refundRes.data) {
        message.error(
          refundRes.error?.message ?? t("w6RegFlow.chargeRefundFailed"),
        );
        return;
      }
      const ledgerRes = await registrationApi.refundCharge(visitId, {
        amount: refundAmount,
        reason: refundReason || undefined,
        paymentId: charge.paymentOrderId,
      });
      if (ledgerRes.success && ledgerRes.data) {
        setCharge(ledgerRes.data);
        setRefundOpen(false);
        setRefundAmount(undefined);
        setRefundReason("");
        message.success(t("w6RegFlow.chargeRefundSuccess"));
      } else {
        message.warning(t("w6RegFlow.paymentLedgerFailed"));
      }
    } catch (err) {
      message.error(
        (err as Error)?.message ?? t("w6RegFlow.chargeRefundFailed"),
      );
    } finally {
      setRefunding(false);
    }
  };

  const updateChargeItem = async (
    code: string,
    body: { quantity?: number; voided?: boolean },
  ) => {
    if (!visitId) return;
    setChargeBusy(true);
    try {
      const res = await registrationApi.updateChargeItem(visitId, code, body);
      if (res.success && res.data) {
        setCharge(res.data);
        message.success(t("w6RegFlow.chargeItemUpdated"));
      } else {
        message.error(res.error?.message ?? t("w6Reg.saveFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("w6Reg.saveFailed"));
    } finally {
      setChargeBusy(false);
    }
  };

  const suggestEsi =
    useCallback(async (): Promise<TriageScoreResult | null> => {
      if (!patient || !examId) return null;
      const res = await triageApi.reTriage({
        examId,
        patientId: patient.patientId,
        patientName: patient.name,
        examType: "CT",
        vitals,
      });
      if (res.success && res.data) {
        setTriageResult(res.data);
        return res.data;
      }
      return null;
    }, [patient, examId, vitals]);

  const submitTriage = async () => {
    if (!patient) return;
    if (!examId) {
      message.warning(t("w6RegFlow.noEncounter"));
      return;
    }
    setTriaging(true);
    try {
      const result = await suggestEsi();
      if (nurseId) {
        // [v3.0.6.16-1] 人员姓名改从真实清单解析 (原从写死数组反查)
        const nurseName =
          nurseOptions.find((n) => n.value === nurseId)?.label ?? nurseId;
        await triageApi.assignNurse(examId, nurseId, nurseName);
      }
      if (result) message.success(t("w6Reg.triage.success"));
      else message.error(t("w6Reg.loadFailed"));
    } catch {
      message.error(t("w6Reg.loadFailed"));
    } finally {
      setTriaging(false);
    }
  };

  const saveClinicalProfile = async () => {
    if (!patient || !profile) return;
    setClinicalSaving(true);
    try {
      const res = await registrationApi.updateClinicalProfile(
        patient.patientId,
        {
          structuredAllergyCodes: profile.structuredAllergyCodes,
          pregnancyStatus: profile.pregnancyStatus,
          isolationFlag: profile.isolationFlag,
          implantHistory: profile.implantHistory,
          renalFunction: profile.renalFunction,
          heightCm: profile.heightCm,
          weightKg: profile.weightKg,
          vitals,
        },
      );
      if (res.success && res.data) {
        setProfile(res.data);
        message.success(t("w6RegFlow.clinicalSaved"));
      } else {
        message.error(res.error?.message ?? t("w6Reg.saveFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("w6Reg.saveFailed"));
    } finally {
      setClinicalSaving(false);
    }
  };

  const addAllergy = () => {
    const display = allergyDisplayInput.trim();
    if (!display) return;
    setProfile((p) =>
      p
        ? {
            ...p,
            structuredAllergyCodes: [
              ...p.structuredAllergyCodes,
              { code: allergyCodeInput.trim(), display, severity: "UNKNOWN" },
            ],
          }
        : p,
    );
    setAllergyCodeInput("");
    setAllergyDisplayInput("");
  };

  const removeAllergy = (index: number) => {
    setProfile((p) =>
      p
        ? {
            ...p,
            structuredAllergyCodes: p.structuredAllergyCodes.filter(
              (_, i) => i !== index,
            ),
          }
        : p,
    );
  };

  const esiColor = (esi?: number) =>
    esi === 1
      ? "var(--color-error-600)"
      : esi === 2
        ? "var(--color-warning-700)"
        : esi === 3
          ? "var(--color-warning-600)"
          : esi === 4
            ? "var(--color-primary-600)"
            : "var(--color-success-600)";

  const scanAllergies =
    scanResult?.matched && scanResult.matched.patientId === patient?.patientId
      ? scanResult.matched.structuredAllergyCodes
      : [];
  const profileAllergies = profile?.structuredAllergyCodes ?? [];
  const effectiveAllergies =
    scanAllergies.length > 0 ? scanAllergies : profileAllergies;
  const allergiesFromScan = scanAllergies.length > 0;
  const allergyIsSeed = allergiesFromScan
    ? scanResult?.source === "seed"
    : profile?.source === "seed";
  const allergyUnknown =
    !allergiesFromScan &&
    profileAllergies.length === 0 &&
    profile?.source === "unknown";
  const allergyRisk = effectiveAllergies.length > 0;

  const egfrValue = profile?.renalFunction?.egfr;
  const renalHighRisk = typeof egfrValue === "number" && egfrValue < 30;
  const renalCaution =
    typeof egfrValue === "number" && egfrValue >= 30 && egfrValue < 60;
  const pregnancyAlert = profile?.pregnancyStatus === "PREGNANT";

  const chargeColumns = [
    { title: t("w6Reg.charge.item"), dataIndex: "name", key: "name" },
    {
      title: t("w6Reg.charge.category"),
      dataIndex: "category",
      key: "category",
    },
    {
      title: t("w6Reg.charge.price"),
      dataIndex: "unitPrice",
      key: "unitPrice",
      render: (v: number) => `¥${v}`,
    },
    { title: t("w6Reg.charge.qty"), dataIndex: "quantity", key: "quantity" },
    {
      title: t("w6Reg.charge.amount"),
      dataIndex: "amount",
      key: "amount",
      render: (v: number) => `¥${v}`,
    },
    {
      title: t("w6Reg.charge.insurance"),
      dataIndex: "insuranceEligible",
      key: "insuranceEligible",
      render: (v: boolean) =>
        v ? (
          <Tag color="green">{t("w6Reg.yes")}</Tag>
        ) : (
          <Tag>{t("w6Reg.no")}</Tag>
        ),
    },
    {
      title: "",
      key: "actions",
      render: (_: unknown, row: ChargeItemDto) =>
        row.voided ? (
          <Tag color="red">{t("w6RegFlow.chargeVoid")}</Tag>
        ) : (
          <Space size={4}>
            <Button
              size="small"
              disabled={chargeBusy}
              title={chargeBusy ? t("examDetail.saving") : undefined}
              onClick={() =>
                setQtyEditing({ code: row.code, quantity: row.quantity })
              }
            >
              {t("w6RegFlow.chargeEditQty")}
            </Button>
            <Popconfirm
              title={t("w6RegFlow.chargeVoidConfirm")}
              onConfirm={() =>
                void updateChargeItem(row.code, { voided: true })
              }
            >
              <Button
                size="small"
                danger
                disabled={chargeBusy}
                title={chargeBusy ? t("examDetail.saving") : undefined}
              >
                {t("w6RegFlow.chargeVoid")}
              </Button>
            </Popconfirm>
          </Space>
        ),
    },
  ];

  const vitalsFields: Array<{
    key: keyof VitalSigns;
    label: string;
    min: number;
    max: number;
  }> = [
    { key: "systolicBp", label: t("w6Reg.safety.bp"), min: 0, max: 400 },
    { key: "heartRate", label: t("w6Reg.safety.hr"), min: 0, max: 400 },
    { key: "temperature", label: t("w6Reg.safety.temp"), min: 25, max: 45 },
    { key: "spo2", label: t("w6Reg.safety.spo2"), min: 0, max: 100 },
    { key: "respiratoryRate", label: t("w6Reg.safety.rr"), min: 0, max: 80 },
  ];

  const printInput = registerResult
    ? {
        patientName: registerResult.patientName ?? patient?.name ?? "",
        patientId: registerResult.patientId,
        documentNo: patient?.documentNo,
        registrationNo: registerResult.registrationNo,
        accessionNumber: registerResult.accessionNumber,
        modality: selectedExam?.modality,
        bodyPart: selectedExam?.bodyPart,
        registeredAt: new Date(registerResult.registeredAt).toLocaleString(),
      }
    : null;

  return (
    <PageContainer padding={24} data-testid="registration-page">
      <Card style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Space align="center" style={{ marginBottom: "var(--space-1, 4px)" }}>
          <ClipboardCheck size={24} color="var(--color-primary-800)" />
          <Title level={4} style={{ margin: 0 }}>
            {t("w6Reg.title")}
          </Title>
          <Tag color="blue">G005 W6</Tag>
        </Space>
        <div>
          <Text type="secondary">{t("w6Reg.subtitle")}</Text>
        </div>
        <Space size={[8, 8]} wrap style={{ marginTop: "var(--space-2, 8px)" }}>
          <Tag>{t("w6Reg.step.search")}</Tag>
          <Tag>{t("w6Reg.step.identity")}</Tag>
          <Tag>{t("w6Reg.step.prep")}</Tag>
          <Tag>{t("w6Reg.step.consent")}</Tag>
          <Tag>{t("w6Reg.step.safety")}</Tag>
          <Tag>{t("w6Reg.step.charge")}</Tag>
          <Tag>{t("w6Reg.step.triage")}</Tag>
        </Space>
      </Card>

      <Row gutter={16}>
        <Col xs={24} lg={8}>
          <Card
            title={
              <Space>
                <ScanLine size={16} />
                {t("w6Reg.scan.title")}
              </Space>
            }
            style={{ marginBottom: "var(--space-4, 16px)" }}
          >
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t("w6Reg.scan.subtitle")}
            </Text>
            <Input
              style={{ marginTop: "var(--space-2, 8px)" }}
              placeholder={t("w6Reg.scan.placeholder")}
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              onPressEnter={() => doScan()}
              allowClear
              data-testid="registration-scan-input"
            />
            <Space
              style={{ marginTop: "var(--space-2, 8px)", width: "100%" }}
              wrap
            >
              <Select
                aria-label={t("w6Reg.scan.type")}
                placeholder={t("w6Reg.scan.type")}
                value={scanType}
                onChange={setScanType}
                allowClear
                style={{ width: 120 }}
                options={[
                  { value: "BARCODE", label: t("coreWorkflowC.reg.barcode") },
                  { value: "QR", label: t("coreWorkflowC.reg.qrCode") },
                  { value: "ID_CARD", label: t("w6Reg.identity.idCard") },
                  { value: "EMPI", label: "EMPI" },
                  { value: "PHONE", label: t("w6Reg.identity.phone") },
                ]}
              />
              <Button
                type="primary"
                icon={<ScanLine size={14} />}
                loading={scanning}
                onClick={() => doScan()}
                data-testid="registration-scan-btn"
              >
                {t("w6Reg.scan.button")}
              </Button>
            </Space>
            <div style={{ marginTop: 6 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t("w6Reg.scan.hint")}
              </Text>
            </div>

            {scanResult && (
              <>
                <Divider style={{ margin: "12px 0" }} />
                <Space size={4} wrap>
                  <Tag color={scanResult.source === "db" ? "green" : "gold"}>
                    {scanResult.source === "db"
                      ? t("w6Reg.scan.sourceDb")
                      : t("w6Reg.scan.sourceSeed")}
                  </Tag>
                  <Tag>
                    {t("w6Reg.scan.type")}: {scanResult.type}
                  </Tag>
                </Space>
                <div style={{ marginTop: "var(--space-2, 8px)" }}>
                  <Text strong>
                    {t("w6Reg.scan.candidates")} ({scanResult.candidates.length}
                    )
                  </Text>
                  {scanResult.candidates.length === 0 ? (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={t("w6Reg.scan.noMatch")}
                    />
                  ) : (
                    <List
                      size="small"
                      dataSource={scanResult.candidates}
                      renderItem={(p) => (
                        <List.Item
                          actions={[
                            <Button
                              key="s"
                              size="small"
                              type="link"
                              onClick={() => selectPatient(p)}
                            >
                              {t("w6Reg.scan.select")}
                            </Button>,
                          ]}
                        >
                          <List.Item.Meta
                            title={<Text strong>{p.name}</Text>}
                            description={`${p.empiId} · ${p.idType === "ID_CARD" ? t("w6Reg.identity.idCard") : p.idType} · ${p.documentNo}`}
                          />
                        </List.Item>
                      )}
                    />
                  )}
                </div>
              </>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={16}>
          {!patient ? (
            <Card>
              <Empty description={t("w6Reg.identity.empty")} />
            </Card>
          ) : (
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              <Card
                title={
                  <Space>
                    <UserCheck size={16} />
                    {t("w6Reg.identity.title")}
                  </Space>
                }
                extra={<Tag color="blue">{visitId || "-"}</Tag>}
              >
                <Descriptions column={3} size="small" bordered>
                  <Descriptions.Item label={t("w6Reg.identity.name")}>
                    {patient.name}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.gender")}>
                    {patient.gender === "MALE"
                      ? "男"
                      : patient.gender === "FEMALE"
                        ? "女"
                        : t("w6Reg.unknown")}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.age")}>
                    {patient.age}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.idType")}>
                    {t(idTypeLabel[patient.idType] ?? patient.idType)}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.documentNo")}>
                    {patient.documentNo}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.empiId")}>
                    <Tag color="purple">{patient.empiId}</Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.insuranceNo")}>
                    {patient.insuranceNo ?? "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.identity.phone")}>
                    {patient.phone ?? "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("w6Reg.safety.isolation")}>
                    <Tag
                      color={
                        patient.isolationFlag === "NONE" ? "default" : "red"
                      }
                    >
                      {t(
                        isolationLabel[patient.isolationFlag] ??
                          patient.isolationFlag,
                      )}
                    </Tag>
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card
                title={
                  <Space>
                    <ClipboardCheck size={16} />
                    {t("w6RegFlow.encounterTitle")}
                  </Space>
                }
                extra={
                  <Space>
                    {candidates && (
                      <Tag
                        color={
                          candidates.source === "db"
                            ? "green"
                            : candidates.source === "seed"
                              ? "gold"
                              : "red"
                        }
                      >
                        {candidates.source === "db"
                          ? t("w6RegFlow.sourceDb")
                          : candidates.source === "seed"
                            ? t("w6RegFlow.sourceSeed")
                            : t("w6RegFlow.sourceUnavailable")}
                      </Tag>
                    )}
                    <Tag>
                      {visitId
                        ? `${t("w6RegFlow.visitId")}: ${visitId}`
                        : t("w6RegFlow.noEncounter")}
                    </Tag>
                  </Space>
                }
              >
                <Row gutter={[12, 12]}>
                  <Col xs={24} md={12}>
                    <Text style={{ fontSize: 12 }}>
                      {t("w6RegFlow.appointment")}
                    </Text>
                    <Select
                      aria-label={t("w6RegFlow.appointment")}
                      style={{ width: "100%" }}
                      loading={candidatesLoading}
                      value={appointmentId}
                      placeholder={t("w6RegFlow.selectAppointment")}
                      allowClear
                      onChange={(v) => {
                        setAppointmentId(v);
                        setExamId(
                          candidates?.appointments.find((a) => a.id === v)
                            ?.examId,
                        );
                        setRegisterResult(null);
                      }}
                      notFoundContent={
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={t("w6RegFlow.noAppointment")}
                        />
                      }
                      options={(candidates?.appointments ?? []).map((a) => ({
                        value: a.id,
                        label: `${a.modality} ${a.bodyPart ?? ""} · ${a.scheduledAt ? new Date(a.scheduledAt).toLocaleString() : "-"} · ${a.state} · ${a.id}`,
                      }))}
                    />
                  </Col>
                  <Col xs={24} md={12}>
                    <Text style={{ fontSize: 12 }}>{t("w6RegFlow.exam")}</Text>
                    <Select
                      aria-label={t("w6RegFlow.exam")}
                      style={{ width: "100%" }}
                      loading={candidatesLoading}
                      value={examId}
                      placeholder={t("w6RegFlow.selectExam")}
                      allowClear
                      onChange={(v) => {
                        setExamId(v);
                        setRegisterResult(null);
                      }}
                      notFoundContent={
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={t("w6RegFlow.noExam")}
                        />
                      }
                      options={(candidates?.exams ?? []).map((e) => ({
                        value: e.id,
                        label: `${e.accessionNumber || e.id} · ${e.modality} ${e.bodyPart} · ${e.state}`,
                      }))}
                    />
                  </Col>
                </Row>
                <Space style={{ marginTop: "var(--space-3, 12px)" }} wrap>
                  <Button
                    type="primary"
                    icon={<CheckCircle2 size={14} />}
                    loading={registering}
                    onClick={completeRegistration}
                    data-testid="registration-complete-btn"
                  >
                    {t("w6RegFlow.completeRegistration")}
                  </Button>
                  <Button
                    icon={<Plus size={14} />}
                    onClick={() => navigate("/patients")}
                  >
                    {t("w6RegFlow.newPatient")}
                  </Button>
                  <Button
                    icon={<Merge size={14} />}
                    onClick={() => navigate("/patients")}
                  >
                    {t("w6RegFlow.mergePatient")}
                  </Button>
                </Space>
                {selectedAppointment && (
                  <div style={{ marginTop: "var(--space-2, 8px)" }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {t("w6RegFlow.appointmentState")}:{" "}
                      {selectedAppointment.state} · {t("w6RegFlow.examState")}:{" "}
                      {selectedExam?.state ?? "-"}
                    </Text>
                  </div>
                )}
                {registerResult && (
                  <Alert
                    style={{ marginTop: "var(--space-3, 12px)" }}
                    type={registerResult.alreadyRegistered ? "info" : "success"}
                    showIcon
                    message={
                      registerResult.alreadyRegistered
                        ? t("w6RegFlow.alreadyRegistered")
                        : t("w6RegFlow.registerSuccess")
                    }
                    description={
                      <Descriptions column={2} size="small">
                        <Descriptions.Item
                          label={t("w6RegFlow.registrationNo")}
                        >
                          {registerResult.registrationNo}
                        </Descriptions.Item>
                        <Descriptions.Item
                          label={t("w6RegFlow.accessionNumber")}
                        >
                          {registerResult.accessionNumber ?? "-"}
                        </Descriptions.Item>
                        <Descriptions.Item
                          label={t("w6RegFlow.appointmentState")}
                        >
                          {registerResult.appointmentState ?? "-"}
                        </Descriptions.Item>
                        <Descriptions.Item label={t("w6RegFlow.examState")}>
                          {registerResult.examState ?? "-"}
                        </Descriptions.Item>
                        <Descriptions.Item label={t("w6RegFlow.registeredAt")}>
                          {new Date(
                            registerResult.registeredAt,
                          ).toLocaleString()}
                        </Descriptions.Item>
                      </Descriptions>
                    }
                    action={
                      <Space direction="vertical">
                        <Button
                          size="small"
                          icon={<Printer size={14} />}
                          onClick={() =>
                            printInput &&
                            printRegistrationLabel(
                              printInput,
                              "wristband",
                              t("w6RegFlow.wristbandTitle"),
                            )
                          }
                        >
                          {t("w6RegFlow.printWristband")}
                        </Button>
                        <Button
                          size="small"
                          icon={<Printer size={14} />}
                          onClick={() =>
                            printInput &&
                            printRegistrationLabel(
                              printInput,
                              "barcode",
                              t("w6RegFlow.barcodeTitle"),
                            )
                          }
                        >
                          {t("w6RegFlow.printBarcode")}
                        </Button>
                      </Space>
                    }
                  />
                )}
              </Card>

              <Row gutter={16}>
                <Col span={12}>
                  <Card
                    title={
                      <Space>
                        <ClipboardCheck size={16} />
                        {t("w6Reg.prep.title")}
                      </Space>
                    }
                    extra={
                      <Space size={4}>
                        {prepResult ? (
                          <Tag
                            color={
                              prepResult.allRequiredChecked ? "green" : "orange"
                            }
                          >
                            {prepResult.allRequiredChecked
                              ? t("w6RegFlow.prepLoaded")
                              : t("w6RegFlow.prepPending")}
                          </Tag>
                        ) : null}
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t("w6Reg.prep.subtitle")}
                        </Text>
                      </Space>
                    }
                  >
                    <Space
                      direction="vertical"
                      size={4}
                      style={{ width: "100%" }}
                    >
                      {prepItems.map((item) => (
                        <Checkbox
                          key={item.key}
                          checked={item.checked}
                          onChange={(e) =>
                            togglePrep(item.key, e.target.checked)
                          }
                          data-testid={`prep-${item.key}`}
                        >
                          <span>
                            {PREP_LABEL_KEYS[item.key]
                              ? t(PREP_LABEL_KEYS[item.key]!)
                              : item.label}
                          </span>
                          <Tag
                            style={{ marginLeft: "var(--space-2, 8px)" }}
                            color={item.required ? "red" : "default"}
                          >
                            {item.required
                              ? t("w6Reg.prep.required")
                              : t("w6Reg.prep.optional")}
                          </Tag>
                        </Checkbox>
                      ))}
                    </Space>
                    <Divider style={{ margin: "12px 0" }} />
                    <Space>
                      <Button
                        type="primary"
                        loading={prepSaving}
                        onClick={submitPrep}
                        data-testid="prep-confirm-btn"
                      >
                        {t("w6Reg.prep.confirm")}
                      </Button>
                      {prepResult &&
                        (prepResult.allRequiredChecked ? (
                          <Tag color="green">{t("w6Reg.prep.allRequired")}</Tag>
                        ) : (
                          <Tag color="orange">
                            {t("w6Reg.prep.pending")} (
                            {prepResult.pendingKeys.length})
                          </Tag>
                        ))}
                    </Space>
                  </Card>
                </Col>

                <Col span={12}>
                  <Card
                    title={
                      <Space>
                        <FileSignature size={16} />
                        {t("w6Reg.consent.title")}
                      </Space>
                    }
                  >
                    <Space
                      direction="vertical"
                      size={8}
                      style={{ width: "100%" }}
                    >
                      <div>
                        <Text style={{ fontSize: 12 }}>
                          {t("w6RegFlow.consentExam")}
                        </Text>
                        <Select
                          aria-label={t("w6RegFlow.consentExam")}
                          style={{ width: "100%" }}
                          value={examId}
                          placeholder={t("w6RegFlow.selectExam")}
                          allowClear
                          onChange={setExamId}
                          options={(candidates?.exams ?? []).map((e) => ({
                            value: e.id,
                            label: `${e.accessionNumber || e.id} · ${e.modality} ${e.bodyPart}`,
                          }))}
                        />
                      </div>
                      <div>
                        <Text style={{ fontSize: 12 }}>
                          {t("w6Reg.consent.type")}
                        </Text>
                        <Select
                          aria-label={t("a11yB.registration.consentType")}
                          style={{ width: "100%" }}
                          value={consentType}
                          onChange={setConsentType}
                          options={[
                            {
                              value: "registration",
                              label: t("w6Reg.consent.registration"),
                            },
                            {
                              value: "contrast",
                              label: t("w6Reg.consent.contrast"),
                            },
                            { value: "mri", label: t("w6Reg.consent.mri") },
                          ]}
                        />
                      </div>
                      <div>
                        <Text style={{ fontSize: 12 }}>
                          {t("w6Reg.consent.procedure")}
                        </Text>
                        <Input
                          aria-label={t("w6Reg.consent.procedure")}
                          value={consentProcedure}
                          onChange={(e) => setConsentProcedure(e.target.value)}
                        />
                      </div>
                      <Row gutter={8}>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6Reg.consent.signedBy")}
                          </Text>
                          <Input
                            value={consentSignedBy}
                            onChange={(e) => setConsentSignedBy(e.target.value)}
                            placeholder={patient.name}
                          />
                        </Col>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6Reg.consent.witness")}
                          </Text>
                          <Input
                            aria-label={t("w6Reg.consent.witness")}
                            value={consentWitness}
                            onChange={(e) => setConsentWitness(e.target.value)}
                          />
                        </Col>
                      </Row>
                      <Checkbox
                        checked={consentAgreed}
                        onChange={(e) => setConsentAgreed(e.target.checked)}
                      >
                        {t("w6Reg.consent.agreed")}
                      </Checkbox>
                      <Button
                        type="primary"
                        onClick={submitConsent}
                        loading={consentSaving}
                        disabled={consentSaving || !examId}
                        title={
                          !examId
                            ? t("w6RegFlow.consentExamRequired")
                            : consentSaving
                              ? t("examDetail.saving")
                              : undefined
                        }
                        data-testid="consent-submit-btn"
                      >
                        {t("w6Reg.consent.submit")}
                      </Button>
                      {!examId && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t("w6RegFlow.consentExamRequired")}
                        </Text>
                      )}
                      {consentList.length > 0 && (
                        <List
                          size="small"
                          header={
                            <Text style={{ fontSize: 12 }}>
                              {t("w6Reg.consent.list")} ({consentList.length})
                            </Text>
                          }
                          dataSource={consentList}
                          renderItem={(c) => (
                            <List.Item>
                              <Space size={4} wrap>
                                <Tag
                                  color={
                                    c.status === "signed" ? "green" : "red"
                                  }
                                >
                                  {c.status === "signed"
                                    ? t("w6Reg.consent.signed")
                                    : t("w6Reg.consent.refused")}
                                </Tag>
                                <Text style={{ fontSize: 12 }}>
                                  {c.procedure}
                                </Text>
                                {c.examId && <Tag color="blue">{c.examId}</Tag>}
                              </Space>
                            </List.Item>
                          )}
                        />
                      )}
                    </Space>
                  </Card>
                </Col>
              </Row>

              <Card
                title={
                  <Space>
                    <ShieldAlert size={16} />
                    {t("w6Reg.safety.title")}
                  </Space>
                }
              >
                <Row gutter={16}>
                  <Col span={8}>
                    <Descriptions column={1} size="small">
                      <Descriptions.Item label={t("w6Reg.safety.allergy")}>
                        {allergyRisk ? (
                          <Space size={4} wrap>
                            {effectiveAllergies.map((a, i) => (
                              <Tag color="red" key={`${a.code}-${i}`}>
                                {a.display}
                                {a.code ? ` (${a.code})` : ""}
                              </Tag>
                            ))}
                            {allergyIsSeed && (
                              <Tag color="gold">{t("w6RegFlow.demoData")}</Tag>
                            )}
                          </Space>
                        ) : (
                          <Tag
                            color={
                              allergyIsSeed
                                ? "gold"
                                : allergyUnknown
                                  ? "default"
                                  : "green"
                            }
                          >
                            {allergyIsSeed
                              ? t("w6RegFlow.demoData")
                              : allergyUnknown
                                ? t("w6RegFlow.unknownData")
                                : t("w6Reg.safety.noAllergy")}
                          </Tag>
                        )}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("w6Reg.safety.pregnancy")}>
                        <Tag color={pregnancyAlert ? "red" : "default"}>
                          {t(
                            pregLabel[profile?.pregnancyStatus ?? "UNKNOWN"] ??
                              "w6Reg.safety.preg.unknown",
                          )}
                        </Tag>
                      </Descriptions.Item>
                      <Descriptions.Item label={t("w6Reg.safety.isolation")}>
                        <Tag
                          color={
                            (profile?.isolationFlag ?? "NONE") === "NONE"
                              ? "default"
                              : "orange"
                          }
                        >
                          {t(
                            isolationLabel[profile?.isolationFlag ?? "NONE"] ??
                              "w6Reg.safety.isolation.none",
                          )}
                        </Tag>
                      </Descriptions.Item>
                    </Descriptions>
                  </Col>
                  <Col span={8}>
                    <Space direction="vertical" size={2}>
                      <StatCard
                        title={t("w6Reg.safety.egfr")}
                        value={egfrValue ?? "-"}
                        suffix="mL/min"
                        size="sm"
                        variant="compact"
                        bordered={false}
                        color={
                          renalHighRisk
                            ? "error"
                            : renalCaution
                              ? "warning"
                              : "success"
                        }
                      />
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {t("w6Reg.safety.creatinine")}:{" "}
                        {profile?.renalFunction?.creatinine ?? "-"} μmol/L ·{" "}
                        {t("w6Reg.safety.egfrSource")}:{" "}
                        {profile?.renalFunction?.egfrSource ?? "-"}
                      </Text>
                    </Space>
                  </Col>
                  <Col span={8}>
                    <Space size={4} wrap>
                      <Tag>
                        {t("patientForm.heightCm")}: {profile?.heightCm ?? "-"}
                      </Tag>
                      <Tag>
                        {t("patientForm.weightKg")}: {profile?.weightKg ?? "-"}
                      </Tag>
                      <Tag color="blue">BMI: {profile?.bmi ?? "-"}</Tag>
                    </Space>
                  </Col>
                </Row>
                {allergyRisk && allergyIsSeed && (
                  <Alert
                    style={{ marginTop: "var(--space-2, 8px)" }}
                    type="warning"
                    showIcon
                    message={t("w6RegFlow.demoAllergyHint")}
                  />
                )}
                {allergyRisk && !allergyIsSeed && (
                  <Alert
                    style={{ marginTop: "var(--space-2, 8px)" }}
                    type="error"
                    showIcon
                    message={t("w6Reg.safety.allergyAlert")}
                  />
                )}
                {renalHighRisk && (
                  <Alert
                    style={{ marginTop: "var(--space-2, 8px)" }}
                    type="error"
                    showIcon
                    message={t("w6Reg.safety.highRisk")}
                  />
                )}
                {!renalHighRisk && renalCaution && (
                  <Alert
                    style={{ marginTop: "var(--space-2, 8px)" }}
                    type="warning"
                    showIcon
                    message={t("w6Reg.safety.renalCaution")}
                  />
                )}
                {pregnancyAlert && (
                  <Alert
                    style={{ marginTop: "var(--space-2, 8px)" }}
                    type="warning"
                    showIcon
                    message={t("w6Reg.safety.pregnancyAlert")}
                  />
                )}
              </Card>

              <Card
                title={
                  <Space>
                    <ShieldAlert size={16} />
                    {t("w6RegFlow.clinicalTitle")}
                  </Space>
                }
                extra={
                  <Button
                    type="primary"
                    loading={clinicalSaving}
                    onClick={saveClinicalProfile}
                    data-testid="clinical-save-btn"
                  >
                    {t("w6RegFlow.clinicalSave")}
                  </Button>
                }
              >
                <Row gutter={[12, 12]}>
                  <Col xs={24} md={12}>
                    <Text style={{ fontSize: 12 }}>
                      {t("w6RegFlow.allergy")}
                    </Text>
                    <Space
                      direction="vertical"
                      size={4}
                      style={{ width: "100%" }}
                    >
                      {(profile?.structuredAllergyCodes ?? []).map((a, i) => (
                        <Tag
                          key={`${a.code}-${i}`}
                          closable
                          onClose={() => removeAllergy(i)}
                          color="red"
                        >
                          {a.display}
                          {a.code ? ` (${a.code})` : ""}
                        </Tag>
                      ))}
                      <Space.Compact style={{ width: "100%" }}>
                        <Input
                          style={{ width: 130 }}
                          placeholder={t("w6RegFlow.allergyCode")}
                          value={allergyCodeInput}
                          onChange={(e) => setAllergyCodeInput(e.target.value)}
                        />
                        <Input
                          placeholder={t("w6RegFlow.allergyDisplay")}
                          value={allergyDisplayInput}
                          onChange={(e) =>
                            setAllergyDisplayInput(e.target.value)
                          }
                        />
                        <Button
                          onClick={addAllergy}
                          disabled={!allergyDisplayInput.trim()}
                          title={
                            !allergyDisplayInput.trim()
                              ? t("w6RegFlow.allergyDisplay")
                              : undefined
                          }
                        >
                          {t("w6RegFlow.allergyAdd")}
                        </Button>
                      </Space.Compact>
                      <Select
                        aria-label={t("w6RegFlow.allergyDisplay")}
                        style={{ width: "100%" }}
                        placeholder={t("w6RegFlow.allergyDisplay")}
                        value={undefined}
                        onChange={(code) => {
                          const hit = COMMON_ALLERGIES.find(
                            (c) => c.code === code,
                          );
                          if (hit)
                            setProfile((p) =>
                              p
                                ? {
                                    ...p,
                                    structuredAllergyCodes: [
                                      ...p.structuredAllergyCodes,
                                      hit,
                                    ],
                                  }
                                : p,
                            );
                        }}
                        options={COMMON_ALLERGIES.map((c) => ({
                          value: c.code,
                          label: `${c.display} (${c.code})`,
                        }))}
                      />
                    </Space>
                  </Col>
                  <Col xs={24} md={12}>
                    <Space
                      direction="vertical"
                      size={8}
                      style={{ width: "100%" }}
                    >
                      <div>
                        <Text style={{ fontSize: 12 }}>
                          {t("w6RegFlow.implant")}
                        </Text>
                        <Input
                          aria-label={t("w6RegFlow.implant")}
                          value={profile?.implantHistory ?? ""}
                          onChange={(e) =>
                            setProfile((p) =>
                              p ? { ...p, implantHistory: e.target.value } : p,
                            )
                          }
                        />
                      </div>
                      <Row gutter={8}>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6RegFlow.pregnancy")}
                          </Text>
                          <Select
                            aria-label={t("a11yB.registration.pregnancy")}
                            style={{ width: "100%" }}
                            value={profile?.pregnancyStatus}
                            onChange={(v) =>
                              setProfile((p) =>
                                p ? { ...p, pregnancyStatus: v } : p,
                              )
                            }
                            options={PREG_OPTIONS.map((o) => ({
                              value: o.value,
                              label: t(o.labelKey),
                            }))}
                          />
                        </Col>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6RegFlow.isolation")}
                          </Text>
                          <Select
                            aria-label={t("a11yB.registration.isolation")}
                            style={{ width: "100%" }}
                            value={profile?.isolationFlag}
                            onChange={(v) =>
                              setProfile((p) =>
                                p ? { ...p, isolationFlag: v } : p,
                              )
                            }
                            options={ISOLATION_OPTIONS.map((o) => ({
                              value: o.value,
                              label: t(o.labelKey),
                            }))}
                          />
                        </Col>
                      </Row>
                      <Row gutter={8}>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6RegFlow.egfr")}
                          </Text>
                          <InputNumber
                            aria-label={t("w6RegFlow.egfr")}
                            style={{ width: "100%" }}
                            min={0}
                            max={300}
                            value={profile?.renalFunction?.egfr}
                            onChange={(v) =>
                              setProfile((p) =>
                                p
                                  ? {
                                      ...p,
                                      renalFunction: {
                                        ...p.renalFunction,
                                        egfr: v ?? undefined,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                        </Col>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6RegFlow.creatinine")}
                          </Text>
                          <InputNumber
                            aria-label={t("w6RegFlow.creatinine")}
                            style={{ width: "100%" }}
                            min={0}
                            max={3000}
                            value={profile?.renalFunction?.creatinine}
                            onChange={(v) =>
                              setProfile((p) =>
                                p
                                  ? {
                                      ...p,
                                      renalFunction: {
                                        ...p.renalFunction,
                                        creatinine: v ?? undefined,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                        </Col>
                      </Row>
                      <Row gutter={8}>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6RegFlow.height")}
                          </Text>
                          <InputNumber
                            aria-label={t("w6RegFlow.height")}
                            style={{ width: "100%" }}
                            min={30}
                            max={250}
                            value={profile?.heightCm}
                            onChange={(v) =>
                              setProfile((p) =>
                                p ? { ...p, heightCm: v ?? undefined } : p,
                              )
                            }
                          />
                        </Col>
                        <Col span={12}>
                          <Text style={{ fontSize: 12 }}>
                            {t("w6RegFlow.weight")}
                          </Text>
                          <InputNumber
                            aria-label={t("w6RegFlow.weight")}
                            style={{ width: "100%" }}
                            min={1}
                            max={400}
                            value={profile?.weightKg}
                            onChange={(v) =>
                              setProfile((p) =>
                                p ? { ...p, weightKg: v ?? undefined } : p,
                              )
                            }
                          />
                        </Col>
                      </Row>
                    </Space>
                  </Col>
                </Row>
              </Card>

              <Card
                title={
                  <Space size="small">
                    <CreditCard size={16} />
                    {t("w6Reg.charge.title")}
                  </Space>
                }
                extra={
                  charge ? (
                    <Space>
                      <Text type="secondary">
                        {charge.patientName}
                        {charge.patientId ? ` (${charge.patientId})` : ""}
                      </Text>
                      <Text type="secondary">{charge.visitNumber}</Text>
                      <Tag
                        color={
                          charge.status === "PAID"
                            ? "green"
                            : charge.status === "PARTIAL"
                              ? "gold"
                              : "red"
                        }
                      >
                        {t(chargeStatusLabel[charge.status] ?? charge.status)}
                      </Tag>
                    </Space>
                  ) : null
                }
              >
                {charge ? (
                  <>
                    <DataTable
                      rowKey="code"
                      dataSource={charge.items as ChargeItemDto[]}
                      columns={chargeColumns}
                      pagination={false}
                    />
                    <StatCardGrid
                      minWidth={150}
                      gap={16}
                      style={{ marginTop: "var(--space-3, 12px)" }}
                    >
                      <StatCard
                        title={t("w6Reg.charge.total")}
                        value={charge.totalAmount}
                        prefix="¥"
                        size="sm"
                      />
                      <StatCard
                        title={t("w6Reg.charge.insurance")}
                        value={charge.insuranceAmount}
                        prefix="¥"
                        size="sm"
                      />
                      <StatCard
                        title={t("w6Reg.charge.selfPay")}
                        value={charge.selfPayAmount}
                        prefix="¥"
                        size="sm"
                      />
                      <StatCard
                        title={t("w6Reg.charge.paid")}
                        value={charge.paidAmount}
                        prefix="¥"
                        size="sm"
                        color="success"
                      />
                      <StatCard
                        title={t("w6Reg.charge.balance")}
                        value={charge.balance}
                        prefix="¥"
                        size="sm"
                        color={charge.balance > 0 ? "error" : "success"}
                      />
                    </StatCardGrid>
                    <Space style={{ marginTop: "var(--space-3, 12px)" }} wrap>
                      <Select
                        aria-label={t("a11yB.registration.payMethod")}
                        value={payMethod}
                        onChange={setPayMethod}
                        style={{ width: 140 }}
                        options={[
                          { value: "CASH", label: t("w6Reg.charge.cash") },
                          { value: "CARD", label: t("w6Reg.charge.card") },
                          {
                            value: "INSURANCE",
                            label: t("w6Reg.charge.insurancePay"),
                          },
                          { value: "WECHAT", label: t("w6Reg.charge.wechat") },
                          {
                            value: "ALIPAY",
                            label: t("coreWorkflowC.reg.alipay"),
                          },
                        ]}
                      />
                      <Button
                        type="primary"
                        loading={paying}
                        disabled={charge.balance <= 0}
                        title={
                          charge.balance <= 0
                            ? t("w6Reg.charge.paid")
                            : undefined
                        }
                        onClick={pay}
                        data-testid="charge-pay-btn"
                      >
                        {t("w6Reg.charge.pay")} ¥{charge.balance}
                      </Button>
                      <Button
                        disabled={
                          charge.paidAmount <= 0 || !charge.paymentOrderId
                        }
                        title={
                          !charge.paymentOrderId
                            ? t("w6RegFlow.noPaymentOrder")
                            : undefined
                        }
                        onClick={() => {
                          setRefundAmount(undefined);
                          setRefundOpen(true);
                        }}
                      >
                        {t("w6RegFlow.chargeRefund")}
                      </Button>
                    </Space>
                  </>
                ) : (
                  <Empty description={t("w6Reg.charge.empty")} />
                )}
              </Card>

              <Card
                title={
                  <Space>
                    <Siren size={16} />
                    {t("w6Reg.triage.title")}
                  </Space>
                }
                extra={
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {t("w6Reg.triage.subtitle")}
                  </Text>
                }
              >
                <Row gutter={16}>
                  <Col span={12}>
                    <Text strong>{t("w6Reg.safety.vitals")}</Text>
                    <Row
                      gutter={[8, 8]}
                      style={{ marginTop: "var(--space-2, 8px)" }}
                    >
                      {vitalsFields.map((f) => (
                        <Col span={12} key={f.key}>
                          <Text style={{ fontSize: 12 }}>{f.label}</Text>
                          <InputNumber
                            aria-label={f.label}
                            style={{ width: "100%" }}
                            min={f.min}
                            max={f.max}
                            value={vitals[f.key] as number | undefined}
                            onChange={(v) =>
                              setVitals((prev) => ({
                                ...prev,
                                [f.key]: v ?? undefined,
                              }))
                            }
                          />
                        </Col>
                      ))}
                    </Row>
                    <Space style={{ marginTop: "var(--space-3, 12px)" }}>
                      {/* [v3.0.6.16-1] 护士下拉改接真实人员清单 (原写死 3 位护士,
                          分诊派发的 nurseId 在系统中并不存在) */}
                      <AppStaffField
                        staffRole="NURSE"
                        aria-label={t("w6Reg.triage.selectNurse")}
                        style={{ width: 200 }}
                        placeholder={t("w6Reg.triage.selectNurse")}
                        value={nurseId || undefined}
                        onChange={(v) => setNurseId(v ?? "")}
                        allowClear
                        data-testid="triage-nurse-select"
                      />
                      <Button
                        loading={esiBusy}
                        onClick={async () => {
                          setEsiBusy(true);
                          try {
                            const r = await suggestEsi();
                            if (r) message.info(esiLabel(r.esiLevel));
                          } finally {
                            setEsiBusy(false);
                          }
                        }}
                        data-testid="triage-esi-btn"
                      >
                        {t("w6Reg.triage.esi")}
                      </Button>
                      <Button
                        type="primary"
                        icon={<Siren size={14} />}
                        loading={triaging}
                        onClick={submitTriage}
                        data-testid="triage-submit-btn"
                      >
                        {t("w6Reg.triage.submit")}
                      </Button>
                    </Space>
                  </Col>
                  <Col span={12}>
                    {triageResult ? (
                      <Space
                        direction="vertical"
                        size={8}
                        style={{ width: "100%" }}
                      >
                        <Space>
                          <Text strong>{t("w6Reg.triage.esi")}:</Text>
                          <Tag color={esiColor(triageResult.esiLevel)}>
                            {esiLabel(triageResult.esiLevel)}
                          </Tag>
                          {triageResult.reTriageRecommended && (
                            <Tag color="red">
                              {t("w6Reg.triage.reTriageRequired")}
                            </Tag>
                          )}
                        </Space>
                        <Space>
                          <Text>
                            {t("w6Reg.triage.score")}:{" "}
                            <Tag>{triageResult.score}</Tag>
                          </Text>
                          <Text>
                            {t("w6Reg.triage.queuePriority")}:{" "}
                            <Tag color="volcano">
                              {triageResult.queuePriority ?? "-"}
                            </Tag>
                          </Text>
                        </Space>
                        {triageResult.vitalsBreaches &&
                          triageResult.vitalsBreaches.length > 0 && (
                            <Alert
                              type="warning"
                              showIcon
                              message={t("w6Reg.triage.breach")}
                              description={triageResult.vitalsBreaches.join(
                                "；",
                              )}
                            />
                          )}
                        {triageResult.reTriageAt && (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {t("w6Reg.triage.reTriageAt")}:{" "}
                            {new Date(triageResult.reTriageAt).toLocaleString()}
                          </Text>
                        )}
                        {nurseId && (
                          <Text type="secondary">
                            {t("w6Reg.triage.nurse")}:{" "}
                            {nurseOptions.find((n) => n.value === nurseId)
                              ?.label ?? nurseId}
                          </Text>
                        )}
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t("w6Reg.triage.autoSuggested")}
                        </Text>
                      </Space>
                    ) : (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={t("w6Reg.triage.autoSuggested")}
                      />
                    )}
                  </Col>
                </Row>
              </Card>

              <div style={{ textAlign: "right" }}>
                <Button
                  icon={<RefreshCw size={14} />}
                  loading={candidatesLoading}
                  onClick={() => patient && selectPatient(patient)}
                >
                  {t("w6Reg.refresh")}
                </Button>
              </div>
            </Space>
          )}
        </Col>
      </Row>

      <Modal
        title={t("w6RegFlow.chargeEditQty")}
        open={!!qtyEditing}
        onCancel={() => setQtyEditing(null)}
        onOk={async () => {
          if (!qtyEditing) return;
          await updateChargeItem(qtyEditing.code, {
            quantity: qtyEditing.quantity,
          });
          setQtyEditing(null);
        }}
        confirmLoading={chargeBusy}
      >
        <Text>{t("w6RegFlow.chargeQty")}</Text>
        <InputNumber
          aria-label={t("w6RegFlow.chargeQty")}
          style={{ width: "100%" }}
          min={1}
          max={99}
          value={qtyEditing?.quantity}
          onChange={(v) =>
            setQtyEditing((q) => (q ? { ...q, quantity: Number(v ?? 1) } : q))
          }
        />
      </Modal>

      <Modal
        title={t("w6RegFlow.chargeRefund")}
        open={refundOpen}
        onCancel={() => setRefundOpen(false)}
        onOk={refund}
        confirmLoading={refunding}
      >
        <Space direction="vertical" size={8} style={{ width: "100%" }}>
          <Text>{t("w6RegFlow.chargeRefundAmount")}</Text>
          <InputNumber
            style={{ width: "100%" }}
            min={0.01}
            max={Math.max(
              0,
              (charge?.paidAmount ?? 0) - (charge?.refundedAmount ?? 0),
            )}
            value={refundAmount}
            placeholder={`${Math.max(0, (charge?.paidAmount ?? 0) - (charge?.refundedAmount ?? 0))}`}
            onChange={(v) => setRefundAmount(v ?? undefined)}
          />
          <Text>{t("w6RegFlow.chargeRefundReason")}</Text>
          <Input
            aria-label={t("w6RegFlow.chargeRefundReason")}
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
          />
        </Space>
      </Modal>
    </PageContainer>
  );
};

export default RegistrationWorkstationPage;
