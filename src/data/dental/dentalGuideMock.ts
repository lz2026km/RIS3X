// [v3.0.6.8-89] 导板 + 种植上部 mock 数据

export const MOCK_SURGICAL_GUIDES = [
  {
    id: "GUIDE-001",
    plan3dId: "IMP3D-002",
    toothNo: 46,
    type: "fully-guided",
    material: "resin-print",
    sleeveBrand: "straumann",
    sleeveType: "RC-4.3",
    guideFile: "/dental/guides/GUIDE-001.stl",
    fixationPin: true,
    windowForBone: false,
    status: "designed",
    createdBy: "Dr. Chen",
    createdAt: "2026-06-27T15:00:00Z",
    patientName: "Li Na",
  },
  {
    id: "GUIDE-002",
    plan3dId: "IMP3D-001",
    toothNo: 36,
    type: "partially-guided",
    material: "resin-print",
    sleeveBrand: "straumann",
    sleeveType: "BLT-RC-4.1",
    guideFile: null,
    fixationPin: true,
    windowForBone: false,
    status: "designing",
    createdBy: "Dr. Wang",
    createdAt: "2026-06-28T10:30:00Z",
    patientName: "Zhang Wei",
  },
];

export const MOCK_GUIDE_MATERIALS = [
  {
    id: "resin-print",
    name: "树脂 3D 打印",
    type: "additive",
    price: 800,
    accuracy: "0.1mm",
    color: "transparent-orange",
  },
  {
    id: "resin-mold",
    name: "树脂压膜",
    type: "vacuum-form",
    price: 300,
    accuracy: "0.3mm",
    color: "transparent",
  },
  {
    id: "metal-laser",
    name: "金属激光烧结 (钛)",
    type: "additive",
    price: 2500,
    accuracy: "0.05mm",
    color: "silver",
  },
];
