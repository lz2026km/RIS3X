import { createHash, randomUUID } from "crypto";

const UID_ROOT = "2.25";
const MAX_UID_LENGTH = 64;

function toUid(decimal: string): string {
  const uid = `${UID_ROOT}.${decimal}`;
  return uid.length <= MAX_UID_LENGTH ? uid : uid.slice(0, MAX_UID_LENGTH);
}

export function generateDicomUid(): string {
  const hex = randomUUID().replace(/-/g, "");
  return toUid(BigInt(`0x${hex}`).toString());
}

export function deterministicDicomUid(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex").slice(0, 32);
  return toUid(BigInt(`0x${hex}`).toString());
}

export function isValidDicomUid(uid: string): boolean {
  if (!uid || uid.length > MAX_UID_LENGTH) return false;
  if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*))+$/.test(uid)) return false;
  return true;
}
