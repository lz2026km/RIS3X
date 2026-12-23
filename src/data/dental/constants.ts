// [v3.0.6.8-81] 口腔模块共享常量
export const MODALITY_LABELS: Record<string, string> = {
  CBCT: "CBCT (锥形束 CT)",
  Panoramic: "全景片",
  Periapical: "根尖片",
  Bitewing: "咬合翼片",
  Scan: "口扫 (3D)",
  Photo: "口内照片",
};

export const MODALITY_COLORS: Record<string, string> = {
  CBCT: "purple",
  Panoramic: "blue",
  Periapical: "cyan",
  Bitewing: "geekblue",
  Scan: "magenta",
  Photo: "green",
};

// [v3.0.6.38-1] 原先从数组推导联合类型 (值本身无运行期用途); 直接声明联合类型。
export type TreatmentType =
  | "Restorative"
  | "Endodontic"
  | "Periodontal"
  | "Implant"
  | "Orthodontic"
  | "Extraction"
  | "Surgery"
  | "Pediatric";
