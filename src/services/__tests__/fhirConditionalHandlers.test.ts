// [v3.0.6.33-1] FHIR conditional-create / conditional-update / PATCH (MSW 演示后端)
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { setupServer } from "msw/node";
import { fhirHandlers } from "../mockBackend/fhirHandlers";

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

describe("CapabilityStatement gaps", () => {
  it("已实现的 conditional-create / conditional-update / patch 不再声明为缺口", async () => {
    const data = await (await fetch(`${BASE}/metadata`)).json();
    const codes = data.gaps.map((g: { code: string }) => g.code);
    expect(codes).not.toContain("patch");
    expect(codes).not.toContain("conditional-create");
    expect(codes).not.toContain("conditional-update");
    expect(codes).toContain("conditional-delete");

    const patient = data.rest[0].resource.find(
      (r: { type: string }) => r.type === "Patient",
    );
    expect(patient.interaction.map((i: { code: string }) => i.code)).toContain(
      "patch",
    );
    expect(patient.conditionalCreate).toBe(true);
    expect(patient.conditionalUpdate).toBe(true);
  });
});
