export const DEFAULT_MONTHLY_INSIGHT_TZ = "America/Sao_Paulo";

export type CivilParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
};

export function readMonthlyInsightTimeZone(): string {
  return process.env.MONTHLY_INSIGHTS_CRON_TZ?.trim() || DEFAULT_MONTHLY_INSIGHT_TZ;
}

export function civilParts(date: Date, timeZone: string): CivilParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour,
  };
}

export function periodKeyFromParts(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Mês civil anterior ao instante, no fuso informado. */
export function previousMonthKey(now: Date, timeZone: string): string {
  const { year, month } = civilParts(now, timeZone);
  if (month === 1) return periodKeyFromParts(year - 1, 12);
  return periodKeyFromParts(year, month - 1);
}

export function currentMonthKey(now: Date, timeZone: string): string {
  const { year, month } = civilParts(now, timeZone);
  return periodKeyFromParts(year, month);
}

const PERIOD_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isPeriodKey(value: string): boolean {
  return PERIOD_KEY.test(value);
}

/** Recusa mês futuro em relação ao mês civil corrente no fuso. */
export function assertPeriodNotFuture(
  periodKey: string,
  now: Date,
  timeZone: string,
): void {
  if (!isPeriodKey(periodKey)) {
    throw new Error("Mês inválido. Use YYYY-MM.");
  }
  const current = currentMonthKey(now, timeZone);
  if (periodKey > current) {
    throw new Error("Não é possível gerar insight de um mês futuro.");
  }
}

export function periodLabel(periodKey: string): string {
  const match = PERIOD_KEY.exec(periodKey);
  if (!match) return periodKey;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const label = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 15)));
  return label;
}

function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(instant);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  let hour = get("hour");
  if (hour === 24) hour = 0;
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour,
    get("minute"),
    get("second"),
  );
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return asUtc - truncated;
}

function zonedDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string,
): Date {
  let utc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  for (let i = 0; i < 3; i += 1) {
    const offset = timeZoneOffsetMs(new Date(utc), timeZone);
    const next = Date.UTC(year, month - 1, day, hour, minute, second, ms) - offset;
    if (next === utc) break;
    utc = next;
  }
  return new Date(utc);
}

export type MonthWindow = {
  periodKey: string;
  periodLabel: string;
  start: Date;
  end: Date;
};

/** Limites inclusivos do mês civil no fuso (não no fuso do servidor). */
export function monthWindow(periodKey: string, timeZone: string): MonthWindow {
  if (!isPeriodKey(periodKey)) {
    throw new Error("Mês inválido. Use YYYY-MM.");
  }
  const match = PERIOD_KEY.exec(periodKey)!;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    periodKey,
    periodLabel: periodLabel(periodKey),
    start: zonedDateTime(year, month, 1, 0, 0, 0, 0, timeZone),
    end: zonedDateTime(year, month, lastDay, 23, 59, 59, 999, timeZone),
  };
}
