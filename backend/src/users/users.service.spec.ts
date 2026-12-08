/**
 * G005 RIS P1-4 - UsersService 职称/资历 spec
 * 覆盖: 列表/更新白名单/租户隔离/空值归一
 */
import { NotFoundException } from "@nestjs/common";
import { UsersService } from "./users.service";

jest.mock("../common/tenant/tenant-utils", () => ({
  currentTenantId: () => "tenant-a",
}));

jest.mock("bcrypt", () => ({
  hash: jest.fn().mockResolvedValue("hashed-password"),
}));

function makePrisma() {
  return {
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
}

describe("UsersService - title/seniority (P1-4)", () => {
  it("list selects title/seniority and scopes by tenant", async () => {
    const prisma = makePrisma();
    const svc = new UsersService(prisma as never);
    await svc.list(0, 20);
    const args = prisma.user.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ tenantId: "tenant-a" });
    expect(args.select.title).toBe(true);
    expect(args.select.seniority).toBe(true);
  });

  it("create persists title/seniority with tenant", async () => {
    const prisma = makePrisma();
    prisma.user.create.mockResolvedValue({ id: "u1" });
    const svc = new UsersService(prisma as never);
    await svc.create({
      username: "doc1",
      password: "secret1",
      fullName: "张医生",
      role: "DOCTOR",
      title: "主任医师",
      seniority: "chief",
    });
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: "主任医师",
        seniority: "chief",
        tenantId: "tenant-a",
      }),
      select: expect.objectContaining({ title: true, seniority: true }),
    });
  });

  it("update writes only whitelisted fields and is tenant-scoped", async () => {
    const prisma = makePrisma();
    prisma.user.findFirst.mockResolvedValue({ id: "u1", tenantId: "tenant-a" });
    prisma.user.update.mockResolvedValue({ id: "u1" });
    const svc = new UsersService(prisma as never);
    await svc.update("u1", { title: "主任医师", seniority: "chief" });
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: "u1", tenantId: "tenant-a" },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "u1", tenantId: "tenant-a" },
      data: { title: "主任医师", seniority: "chief" },
      select: expect.objectContaining({ title: true, seniority: true }),
    });
  });

  it("normalizes empty title to null and drops unknown keys", async () => {
    const prisma = makePrisma();
    prisma.user.findFirst.mockResolvedValue({ id: "u1", tenantId: "tenant-a" });
    prisma.user.update.mockResolvedValue({ id: "u1" });
    const svc = new UsersService(prisma as never);
    await svc.update("u1", {
      title: "",
      department: "放射科",
      tenantId: "tenant-b",
    } as never);
    expect(prisma.user.update.mock.calls[0][0].data).toEqual({
      title: null,
      department: "放射科",
    });
  });

  it("rejects update when the user is outside the current tenant", async () => {
    const prisma = makePrisma();
    prisma.user.findFirst.mockResolvedValue(null);
    const svc = new UsersService(prisma as never);
    await expect(svc.update("u2", { title: "技师" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
