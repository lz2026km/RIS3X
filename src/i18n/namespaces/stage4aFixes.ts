const zh: Record<string, string> = {
  "advR.loadFailed": "不良反应列表加载失败",
  "advR.editUnsupported": "后端不支持修改不良反应记录, 请新增记录",

  "deviceFault.submitFailed": "故障报修提交失败",
  "deviceFault.submitSuccess": "故障报修已提交",
  "deviceFault.statusUpdateUnsupported":
    "后端未提供故障状态/工程师更新接口, 该操作已禁用",

  "qcPage.apiUnavailable": "接口不可用",
  "qcPage.derivedStats": "派生统计 (基于接口返回的最近评分)",
  "qcPage.apiDataSource": "接口数据",

  "cqc.derivedStats": "派生统计",

  "opsCenter.materialAdd": "新增耗材",
  "opsCenter.materialName": "耗材名称",
  "opsCenter.materialCategory": "分类",
  "opsCenter.materialQuantity": "库存数量",
  "opsCenter.materialUnit": "单位",
  "opsCenter.materialMinStock": "最低库存",
  "opsCenter.materialNameRequired": "请输入耗材名称",
  "opsCenter.materialCategoryRequired": "请输入分类",
  "opsCenter.materialUnitRequired": "请输入单位",
  "opsCenter.materialAddSuccess": "耗材已新增",
  "opsCenter.materialAddFailed": "新增耗材失败",
};

const en: Record<string, string> = {
  "advR.loadFailed": "Failed to load adverse reactions",
  "advR.editUnsupported":
    "The backend does not support editing adverse reactions; please add a new record",

  "deviceFault.submitFailed": "Failed to submit device fault",
  "deviceFault.submitSuccess": "Device fault reported",
  "deviceFault.statusUpdateUnsupported":
    "The backend has no fault status/assignee update endpoint; this action is disabled",

  "qcPage.apiUnavailable": "API unavailable",
  "qcPage.derivedStats":
    "Derived stats (from recent scores returned by the API)",
  "qcPage.apiDataSource": "API data",

  "cqc.derivedStats": "Derived stats",

  "opsCenter.materialAdd": "Add material",
  "opsCenter.materialName": "Material name",
  "opsCenter.materialCategory": "Category",
  "opsCenter.materialQuantity": "Quantity",
  "opsCenter.materialUnit": "Unit",
  "opsCenter.materialMinStock": "Minimum stock",
  "opsCenter.materialNameRequired": "Please enter a material name",
  "opsCenter.materialCategoryRequired": "Please enter a category",
  "opsCenter.materialUnitRequired": "Please enter a unit",
  "opsCenter.materialAddSuccess": "Material added",
  "opsCenter.materialAddFailed": "Failed to add material",
};

export default { zh, en };
