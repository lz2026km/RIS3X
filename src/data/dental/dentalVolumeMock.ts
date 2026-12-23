// [v3.0.6.8-93] Phase 3: CBCT 体绘制 mock 数据
// 对标: Planmeca Romexis + Sirona Galileos

export const MOCK_VOLUME_STUDIES = [
  {
    id: "VOL-001",
    patientId: "P100001",
    patientName: "张伟",
    modality: "CBCT",
    acquisitionDate: "2026-06-28",
    device: "Sirona Orthophos SL 3D",
    fov: "8x8cm",
    voxelSize: 0.125,
    slices: 512,
    resolution: "512x512",
    status: "processed",
  },
  {
    id: "VOL-002",
    patientId: "P100002",
    patientName: "李娜",
    modality: "CBCT",
    acquisitionDate: "2026-06-25",
    device: "Planmeca ProMax 3D Mid",
    fov: "10x10cm",
    voxelSize: 0.15,
    slices: 480,
    resolution: "512x512",
    status: "processed",
  },
  {
    id: "VOL-003",
    patientId: "P100003",
    patientName: "王芳",
    modality: "CBCT",
    acquisitionDate: "2026-06-20",
    device: "Carestream CS 9600",
    fov: "16x10cm",
    voxelSize: 0.2,
    slices: 400,
    resolution: "512x512",
    status: "processing",
  },
];

export const MOCK_VOLUME_RENDER_PRESETS = [
  {
    id: "bone",
    name: "骨组织",
    opacity: [0, 0, 0.8, 1],
    color: [
      [-1000, 0, 0, 0],
      [200, 0.9, 0.8, 0.6],
      [800, 0.95, 0.85, 0.7],
      [2000, 1, 1, 1],
    ],
    ww: 1500,
    wc: 500,
  },
  {
    id: "soft",
    name: "软组织",
    opacity: [0, 0.2, 0, 0],
    color: [
      [-1000, 0, 0, 0],
      [-500, 0.5, 0.3, 0.2],
      [100, 0.8, 0.6, 0.5],
      [300, 0.9, 0.7, 0.6],
    ],
    ww: 400,
    wc: 40,
  },
  {
    id: "airway",
    name: "气道",
    opacity: [0.8, 0, 0, 0],
    color: [
      [-1000, 0.2, 0.5, 1],
      [-800, 0.3, 0.6, 1],
      [-500, 0, 0, 0],
      [2000, 0, 0, 0],
    ],
    ww: 800,
    wc: -600,
  },
  {
    id: "nerve",
    name: "神经管增强",
    opacity: [0, 0, 0.3, 0.9],
    color: [
      [-1000, 0, 0, 0],
      [150, 0.4, 0.2, 0.1],
      [400, 1, 0.2, 0.1],
      [2000, 1, 1, 0.9],
    ],
    ww: 600,
    wc: 250,
  },
];
