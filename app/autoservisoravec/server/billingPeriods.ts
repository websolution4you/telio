import type { OravecBillingPeriodOption } from "../types";

const BRATISLAVA_TZ = "Europe/Bratislava";
const LAUNCH_CYCLE_YEAR = 2026;
const LAUNCH_CYCLE_MONTH = 11; // Cycle 2026-11 covers 08. 12. 2026 -> 23. 12. 2026

export interface BratislavaDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
}

/**
 * Extracts calendar date and hour in Europe/Bratislava.
 */
export function getBratislavaDateParts(date: Date = new Date()): BratislavaDateParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BRATISLAVA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const getNum = (type: string) => {
    const val = parts.find((p) => p.type === type)?.value ?? "0";
    return Number(val);
  };

  return {
    year: getNum("year"),
    month: getNum("month"),
    day: getNum("day"),
    hour: getNum("hour") % 24,
  };
}

/**
 * Computes the exact UTC ISO timestamp corresponding to 00:00:00 in Europe/Bratislava
 * on a given calendar date (handles CET +01:00 and CEST +02:00 accurately across DST).
 */
export function bratislavaMidnightToUtcIso(year: number, month1to12: number, day: number): string {
  // Start with UTC midnight guess; Bratislava is UTC+1 or UTC+2, so midnight local is 22:00 or 23:00 UTC previous day.
  const utcGuessMs = Date.UTC(year, month1to12 - 1, day, 0, 0, 0);

  for (const offsetHours of [1, 2]) {
    const candidate = new Date(utcGuessMs - offsetHours * 3600 * 1000);
    const local = getBratislavaDateParts(candidate);
    if (local.year === year && local.month === month1to12 && local.day === day && local.hour === 0) {
      return candidate.toISOString();
    }
  }

  return new Date(utcGuessMs - 3600 * 1000).toISOString();
}

/**
 * Strictly ignore any calls before 08. 12. 2026 00:00:00 Europe/Bratislava.
 */
export const ORAVEC_LAUNCH_START_ISO = bratislavaMidnightToUtcIso(2026, 12, 8);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatPeriodKey(year: number, month1to12: number): string {
  return `${year}-${pad2(month1to12)}`;
}

export function buildPeriodOption(
  cycleYear: number,
  cycleMonth1to12: number,
  isCurrent: boolean
): OravecBillingPeriodOption {
  const key = formatPeriodKey(cycleYear, cycleMonth1to12);

  if (cycleYear === LAUNCH_CYCLE_YEAR && cycleMonth1to12 === LAUNCH_CYCLE_MONTH) {
    return {
      key,
      label: "08. 12. – 23. 12. 2026",
      startIso: ORAVEC_LAUNCH_START_ISO,
      endIso: bratislavaMidnightToUtcIso(2026, 12, 24),
      isCurrent,
    };
  }

  const nextYear = cycleMonth1to12 === 12 ? cycleYear + 1 : cycleYear;
  const nextMonth = cycleMonth1to12 === 12 ? 1 : cycleMonth1to12 + 1;

  const startIso = bratislavaMidnightToUtcIso(cycleYear, cycleMonth1to12, 24);
  const endIso = bratislavaMidnightToUtcIso(nextYear, nextMonth, 24);

  const label =
    cycleYear === nextYear
      ? `24. ${pad2(cycleMonth1to12)}. – 23. ${pad2(nextMonth)}. ${nextYear}`
      : `24. ${pad2(cycleMonth1to12)}. ${cycleYear} – 23. ${pad2(nextMonth)}. ${nextYear}`;

  return {
    key,
    label,
    startIso,
    endIso,
    isCurrent,
  };
}

function getCurrentCycleYearMonth(now: Date): { year: number; month: number } {
  const { year, month, day } = getBratislavaDateParts(now);
  let cycleYear = year;
  let cycleMonth = month;

  if (day < 24) {
    cycleMonth -= 1;
    if (cycleMonth < 1) {
      cycleMonth = 12;
      cycleYear -= 1;
    }
  }

  // Never go earlier than launch cycle 2026-11
  if (cycleYear < LAUNCH_CYCLE_YEAR || (cycleYear === LAUNCH_CYCLE_YEAR && cycleMonth < LAUNCH_CYCLE_MONTH)) {
    return { year: LAUNCH_CYCLE_YEAR, month: LAUNCH_CYCLE_MONTH };
  }

  return { year: cycleYear, month: cycleMonth };
}

/**
 * Returns all billing cycles from launch (2026-11: 08. 12. - 23. 12. 2026) up to current cycle, newest first.
 */
export function getAvailableOravecPeriods(now: Date = new Date()): OravecBillingPeriodOption[] {
  const current = getCurrentCycleYearMonth(now);
  const cycles: OravecBillingPeriodOption[] = [];

  let y = LAUNCH_CYCLE_YEAR;
  let m = LAUNCH_CYCLE_MONTH;

  // Safety cap of 120 months (10 years)
  for (let i = 0; i < 120; i++) {
    const isCurrent = y === current.year && m === current.month;
    cycles.push(buildPeriodOption(y, m, isCurrent));

    if (isCurrent) break;

    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  return cycles.reverse();
}

export function resolveRequestedPeriod(
  periodKey: string | null | undefined,
  now: Date = new Date()
): { selected: OravecBillingPeriodOption; all: OravecBillingPeriodOption[] } {
  const all = getAvailableOravecPeriods(now);
  const normalized = periodKey?.trim();
  const matched = normalized ? all.find((p) => p.key === normalized) : undefined;
  return {
    selected: matched ?? all[0],
    all,
  };
}
