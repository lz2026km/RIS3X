// [v3.0.6.33-1] FHIR conditional-create / conditional-update / PATCH (MSW 演示后端)
// [v3.0.6.35-1] + conditional-delete / Practitioner read+search
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { setupServer } from "msw/node";
import { fhirHandlers } from "../mockBackend/fhirHandlers";
import { DOCTOR_MASTER } from "../../data/master";

const server = setupServer(...fhirHandlers);
const BASE = "http://localhost:5173/api/v1/fhir/r4";

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const firstPatient = async (): Promise<{
  id: string;
  identifier?: { value?: string }[];
}> => {
  const res = await fetch(`${BASE}/Patient?_count=1`);
  const data = await res.json();
  return data.data.entry[0].resource;
};

describe("FHIR conditional create (If-None-Exist)", () => {
  it("命中已有患者时返回 200 + 原资源, 不新建", async () => {
    const existing = await firstPatient();
    const identifier = existing.identifier?.[0]?.value ?? existing.id;
    const before = await (await fetch(`${BASE}/Patient`)).json();

    const res = await fetch(`${BASE}/Patient`, {
      method: "POST",
      headers: {
        "Content-Type": "application/fhir+json",
        "If-None-Exist": `identifier=${encodeURIComponent(identifier!)}`,
      },
      body: JSON.stringify({
        resourceType: "Patient",
        name: [{ family: "不应创建", given: ["x"] }],
      }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data.id).toBe(existing.id);

    const after = await (await fetch(`${BASE}/Patient`)).json();
    expect(after.data.total).toBe(before.data.total);
  });

  it("未命中时创建并返回 201", async () => {
    const res = await fetch(`${BASE}/Patient`, {
      method: "POST",
      headers: {
        "Content-Type": "application/fhir+json",
        "If-None-Exist": "identifier=COND-CREATE-NEW-001",
      },
      body: JSON.stringify({
        resourceType: "Patient",
        identifier: [
          { system: "http://ris.local/mrn", value: "COND-CREATE-NEW-001" },
        ],
        name: [{ family: "条件创建", given: ["新"] }],
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.data.id).toBeTruthy();
  });

  it("命中多条时返回 412 OperationOutcome", async () => {
    for (let i = 0; i < 2; i++) {
      await fetch(`${BASE}/Patient`, {
        method: "POST",
        headers: { "Content-Type": "application/fhir+json" },
        body: JSON.stringify({
          resourceType: "Patient",
          identifier: [{ value: "COND-DUP-001" }],
          name: [{ family: `重复${i}`, given: [] }],
        }),
      });
    }
    const res = await fetch(`${BASE}/Patient`, {
      method: "POST",
      headers: {
        "Content-Type": "application/fhir+json",
        "If-None-Exist": "identifier=COND-DUP-001",
      },
      body: JSON.stringify({
        resourceType: "Patient",
        name: [{ family: "不应创建", given: [] }],
      }),
    });
    expect(res.status).toBe(412);
    const data = await res.json();
    expect(data.resourceType).toBe("OperationOutcome");
    expect(data.issue[0].code).toBe("multiple-matches");
  });

  it("未知条件参数返回 400", async () => {
    const res = await fetch(`${BASE}/Patient`, {
      method: "POST",
      headers: {
        "Content-Type": "application/fhir+json",
        "If-None-Exist": "evil=1",
      },
      body: JSON.stringify({
        resourceType: "Patient",
        name: [{ family: "x", given: [] }],
      }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).resourceType).toBe("OperationOutcome");
  });
});

describe("FHIR PATCH Patient (JSON Patch)", () => {
  it("replace 生效并可通过 GET 回读", async () => {
    const patient = await firstPatient();
    const res = await fetch(`${BASE}/Patient/${patient.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify([
        { op: "replace", path: "/gender", value: "female" },
        { op: "add", path: "/active", value: true },
      ]),
    });
    expect(res.status).toBe(200);
    const patched = await res.json();
    expect(patched.data.gender).toBe("female");
    expect(patched.data.active).toBe(true);

    const read = await (await fetch(`${BASE}/Patient/${patient.id}`)).json();
    expect(read.data.gender).toBe("female");
    expect(read.data.active).toBe(true);
  });

  it("非法 path 返回 400 OperationOutcome 且不落库", async () => {
    const patient = await firstPatient();
    const res = await fetch(`${BASE}/Patient/${patient.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify([
        { op: "replace", path: "/no/such/field", value: 1 },
      ]),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.resourceType).toBe("OperationOutcome");
  });

  it("患者不存在返回 404", async () => {
    const res = await fetch(`${BASE}/Patient/not-exist`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify([{ op: "add", path: "/active", value: true }]),
    });
    expect(res.status).toBe(404);
    expect((await res.json()).resourceType).toBe("OperationOutcome");
  });
});

describe("FHIR conditional update (PUT ?search)", () => {
  it("命中 1 条时更新并返回 200", async () => {
    const existing = await firstPatient();
    const identifier = existing.identifier?.[0]?.value ?? existing.id;
    const res = await fetch(
      `${BASE}/Patient?identifier=${encodeURIComponent(identifier!)}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/fhir+json" },
        body: JSON.stringify({
          name: [{ family: "条件更新", given: ["后"] }],
        }),
      },
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data.id).toBe(existing.id);
  });

  it("未命中且缺 name 时 400", async () => {
    const res = await fetch(`${BASE}/Patient?identifier=NO-MATCH-404`, {
      method: "PUT",
      headers: { "Content-Type": "application/fhir+json" },
      body: JSON.stringify({ gender: "female" }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).resourceType).toBe("OperationOutcome");
  });

  it("未命中且带 name 时创建并返回 201", async () => {
    const res = await fetch(`${BASE}/Patient?identifier=NO-MATCH-CREATE`, {
      method: "PUT",
      headers: { "Content-Type": "application/fhir+json" },
      body: JSON.stringify({
        name: [{ family: "条件更新创建", given: [] }],
      }),
    });
    expect(res.status).toBe(201);
  });
});

describe("FHIR conditional delete (DELETE ?search)", () => {
  const createPatient = async (identifier: string, family: string) => {
    const res = await fetch(`${BASE}/Patient`, {
      method: "POST",
      headers: { "Content-Type": "application/fhir+json" },
      body: JSON.stringify({
        resourceType: "Patient",
        identifier: [{ system: "http://ris.local/mrn", value: identifier }],
        name: [{ family, given: [] }],
      }),
    });
    expect(res.status).toBe(201);
    return (await res.json()).data as { id: string };
  };

  it("命中 1 条时删除并返回 200", async () => {
    await createPatient("COND-DEL-ONE-001", "待删除");
    const res = await fetch(`${BASE}/Patient?identifier=COND-DEL-ONE-001`, {
      method: "DELETE",
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data.resourceType).toBe("OperationOutcome");
    expect(data.data.issue[0].code).toBe("deleted");

    const after = await (
      await fetch(`${BASE}/Patient?identifier=COND-DEL-ONE-001`)
    ).json();
    expect(after.data.total).toBe(0);
  });

  it("未命中时返回 404 OperationOutcome", async () => {
    const res = await fetch(`${BASE}/Patient?identifier=COND-DEL-MISSING`, {
      method: "DELETE",
    });
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.resourceType).toBe("OperationOutcome");
    expect(data.issue[0].code).toBe("not-found");
  });

  it("命中多条时返回 412 且不删除", async () => {
    await createPatient("COND-DEL-DUP", "重复甲");
    await createPatient("COND-DEL-DUP", "重复乙");
    const res = await fetch(`${BASE}/Patient?identifier=COND-DEL-DUP`, {
      method: "DELETE",
    });
    expect(res.status).toBe(412);
    const data = await res.json();
    expect(data.resourceType).toBe("OperationOutcome");
    expect(data.issue[0].code).toBe("multiple-matches");

    const after = await (
      await fetch(`${BASE}/Patient?identifier=COND-DEL-DUP`)
    ).json();
    expect(after.data.total).toBe(2);
  });

  it("非法参数返回 400 OperationOutcome", async () => {
    const res = await fetch(`${BASE}/Patient?evil=1`, { method: "DELETE" });
    expect(res.status).toBe(400);
    expect((await res.json()).resourceType).toBe("OperationOutcome");
  });
});

describe("FHIR Practitioner read/search", () => {
  const doctor = DOCTOR_MASTER[0]!;

  it("按 name 搜索返回 Practitioner Bundle", async () => {
    const res = await fetch(
      `${BASE}/Practitioner?name=${encodeURIComponent(doctor.name)}`,
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data.resourceType).toBe("Bundle");
    expect(data.data.total).toBeGreaterThan(0);
    expect(data.data.entry[0].resource.resourceType).toBe("Practitioner");
  });

  it("按 identifier (system|value) 搜索", async () => {
    const identifier = `http://ris.local/practitioner-id|${doctor.id}`;
    const data = await (
      await fetch(
        `${BASE}/Practitioner?identifier=${encodeURIComponent(identifier)}`,
      )
    ).json();
    expect(data.data.total).toBe(1);
    expect(data.data.entry[0].resource.id).toBe(doctor.id);
  });

  it("read 单个 Practitioner; 不存在返回 404", async () => {
    const res = await fetch(`${BASE}/Practitioner/${doctor.id}`);
    expect(res.status).toBe(200);
    expect((await res.json()).data.id).toBe(doctor.id);

    const missing = await fetch(`${BASE}/Practitioner/not-exist`);
    expect(missing.status).toBe(404);
  });

  it("_count 限制返回条数", async () => {
    const data = await (await fetch(`${BASE}/Practitioner?_count=3`)).json();
    expect(data.data.entry).toHaveLength(3);
  });
});

describe("CapabilityStatement gaps", () => {
  it("已实现的能力不再声明为缺口", async () => {
    const data = await (await fetch(`${BASE}/metadata`)).json();
    const codes = data.gaps.map((g: { code: string }) => g.code);
    expect(codes).not.toContain("patch");
    expect(codes).not.toContain("conditional-create");
    expect(codes).not.toContain("conditional-update");
    expect(codes).not.toContain("conditional-delete");
    expect(codes).not.toContain("Practitioner 资源");

    const patient = data.rest[0].resource.find(
      (r: { type: string }) => r.type === "Patient",
    );
    expect(patient.interaction.map((i: { code: string }) => i.code)).toContain(
      "patch",
    );
    expect(patient.conditionalCreate).toBe(true);
    expect(patient.conditionalUpdate).toBe(true);
    expect(patient.conditionalDelete).toBe("single");

    const practitioner = data.rest[0].resource.find(
      (r: { type: string }) => r.type === "Practitioner",
    );
    expect(
      practitioner.interaction.map((i: { code: string }) => i.code),
    ).toEqual(expect.arrayContaining(["read", "search-type"]));
    expect(data.supportedResourceTypes).toContain("Practitioner");
  });
});
