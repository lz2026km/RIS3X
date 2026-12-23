export interface DicomStudy {
  studyInstanceUID: string;
  studyID: string;
  studyDate: string;
  studyDescription: string;
  patientID: string;
  patientName: string;
  patientSex: "M" | "F" | "O";
  patientBirthDate: string;
  accessionNumber: string;
  modalitiesInStudy: string[];
  numberOfStudyRelatedSeries: number;
  numberOfStudyRelatedInstances: number;
}

export interface DicomSeries {
  seriesInstanceUID: string;
  seriesNumber: number;
  modality: string;
  seriesDescription: string;
  bodyPartExamined: string;
  sliceThickness: number;
  numberOfSeriesRelatedInstances: number;
  studyInstanceUID: string;
}

export interface DicomInstance {
  sopInstanceUID: string;
  sopClassUID: string;
  instanceNumber: number;
  seriesInstanceUID: string;
  studyInstanceUID: string;
} // 窗宽窗位预设
export const WINDOW_PRESETS_DETAILED: Record<
  string,
  { ww: number; wc: number; modality: string[]; description: string }
> = {
  CT_SOFT_TISSUE: {
    ww: 400,
    wc: 40,
    modality: ["CT"],
    description: "CT 软组织窗",
  },
  CT_LUNG: { ww: 1500, wc: -600, modality: ["CT"], description: "CT 肺窗" },
  CT_BONE: { ww: 2000, wc: 400, modality: ["CT"], description: "CT 骨窗" },
  CT_BRAIN: { ww: 80, wc: 40, modality: ["CT"], description: "CT 脑窗" },
  CT_LIVER: { ww: 150, wc: 50, modality: ["CT"], description: "CT 肝窗" },
  CT_PELVIS: { ww: 400, wc: 40, modality: ["CT"], description: "CT 骨盆窗" },
  CT_ANGIO: { ww: 600, wc: 200, modality: ["CT"], description: "CT 血管窗" },
  CT_CARDIAC: { ww: 350, wc: 50, modality: ["CT"], description: "CT 心脏窗" },
  CT_LIVER_CONTRAST: {
    ww: 200,
    wc: 60,
    modality: ["CT"],
    description: "CT 肝脏增强窗",
  },
  CT_ORBIT: { ww: 300, wc: 50, modality: ["CT"], description: "CT 眼眶窗" },
  MR_T1: { ww: 800, wc: 400, modality: ["MR"], description: "MR T1 窗" },
  MR_T2: { ww: 1500, wc: 750, modality: ["MR"], description: "MR T2 窗" },
  MR_FLAIR: { ww: 1500, wc: 750, modality: ["MR"], description: "MR FLAIR 窗" },
  MR_DWI: { ww: 1500, wc: 750, modality: ["MR"], description: "MR DWI 窗" },
  DR_CHEST: { ww: 2500, wc: 1250, modality: ["DR"], description: "DR 胸片窗" },
  DR_BONE: { ww: 2000, wc: 500, modality: ["DR"], description: "DR 骨窗" },
  DR_ABDOMEN: { ww: 1800, wc: 900, modality: ["DR"], description: "DR 腹部窗" },
  MG_DEFAULT: {
    ww: 2500,
    wc: 1250,
    modality: ["MG"],
    description: "MG 乳腺窗",
  },
  US_DEFAULT: { ww: 255, wc: 128, modality: ["US"], description: "US 腹部窗" },
  PT_DEFAULT: {
    ww: 5000,
    wc: 2500,
    modality: ["PT"],
    description: "PET 默认窗",
  },
  CBCT_BONE: {
    ww: 2500,
    wc: 1200,
    modality: ["CBCT"],
    description: "CBCT 骨窗",
  },
  CBCT_SOFT: {
    ww: 800,
    wc: 400,
    modality: ["CBCT"],
    description: "CBCT 软组织窗",
  },
};

export const WINDOW_PRESETS_LIST = Object.entries(WINDOW_PRESETS_DETAILED).map(
  ([key, val]) => ({
    key,
    ...val,
  }),
);
