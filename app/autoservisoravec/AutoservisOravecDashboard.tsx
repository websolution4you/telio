"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { OravecCallItem, OravecDashboardResponse } from "./types";

interface Props {
  initialData: OravecDashboardResponse;
}

function getDateKey(iso: string): string {
  // Extract local YYYY-MM-DD directly from ISO string when timezone offset is present,
  // falling back to Europe/Bratislava formatting for UTC strings.
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (match && /[+-]\d{2}:\d{2}$/.test(iso)) {
    return match[1];
  }
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Bratislava",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function getShortWeekdaySk(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const labels = ["Ne", "Po", "Ut", "St", "Št", "Pi", "So"];
  return labels[dt.getUTCDay()];
}

function formatDayMonth(dateKey: string): string {
  const [, m, d] = dateKey.split("-");
  return `${d}.${m}.`;
}

function formatFullDateSk(dateKey: string): string {
  const [y, m, d] = dateKey.split("-");
  return `${getShortWeekdaySk(dateKey)} ${d}. ${m}. ${y}`;
}

function formatTimeSk(iso: string): string {
  try {
    return new Intl.DateTimeFormat("sk-SK", {
      timeZone: "Europe/Bratislava",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

function formatFullDateTimeSk(iso: string): string {
  try {
    const dateKey = getDateKey(iso);
    return `${formatFullDateSk(dateKey)}, ${formatTimeSk(iso)}`;
  } catch {
    return iso;
  }
}

function formatDurationCompact(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${s < 10 ? "0" : ""}${s}s`;
}

function formatMinutesDecimal(seconds: number): string {
  const mins = seconds / 60;
  return mins.toLocaleString("sk-SK", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function formatCallerCountSk(count: number): string {
  if (count === 1) return "1 volajúci";
  if (count >= 2 && count <= 4) return `${count} volajúci`;
  return `${count} volajúcich`;
}

export default function AutoservisOravecDashboard({
  initialData,
}: Props) {
  const [data, setData] = useState<OravecDashboardResponse>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const getDefaultFocusDate = useCallback((payload: OravecDashboardResponse) => {
    if (payload.calls.length > 0) {
      return payload.calls.reduce((latest, call) => {
        const k = getDateKey(call.startedAt);
        return k > latest ? k : latest;
      }, getDateKey(payload.calls[0].startedAt));
    }

    const todayKey = getDateKey(new Date().toISOString());
    const activePeriod =
      payload.availablePeriods.find((p) => p.key === payload.plan.periodKey) ??
      payload.availablePeriods[0];

    if (!activePeriod) return todayKey;

    const startKey = getDateKey(activePeriod.startIso);
    const endExclusiveKey = getDateKey(activePeriod.endIso);
    const endInclusiveKey = addDaysToDateKey(endExclusiveKey, -1);

    if (todayKey < startKey) return startKey;
    if (todayKey > endInclusiveKey) return endInclusiveKey;
    return todayKey;
  }, []);

  const defaultLatestDate = useMemo(
    () => getDefaultFocusDate(data),
    [data, getDefaultFocusDate]
  );

  // Day focused in the daily KPI header; false means show all calls
  const [focusedDay, setFocusedDay] = useState<string>(() => getDefaultFocusDate(initialData));
  const [filterToSelectedDay, setFilterToSelectedDay] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [selectedCall, setSelectedCall] = useState<OravecCallItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadPeriod = useCallback(
    async (periodKey: string, isManualRefresh: boolean) => {
      setRefreshing(true);
      setRefreshError(null);
      try {
        const qs = new URLSearchParams();
        if (periodKey) qs.set("period", periodKey);
        if (isManualRefresh) qs.set("refresh", "1");

        const res = await fetch(`/api/autoservisoravec/calls?${qs.toString()}`, {
          cache: "no-store",
        });

        if (res.status === 401) {
          window.location.reload();
          return;
        }

        const json = (await res.json()) as OravecDashboardResponse;
        if (!res.ok || !json.success) {
          throw new Error(json.error || `Chyba servera (${res.status})`);
        }

        setData(json);
        setSelectedCall(null);
        setFilterToSelectedDay(false);
        setSearchQuery("");
        setFocusedDay(getDefaultFocusDate(json));
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Nepodarilo sa načítať aktuálne dáta.";
        setRefreshError(message);
      } finally {
        setRefreshing(false);
      }
    },
    [getDefaultFocusDate]
  );

  const handleRefresh = useCallback(() => {
    void loadPeriod(data.plan.periodKey, true);
  }, [data.plan.periodKey, loadPeriod]);

  const handlePeriodChange = useCallback(
    (nextPeriodKey: string) => {
      void loadPeriod(nextPeriodKey, false);
    },
    [loadPeriod]
  );

  useEffect(() => {
    if (!selectedCall) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedCall(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCall]);

  const handleCopyPhone = useCallback(async (call: OravecCallItem) => {
    try {
      await navigator.clipboard.writeText(call.callerNumber);
      setCopiedId(call.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === call.id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts; silently ignore
    }
  }, []);

  const calls = data.calls;
  const plan = data.plan;

  const totalUsedSeconds = useMemo(() => {
    if (typeof plan.usedSeconds === "number") return plan.usedSeconds;
    return calls.reduce((sum, c) => sum + c.durationSec, 0);
  }, [calls, plan.usedSeconds]);

  const limitSeconds = plan.limitMinutes * 60;
  const remainingSeconds = Math.max(0, limitSeconds - totalUsedSeconds);
  const usedPercent =
    limitSeconds > 0 ? Math.min(100, Math.round((totalUsedSeconds / limitSeconds) * 100)) : 0;

  const totalCallsCount = calls.length;
  const avgDurationSec = totalCallsCount > 0 ? Math.round(totalUsedSeconds / totalCallsCount) : 0;

  // Group calls by YYYY-MM-DD
  const callsByDate = useMemo(() => {
    const map = new Map<string, OravecCallItem[]>();
    for (const call of calls) {
      const key = getDateKey(call.startedAt);
      const list = map.get(key) ?? [];
      list.push(call);
      map.set(key, list);
    }
    return map;
  }, [calls]);

  // 7-day window ending on focusedDay if focusedDay is outside the latest 7 days,
  // or ending on defaultLatestDate when focusedDay falls within the latest 7 days.
  const chartDays = useMemo(() => {
    const anchorEnd =
      focusedDay > defaultLatestDate || focusedDay < addDaysToDateKey(defaultLatestDate, -6)
        ? focusedDay
        : defaultLatestDate;

    const days = Array.from({ length: 7 }, (_, i) => {
      const dateKey = addDaysToDateKey(anchorEnd, i - 6);
      const dayCalls = callsByDate.get(dateKey) ?? [];
      return {
        dateKey,
        shortDay: getShortWeekdaySk(dateKey),
        label: formatDayMonth(dateKey),
        count: dayCalls.length,
      };
    });

    const maxCount = Math.max(1, ...days.map((d) => d.count));
    return { days, maxCount };
  }, [callsByDate, defaultLatestDate, focusedDay]);

  const focusedDayCalls = callsByDate.get(focusedDay) ?? [];
  const focusedDaySeconds = focusedDayCalls.reduce((sum, c) => sum + c.durationSec, 0);

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\s+/g, "");

    return calls.filter((call) => {
      const callDate = getDateKey(call.startedAt);

      if (filterToSelectedDay && callDate !== focusedDay) {
        return false;
      }

      if (q) {
        const phoneNormalized = call.callerNumber.toLowerCase().replace(/\s+/g, "");
        const summaryMatch = call.summary.toLowerCase().includes(q);
        const phoneMatch =
          call.callerNumber.toLowerCase().includes(q) || phoneNormalized.includes(qDigits);
        if (!summaryMatch && !phoneMatch) {
          return false;
        }
      }

      return true;
    });
  }, [calls, filterToSelectedDay, focusedDay, searchQuery]);

  const handleBarClick = (dateKey: string) => {
    if (filterToSelectedDay && focusedDay === dateKey) {
      setFilterToSelectedDay(false);
    } else {
      setFocusedDay(dateKey);
      setFilterToSelectedDay(true);
    }
  };

  const handleDatePickerChange = (newDate: string) => {
    if (!newDate) return;
    setFocusedDay(newDate);
    setFilterToSelectedDay(true);
  };

  const resetDayFilter = () => {
    setFilterToSelectedDay(false);
  };

  return (
    <div
      className="min-h-screen bg-[#F3F4F6] text-[#111113] flex flex-col"
      style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}
    >
      {/* Scoped override so body overscroll & root CookieConsent inherit Autoservis Oravec crimson/charcoal branding */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@500;600;700&display=swap');
        body {
          background-color: #F3F4F6 !important;
          color: #111113 !important;
        }
        :root {
          --cyan: #DE0024;
          --purple: #18181B;
          --bg-card: #18181B;
        }
        .btn-primary {
          background: #DE0024 !important;
          color: #FFFFFF !important;
          box-shadow: 0 4px 14px rgba(222, 0, 36, 0.25) !important;
        }
        .font-oravec-heading {
          font-family: 'Josefin Sans', var(--font-poppins), var(--font-inter), system-ui, sans-serif;
        }
      `}</style>

      {/* 1. TOP CRIMSON BAR (#DE0024 from autoservisoravec.sk) */}
      <div className="bg-[#DE0024] text-white text-xs font-medium">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-4">
          <div className="text-center sm:text-left font-semibold tracking-wide">
            Klientsky portál • Autoservis Oravec
          </div>
          <div className="flex items-center justify-center">
            <span className="inline-flex items-center gap-1.5 bg-black/20 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse" />
              Hovory prijaté mimo otváracích hodín
            </span>
          </div>
        </div>
      </div>

      {/* 2. STICKY BRAND HEADER */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/95 backdrop-blur-md shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex items-center justify-center sm:justify-start gap-3 sm:gap-3.5 w-full sm:w-auto">
            <div className="relative h-11 w-12 sm:h-12 sm:w-14 shrink-0 flex items-center justify-center">
              <Image
                src="/autoservisoravec/logo.png"
                alt="Autoservis Oravec logo"
                width={56}
                height={48}
                priority
                className="h-11 sm:h-12 w-auto object-contain"
              />
            </div>
            <div className="text-left">
              <h1 className="font-oravec-heading text-lg sm:text-xl font-bold tracking-tight text-[#111113] uppercase leading-tight">
                Autoservis Oravec
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                Prehľad hovorov hlasového asistenta
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 sm:px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 hover:border-zinc-300 active:scale-[0.99] cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${refreshing ? "animate-spin text-[#DE0024]" : ""}`} />
              <span>Obnoviť prehľad</span>
            </button>

            <a
              href="https://www.autoservisoravec.sk/"
              target="_blank"
              rel="noreferrer"
              className="font-oravec-heading inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#18181B] px-3 sm:px-4 py-2.5 sm:py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#DE0024] whitespace-nowrap"
            >
              <span>Stránka servisu</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        {/* Sample Preview Banner (hidden in production with real data) */}
        {data.isSampleData && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600 shadow-2xs text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <Sparkles className="h-4 w-4 text-[#DE0024] shrink-0" />
              <span>
                <strong className="text-zinc-900">
                  Ukážka, ako to bude vyzerať v produkčnej verzii
                </strong>
              </span>
            </div>
            <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
              Aktualizované: {formatFullDateTimeSk(data.updatedAt)}
            </span>
          </div>
        )}

        {/* Past Billing Period Notice */}
        {!plan.isCurrentPeriod && data.availablePeriods.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-xs text-zinc-700 shadow-2xs text-center sm:text-left">
            <span>
              Zobrazujete uzavreté fakturačné obdobie{" "}
              <strong className="text-zinc-950">{plan.periodLabel}</strong>
            </span>
            <button
              type="button"
              onClick={() => handlePeriodChange(data.availablePeriods[0].key)}
              disabled={refreshing}
              className="rounded-lg bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#DE0024] cursor-pointer disabled:opacity-50"
            >
              Späť na aktuálne obdobie
            </button>
          </div>
        )}

        {refreshError && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            <span>{refreshError}</span>
            <button
              type="button"
              onClick={() => setRefreshError(null)}
              className="ml-3 font-bold text-red-600 hover:text-red-800 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* 3. TOP OVERVIEW SECTION: 2 PRIMARY CARDS (5 cols + 7 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* CARD A: Prehľad prevolaných minút (Dark Asphalt #18181B) */}
          <div className="lg:col-span-5 relative overflow-hidden rounded-2xl bg-[#18181B] text-white border border-zinc-800 shadow-[0_14px_36px_rgba(24,24,27,0.16)] flex flex-col justify-between">
            {/* Crimson top strip */}
            <div className="h-1.5 w-full bg-[#DE0024]" />

            <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-6">
              <div>
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 mb-4 text-center sm:text-left">
                  <span className="font-oravec-heading text-xs font-bold uppercase tracking-[0.12em] text-zinc-400">
                    Čerpanie balíka minút
                  </span>
                  {data.availablePeriods.length > 1 ? (
                    <select
                      aria-label="Fakturačné obdobie"
                      value={plan.periodKey}
                      disabled={refreshing}
                      onChange={(e) => handlePeriodChange(e.target.value)}
                      className="rounded-full border border-white/15 bg-[#232327] px-3 py-1 text-[11px] font-semibold text-zinc-100 focus:border-[#DE0024] focus:outline-none cursor-pointer disabled:opacity-60"
                    >
                      {data.availablePeriods.map((period) => (
                        <option key={period.key} value={period.key}>
                          {period.label}
                          {period.isCurrent ? " (aktuálne)" : " (minulé)"}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-zinc-200">
                      {plan.periodLabel}
                    </span>
                  )}
                </div>

                {/* Main Minutes Readout */}
                <div className="flex flex-col sm:flex-row items-center sm:items-baseline justify-between gap-4 text-center sm:text-left">
                  <div>
                    <div className="flex items-baseline justify-center sm:justify-start gap-2">
                      <span className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-white">
                        {formatMinutesDecimal(totalUsedSeconds)}
                      </span>
                      <span className="text-base sm:text-lg font-semibold text-zinc-400">
                        / {plan.limitMinutes} min
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1.5">
                      Prevolané minúty cez hlasového asistenta mimo otváracích hodín
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#232327] border border-white/10 px-3.5 py-2.5 text-center sm:text-right">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Zostáva v balíku
                    </span>
                    <span className="text-lg font-bold text-emerald-400 tabular-nums">
                      {formatMinutesDecimal(remainingSeconds)} min
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-6 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400 font-medium">Využitie mesačného limitu</span>
                    <span className="font-bold text-white tabular-nums">{usedPercent} %</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#2A2A30] border border-white/5">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: totalUsedSeconds === 0 ? "0%" : `${Math.max(3, usedPercent)}%`,
                      }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className="h-full rounded-full bg-[#DE0024]"
                    />
                  </div>
                </div>
              </div>

              {/* Bottom 3 compact metrics */}
              <div className="grid grid-cols-3 gap-3 pt-5 border-t border-white/10">
                <div className="rounded-xl bg-[#232327] p-3 border border-white/5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Hovory spolu
                  </span>
                  <span className="mt-1 block text-xl font-bold text-white tabular-nums">
                    {totalCallsCount}
                  </span>
                </div>
                <div className="rounded-xl bg-[#232327] p-3 border border-white/5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Prevolaný čas
                  </span>
                  <span className="mt-1 block text-xl font-bold text-white tabular-nums">
                    {formatDurationCompact(totalUsedSeconds)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#232327] p-3 border border-white/5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Priemerný hovor
                  </span>
                  <span className="mt-1 block text-xl font-bold text-white tabular-nums">
                    {formatDurationCompact(avgDurationSec)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* CARD B: Koľko ľudí volalo v daný deň + 7-dňový prehľad */}
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-[0_10px_30px_rgba(17,17,19,0.05)] flex flex-col justify-between gap-6">
            {/* Header + Date Picker */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
              <div className="text-center sm:text-left">
                <span className="font-oravec-heading text-xs font-bold uppercase tracking-[0.12em] text-[#DE0024]">
                  Denný prehľad volajúcich
                </span>
                <h2 className="font-oravec-heading text-lg sm:text-xl font-bold text-[#111113] mt-0.5">
                  Koľko ľudí volalo v daný deň
                </h2>
              </div>

              <div className="flex items-center justify-center sm:justify-end gap-2 flex-wrap">
                <label className="relative inline-flex items-center">
                  <Calendar className="h-3.5 w-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                  <input
                    type="date"
                    value={focusedDay}
                    onChange={(e) => handleDatePickerChange(e.target.value)}
                    aria-label="Vybrať konkrétny deň"
                    className="rounded-lg border border-zinc-200 bg-zinc-50 pl-8 pr-3 py-1.5 text-xs font-semibold text-zinc-800 tabular-nums focus:border-[#DE0024] focus:outline-none focus:ring-2 focus:ring-[#DE0024]/15 cursor-pointer"
                  />
                </label>

                {filterToSelectedDay && (
                  <button
                    type="button"
                    onClick={resetDayFilter}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:border-[#DE0024] hover:text-[#DE0024] transition cursor-pointer"
                  >
                    Všetky dni
                  </button>
                )}
              </div>
            </div>

            {/* Highlighted Day KPI Row */}
            <div className="rounded-xl border border-zinc-200/80 bg-[#F8F9FA] px-4 py-3.5 text-center sm:text-left">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Zvolený deň: {formatFullDateSk(focusedDay)}
              </span>
              <div className="mt-1 flex items-baseline justify-center sm:justify-start gap-3 flex-wrap">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#111113] tabular-nums">
                  {formatCallerCountSk(focusedDayCalls.length)}
                </span>
                <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                  ({formatDurationCompact(focusedDaySeconds)} v tento deň)
                </span>
              </div>
            </div>

            {/* Interactive 7-Day Bar Chart */}
            <div>
              <div className="flex flex-col sm:flex-row items-center justify-between gap-1 mb-3 text-center sm:text-left">
                <span className="text-xs font-semibold text-zinc-500">
                  Posledných 7 dní (kliknite na stĺpec pre filter hovorov)
                </span>
                {filterToSelectedDay && (
                  <span className="text-[11px] font-semibold text-[#DE0024]">
                    Filtrované na {formatDayMonth(focusedDay)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end pt-2">
                {chartDays.days.map((day) => {
                  const isFocused = day.dateKey === focusedDay;
                  const heightPct =
                    day.count > 0 ? Math.max(18, Math.round((day.count / chartDays.maxCount) * 100)) : 8;

                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => handleBarClick(day.dateKey)}
                      className={`group flex flex-col items-center gap-1.5 rounded-xl p-1.5 transition cursor-pointer ${
                        isFocused
                          ? "bg-[#FEF2F2] ring-1 ring-[#DE0024]/30"
                          : "hover:bg-zinc-50"
                      }`}
                      title={`${formatFullDateSk(day.dateKey)}: ${formatCallerCountSk(day.count)}`}
                    >
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          isFocused
                            ? "text-[#DE0024]"
                            : day.count > 0
                            ? "text-zinc-800"
                            : "text-zinc-400"
                        }`}
                      >
                        {day.count}
                      </span>

                      <div className="h-28 w-full max-w-[40px] flex items-end justify-center rounded-lg bg-zinc-100/80 p-1">
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${heightPct}%` }}
                          transition={{ duration: 0.45, ease: "easeOut" }}
                          className={`w-full rounded-md transition-colors ${
                            day.count === 0
                              ? "bg-zinc-200"
                              : isFocused
                              ? "bg-[#DE0024]"
                              : "bg-[#27272A] group-hover:bg-[#DE0024]/85"
                          }`}
                        />
                      </div>

                      <div className="text-center leading-tight">
                        <span
                          className={`block text-[11px] font-bold ${
                            isFocused ? "text-[#DE0024]" : "text-zinc-700"
                          }`}
                        >
                          {day.shortDay}
                        </span>
                        <span className="block text-[10px] text-zinc-400 tabular-nums">
                          {day.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 4. CALL LOG SECTION */}
        <section className="rounded-2xl border border-zinc-200 bg-white shadow-[0_10px_30px_rgba(17,17,19,0.05)] overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-zinc-100 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="text-center md:text-left">
                <h2 className="font-oravec-heading text-lg sm:text-xl font-bold text-[#111113]">
                  Prehľad hovorov
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Kliknutím na ľubovoľný hovor zobrazíte číslo volajúceho a kompletné zhrnutie z asistenta.
                </p>
              </div>

              <span className="inline-flex items-center self-center md:self-auto rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700 tabular-nums">
                Zobrazené: {filteredCalls.length} z {totalCallsCount}
              </span>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center justify-center lg:justify-start gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setFilterToSelectedDay(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    !filterToSelectedDay
                      ? "bg-[#18181B] text-white"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  Všetky hovory ({totalCallsCount})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFilterToSelectedDay(true);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    filterToSelectedDay
                      ? "bg-[#DE0024] text-white"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  Zvolený deň ({formatDayMonth(focusedDay)}) • {focusedDayCalls.length}
                </button>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Hľadať podľa telefónneho čísla..."
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-9 pr-8 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#DE0024] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#DE0024]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Vyčistiť vyhľadávanie"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {filteredCalls.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <PhoneCall className="mx-auto h-8 w-8 text-zinc-300 mb-3" />
              {totalCallsCount === 0 ? (
                <>
                  <p className="text-sm font-bold text-zinc-800">
                    V tomto období zatiaľ neboli zaznamenané žiadne hovory
                  </p>
                  <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">
                    Akonáhle zákazník zavolá mimo otváracích hodín, hovor sa automaticky zobrazí v tomto prehľade.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-zinc-800">
                    Pre zvolený filter sa nenašli žiadne hovory
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Skúste zmeniť deň alebo vyhľadávaný výraz.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterToSelectedDay(false);
                      setSearchQuery("");
                    }}
                    className="mt-4 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DE0024] transition cursor-pointer"
                  >
                    Zobraziť všetky hovory
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-5 py-3.5 whitespace-nowrap">Dátum a čas</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Číslo volajúceho</th>
                      <th className="px-4 py-3.5 text-center whitespace-nowrap">Trvanie</th>
                      <th className="px-4 py-3.5 text-center whitespace-nowrap">Stav</th>
                      <th className="px-5 py-3.5 text-right whitespace-nowrap">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredCalls.map((call) => {
                      const isSelected = selectedCall?.id === call.id;
                      const dateKey = getDateKey(call.startedAt);

                      return (
                        <tr
                          key={call.id}
                          onClick={() => setSelectedCall(call)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? "bg-[#FEF2F2]/70" : "hover:bg-zinc-50/90"
                          }`}
                        >
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="font-semibold text-zinc-900 tabular-nums">
                              {formatFullDateSk(dateKey)}
                            </div>
                            <div className="text-xs text-zinc-500 tabular-nums">
                              {formatTimeSk(call.startedAt)}
                            </div>
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <span className="font-bold text-[#111113] tabular-nums tracking-tight">
                              {call.callerNumber}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700 tabular-nums">
                              <Clock className="h-3 w-3 text-zinc-400" />
                              {formatDurationCompact(call.durationSec)}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Dokončený
                            </span>
                          </td>

                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition group-hover:border-[#DE0024] hover:border-[#DE0024] hover:text-[#DE0024]">
                              Detail
                              <ChevronRight className="h-3.5 w-3.5" />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Stack */}
              <div className="md:hidden divide-y divide-zinc-100">
                {filteredCalls.map((call) => {
                  const dateKey = getDateKey(call.startedAt);
                  return (
                    <button
                      key={call.id}
                      type="button"
                      onClick={() => setSelectedCall(call)}
                      className="w-full text-left p-4 hover:bg-zinc-50 active:bg-zinc-100 transition cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-nums text-xs font-medium text-zinc-600">
                          {formatFullDateSk(dateKey)}, {formatTimeSk(call.startedAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                          <CheckCircle2 className="h-3 w-3" />
                          Dokončený
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#111113] tabular-nums">
                          {call.callerNumber}
                        </span>
                        <span className="tabular-nums text-xs font-semibold text-zinc-600">
                          {formatDurationCompact(call.durationSec)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </main>

      {/* 5. FOOTER (#18181B Workshop Charcoal + #DE0024 Top Rule) */}
      <footer className="mt-10 border-t-2 border-[#DE0024] bg-[#18181B] text-zinc-400">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="text-center sm:text-left">
            <p className="font-oravec-heading font-bold text-white uppercase tracking-wider">
              Autoservis Oravec s.r.o. • Prehľad hlasového asistenta
            </p>
          </div>

          <div className="text-center sm:text-right text-[11px] text-zinc-400">
            © 2026 Telio • Powered by{" "}
            <a
              href="https://www.teliolabs.sk"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-white underline decoration-white/30 underline-offset-4 transition hover:text-[#DE0024] hover:decoration-[#DE0024]"
            >
              TelioLabs
            </a>
          </div>
        </div>
      </footer>

      {/* 6. CARTESIA-INSPIRED CALL DETAIL SLIDE-OVER / MODAL */}
      <AnimatePresence>
        {selectedCall && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedCall(null)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            {/* Slide-Over Panel */}
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              role="dialog"
              aria-modal="true"
              aria-label="Detail hovoru"
              className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-zinc-200 flex flex-col"
            >
              {/* Drawer Header */}
              <div className="relative flex items-center justify-center sm:justify-between border-b border-zinc-200 px-6 py-4">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#DE0024]" />
                  <h3 className="font-oravec-heading text-base font-bold uppercase tracking-wide text-[#111113]">
                    Detail hovoru
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCall(null)}
                  aria-label="Zavrieť detail hovoru"
                  className="absolute right-4 top-1/2 -translate-y-1/2 sm:static sm:translate-y-0 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Status Row (inspired by Cartesia screenshot) */}
                <div className="space-y-2 text-center sm:text-left">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Dokončený
                    </span>
                  </div>
                  <p className="text-xs font-medium text-zinc-500">{selectedCall.endedReason}</p>
                </div>

                {/* Block 1: Číslo volajúceho */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3 text-center sm:text-left">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Číslo volajúceho
                  </span>
                  <div className="text-2xl font-extrabold tracking-tight text-[#111113] tabular-nums">
                    {selectedCall.callerNumber}
                  </div>
                  <div className="flex items-center gap-2.5 pt-1">
                    <a
                      href={`tel:${selectedCall.callerNumber.replace(/\s+/g, "")}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#DE0024] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#B8001E]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Zavolať späť
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(selectedCall)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 cursor-pointer"
                    >
                      {copiedId === selectedCall.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Skopírované</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Kopírovať</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Block 2: Zhrnutie hovoru */}
                <div className="space-y-2">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Zhrnutie hovoru
                  </span>
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-relaxed text-zinc-800 shadow-2xs">
                    {selectedCall.summary}
                  </div>
                </div>

                {/* Block 3: CALL DETAILS */}
                <div className="space-y-3 pt-2 border-t border-zinc-200">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Detaily hovoru
                  </span>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3">
                      <span className="block text-[11px] font-medium text-zinc-500">
                        Začiatok hovoru
                      </span>
                      <span className="mt-1 block text-xs font-bold text-zinc-900 tabular-nums">
                        {formatFullDateTimeSk(selectedCall.startedAt)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3">
                      <span className="block text-[11px] font-medium text-zinc-500">
                        Trvanie hovoru
                      </span>
                      <span className="mt-1 block text-xs font-bold text-zinc-900 tabular-nums">
                        {formatDurationCompact(selectedCall.durationSec)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
