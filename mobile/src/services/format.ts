function toDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDate(value?: string | Date | null): string {
  const date = toDate(value);
  if (!date) return typeof value === "string" ? value.slice(0, 10) : "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatTime(value?: string | Date | null): string {
  const date = toDate(value);
  if (!date) return "";
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDateTime(value?: string | Date | null): string {
  const date = toDate(value);
  if (!date) return typeof value === "string" ? value : "";
  return `${formatDate(date)} ${formatTime(date)}`;
}

export function genderLabel(value?: string | null): string {
  const raw = String(value ?? "").trim();
  const upper = raw.toUpperCase();
  if (upper === "MALE" || upper === "M" || raw === "男") return "男";
  if (upper === "FEMALE" || upper === "F" || raw === "女") return "女";
  return raw || "未知";
}

export function resolveAge(input: {
  age?: number | null;
  patientAge?: string | number | null;
  birthDate?: string | null;
}): number {
  if (typeof input.age === "number" && Number.isFinite(input.age)) {
    return input.age;
  }
  const parsed = Number(input.patientAge);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const birth = toDate(input.birthDate);
  if (birth) {
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const monthDiff = now.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
      age -= 1;
    }
    return Math.max(0, age);
  }
  return 0;
}
