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

import { DOCTOR_BY_ID } from "./doctorMasterMock"; // 工具: 通过医生 ID 列出患者 (用医生 ID 前缀找患者)
export function getDoctorName(id: string): string {
  return DOCTOR_BY_ID[id]?.name || id;
}
