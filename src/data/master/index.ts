// [v3.0.6.8-27] 主数据池统一导出 + 工具函数
export {
  DOCTOR_MASTER,
  DOCTOR_BY_ID,
  DOCTORS_BY_TITLE,
  pickDoctors,
  DOCTOR_STATS,
} from "./doctorMasterMock";
export type {
  DoctorTitle,
  Subspecialty,
  DoctorMaster,
} from "./doctorMasterMock";
export {
  PATIENT_MASTER,
  PATIENT_BY_ID,
  PATIENTS_BY_STATUS,
  PATIENTS_BY_MODALITY,
  PATIENTS_BY_PRIORITY,
  pickPatients,
  pickByModality,
  PATIENT_STATS,
} from "./patientMasterMock";
export type {
  Gender,
  PatientType,
  BloodType,
  PatientMaster,
} from "./patientMasterMock";
export {
  DEVICE_MASTER,
  DEVICE_BY_ID,
  DEVICES_BY_MODALITY,
  DEVICES_BY_STATUS,
  DEVICE_STATS,
} from "./deviceMasterMock";
export type {
  DeviceModality,
  DeviceBrand,
  DeviceStatus,
  DeviceGrade,
  DeviceMaster,
} from "./deviceMasterMock";
export {
  EXAM_ITEM_MASTER,
  EXAM_BY_CODE,
  EXAMS_BY_MODALITY,
  EXAMS_BY_CATEGORY,
  EXAM_ITEM_STATS,
} from "./examItemMasterMock";
export type {
  ExamCategory,
  ExamBodyPart,
  ExamItemMaster,
} from "./examItemMasterMock";

import { DOCTOR_MASTER, DOCTOR_BY_ID, DOCTOR_STATS } from "./doctorMasterMock";
import {
  PATIENT_MASTER,
  PATIENT_BY_ID,
  PATIENT_STATS,
} from "./patientMasterMock";
import { DEVICE_MASTER, DEVICE_BY_ID, DEVICE_STATS } from "./deviceMasterMock";
import {
  EXAM_ITEM_MASTER,
  EXAM_BY_CODE,
  EXAM_ITEM_STATS,
} from "./examItemMasterMock";

// 全局统计
export const MASTER_STATS = {
  doctors: DOCTOR_STATS,
  patients: PATIENT_STATS,
  devices: DEVICE_STATS,
  examItems: EXAM_ITEM_STATS,
  totalEntities:
    DOCTOR_MASTER.length +
    PATIENT_MASTER.length +
    DEVICE_MASTER.length +
    EXAM_ITEM_MASTER.length,
};

// 工具: 获取任意 ID 对应实体
export function getEntity(
  id: string,
):
  | { type: "doctor"; data: (typeof DOCTOR_MASTER)[number] }
  | { type: "patient"; data: (typeof PATIENT_MASTER)[number] }
  | { type: "device"; data: (typeof DEVICE_MASTER)[number] }
  | { type: "examItem"; data: (typeof EXAM_ITEM_MASTER)[number] }
  | null {
  if (id.startsWith("D")) {
    const data = DOCTOR_BY_ID[id];
    return data ? { type: "doctor", data } : null;
  }
  if (id.startsWith("P")) {
    const data = PATIENT_BY_ID[id];
    return data ? { type: "patient", data } : null;
  }
  if (id.startsWith("DEV-")) {
    const data = DEVICE_BY_ID[id];
    return data ? { type: "device", data } : null;
  }
  if (id.includes("-")) {
    const data = EXAM_BY_CODE[id];
    return data ? { type: "examItem", data } : null;
  }
  return null;
}

// 工具: 通过医生 ID 列出患者 (用医生 ID 前缀找患者)
export function getDoctorName(id: string): string {
  return DOCTOR_BY_ID[id]?.name || id;
}

export function getPatientName(id: string): string {
  return PATIENT_BY_ID[id]?.name || id;
}

export function getDeviceName(id: string): string {
  return DEVICE_BY_ID[id]?.model || id;
}

export function getExamItemName(code: string): string {
  return EXAM_BY_CODE[code]?.name || code;
}
