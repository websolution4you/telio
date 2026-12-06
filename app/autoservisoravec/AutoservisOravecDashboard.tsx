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
  MapPin,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { CallWindowType, OravecCallItem, OravecDashboardResponse } from "./types";

interface Props {
  initialData: OravecDashboardResponse;
  headingFontVariableClass: string;
}

type WindowFilter = "all" | "selected_day" | CallWindowType;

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
  headingFontVariableClass,
}: Props) {
  const [data, setData] = useState<OravecDashboardResponse>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const defaultLatestDate = useMemo(() => {
    if (!initialData.calls.length) return getDateKey(initialData.updatedAt);
    return initialData.calls.reduce((latest, call) => {
      const k = getDateKey(call.startedAt);
      return k > latest ? k : latest;
    }, getDateKey(initialData.calls[0].startedAt));
  }, [initialData]);

  // Day focused in the daily KPI header; null filter below means show all calls
  const [focusedDay, setFocusedDay] = useState<string>(defaultLatestDate);
  const [filterToSelectedDay, setFilterToSelectedDay] = useState<boolean>(false);
  const [windowFilter, setWindowFilter] = useState<WindowFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [selectedCall, setSelectedCall] = useState<OravecCallItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/autoservisoravec/calls", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Chyba servera (${res.status})`);
      }
      const json: OravecDashboardResponse = await res.json();
      if (json.success) {
        setData(json);
      } else {
        setRefreshError("Nepodarilo sa aktualizovať prehľad hovorov.");
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Nepodarilo sa načítať aktuálne dáta.";
      setRefreshError(message);
    } finally {
      setRefreshing(false);
    }
  }, []);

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
  const afterHoursCount = useMemo(
    () => calls.filter((c) => c.windowType === "po_17").length,
    [calls]
  );
  const weekendCount = useMemo(
    () => calls.filter((c) => c.windowType === "vikend").length,
    [calls]
  );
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
  const focusedDayPo17 = focusedDayCalls.filter((c) => c.windowType === "po_17").length;
  const focusedDayWeekend = focusedDayCalls.filter((c) => c.windowType === "vikend").length;

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\s+/g, "");

    return calls.filter((call) => {
      const callDate = getDateKey(call.startedAt);

      if ((filterToSelectedDay || windowFilter === "selected_day") && callDate !== focusedDay) {
        return false;
      }
      if (windowFilter === "po_17" && call.windowType !== "po_17") {
        return false;
      }
      if (windowFilter === "vikend" && call.windowType !== "vikend") {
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
  }, [calls, filterToSelectedDay, focusedDay, searchQuery, windowFilter]);

  const handleBarClick = (dateKey: string) => {
    if (filterToSelectedDay && focusedDay === dateKey) {
      setFilterToSelectedDay(false);
      if (windowFilter === "selected_day") setWindowFilter("all");
    } else {
      setFocusedDay(dateKey);
      setFilterToSelectedDay(true);
      setWindowFilter("selected_day");
    }
  };

  const handleDatePickerChange = (newDate: string) => {
    if (!newDate) return;
    setFocusedDay(newDate);
    setFilterToSelectedDay(true);
    setWindowFilter("selected_day");
  };

  const resetDayFilter = () => {
    setFilterToSelectedDay(false);
    if (windowFilter === "selected_day") {
      setWindowFilter("all");
    }
  };

  return (
    <div
      className={`${headingFontVariableClass} min-h-screen bg-[#F3F4F6] text-[#111113] flex flex-col`}
      style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}
    >
      {/* Scoped override so body overscroll & root CookieConsent inherit Autoservis Oravec crimson/charcoal branding */}
      <style>{`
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
          font-family: var(--font-josefin-sans), var(--font-inter), system-ui, sans-serif;
        }
      `}</style>

      {/* 1. TOP CRIMSON BAR (#DE0024 from autoservisoravec.sk) */}
      <div className="bg-[#DE0024] text-white text-xs font-medium">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-4">
          <div className="flex items-center gap-2 text-center sm:text-left">
            <MapPin className="h-3.5 w-3.5 shrink-0 opacity-90" />
            <span>
              Autoservis Oravec s.r.o. • Ľudovíta Štúra 700/130, 922 07 Veľké Kostoľany
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <a
              href="tel:+421911933996"
              className="inline-flex items-center gap-1.5 hover:underline tabular-nums font-semibold"
            >
              <Phone className="h-3 w-3" />
              <span>+421 911 933 996</span>
            </a>
            <span className="hidden sm:inline opacity-60">|</span>
            <span className="inline-flex items-center gap-1.5 bg-black/20 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse" />
              Asistent aktívny: Po–Pi po 17:00 &amp; Víkend
            </span>
          </div>
        </div>
      </div>

      {/* 2. STICKY BRAND HEADER */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/95 backdrop-blur-md shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative h-12 w-14 shrink-0 flex items-center justify-center">
              <Image
                src="/autoservisoravec/logo.png"
                alt="Autoservis Oravec logo"
                width={56}
                height={48}
                priority
                className="h-12 w-auto object-contain"
              />
            </div>
            <div>
              <h1 className="font-oravec-heading text-lg sm:text-xl font-bold tracking-tight text-[#111113] uppercase leading-tight">
                Autoservis Oravec
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                &bdquo;Váš partner pre bezproblémový servis&ldquo; • Prehľad hlasového asistenta
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 hover:border-zinc-300 active:scale-[0.99] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#DE0024]" : ""}`} />
              <span>Obnoviť prehľad</span>
            </button>

            <a
              href="https://www.autoservisoravec.sk/online-rezervacia/"
              target="_blank"
              rel="noreferrer"
              className="font-oravec-heading inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#DE0024]"
            >
              <span>Web &amp; Online rezervácia</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        {/* Sample / Status Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600 shadow-2xs">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#DE0024] shrink-0" />
            <span>
              {data.isSampleData ? (
                <>
                  Zobrazujú sa <strong className="text-zinc-900">ukážkové dáta</strong> pre náhľad
                  klienta — rozhranie je pripravené na priame napojenie dát z Cartesie.
                </>
              ) : (
                <>Dáta sú synchronizované z hlasového asistenta Cartesia.</>
              )}
            </span>
          </div>
          <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
            Aktualizované: {formatFullDateTimeSk(data.updatedAt)}
          </span>
        </div>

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
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="font-oravec-heading text-xs font-bold uppercase tracking-[0.12em] text-zinc-400">
                    Čerpanie balíka minút
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-zinc-200">
                    {plan.periodLabel}
                  </span>
                </div>

                {/* Main Minutes Readout */}
                <div className="flex items-baseline justify-between gap-4 flex-wrap">
                  <div>
                    <div className="flex items-baseline gap-2">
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

                  <div className="rounded-xl bg-[#232327] border border-white/10 px-3.5 py-2.5 text-right">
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
                      animate={{ width: `${Math.max(3, usedPercent)}%` }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className="h-full rounded-full bg-[#DE0024]"
                    />
                  </div>
                </div>
              </div>

              {/* Bottom 4 compact metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-white/10">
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
                    Po 17:00
                  </span>
                  <span className="mt-1 block text-xl font-bold text-white tabular-nums">
                    {afterHoursCount}
                  </span>
                </div>
                <div className="rounded-xl bg-[#232327] p-3 border border-white/5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Cez víkend
                  </span>
                  <span className="mt-1 block text-xl font-bold text-[#ff4d6a] tabular-nums">
                    {weekendCount}
                  </span>
                </div>
                <div className="rounded-xl bg-[#232327] p-3 border border-white/5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Priemer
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
              <div>
                <span className="font-oravec-heading text-xs font-bold uppercase tracking-[0.12em] text-[#DE0024]">
                  Denný prehľad volajúcich
                </span>
                <h2 className="font-oravec-heading text-lg sm:text-xl font-bold text-[#111113] mt-0.5">
                  Koľko ľudí volalo v daný deň
                </h2>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-zinc-200/80 bg-[#F8F9FA] px-4 py-3.5">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Zvolený deň: {formatFullDateSk(focusedDay)}
                </span>
                <div className="mt-1 flex items-baseline gap-3 flex-wrap">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#111113] tabular-nums">
                    {formatCallerCountSk(focusedDayCalls.length)}
                  </span>
                  <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                    ({formatDurationCompact(focusedDaySeconds)} v tento deň)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-zinc-700" />
                  Po 17:00: {focusedDayPo17}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DE0024]/25 bg-[#FEF2F2] px-3 py-1 text-xs font-semibold text-[#DE0024] tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-[#DE0024]" />
                  Víkend: {focusedDayWeekend}
                </span>
              </div>
            </div>

            {/* Interactive 7-Day Bar Chart */}
            <div>
              <div className="flex items-center justify-between mb-3">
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
              <div>
                <h2 className="font-oravec-heading text-lg sm:text-xl font-bold text-[#111113]">
                  Prehľad hovorov mimo otváracích hodín
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Kliknutím na ľubovoľný hovor zobrazíte číslo volajúceho a kompletné zhrnutie z asistenta.
                </p>
              </div>

              <span className="inline-flex items-center self-start md:self-auto rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700 tabular-nums">
                Zobrazené: {filteredCalls.length} z {totalCallsCount}
              </span>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setFilterToSelectedDay(false);
                    setWindowFilter("all");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    !filterToSelectedDay && windowFilter === "all"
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
                    setWindowFilter("selected_day");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    filterToSelectedDay || windowFilter === "selected_day"
                      ? "bg-[#DE0024] text-white"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  Zvolený deň ({formatDayMonth(focusedDay)}) • {focusedDayCalls.length}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFilterToSelectedDay(false);
                    setWindowFilter("po_17");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    !filterToSelectedDay && windowFilter === "po_17"
                      ? "bg-[#18181B] text-white"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  Po 17:00 ({afterHoursCount})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFilterToSelectedDay(false);
                    setWindowFilter("vikend");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    !filterToSelectedDay && windowFilter === "vikend"
                      ? "bg-[#DE0024] text-white"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  Víkend ({weekendCount})
                </button>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Hľadať číslo alebo kľúčové slovo..."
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
              <p className="text-sm font-bold text-zinc-800">
                Pre zvolený filter sa nenašli žiadne hovory
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Skúste zmeniť deň, režim alebo vyhľadávaný výraz.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilterToSelectedDay(false);
                  setWindowFilter("all");
                  setSearchQuery("");
                }}
                className="mt-4 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DE0024] transition cursor-pointer"
              >
                Zobraziť všetky hovory
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-5 py-3.5 whitespace-nowrap">Dátum a čas</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Časové okno</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Číslo volajúceho</th>
                      <th className="px-4 py-3.5">Zhrnutie hovoru</th>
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
                            {call.windowType === "vikend" ? (
                              <span className="inline-flex items-center rounded-full border border-[#DE0024]/25 bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#DE0024]">
                                Víkend
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700">
                                Po 17:00
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <span className="font-bold text-[#111113] tabular-nums tracking-tight">
                              {call.callerNumber}
                            </span>
                          </td>

                          <td className="px-4 py-4 max-w-[380px]">
                            <p className="truncate text-zinc-600 text-xs sm:text-sm">
                              {call.summary}
                            </p>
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
                        <span className="font-bold text-sm text-[#111113] tabular-nums">
                          {call.callerNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                          <CheckCircle2 className="h-3 w-3" />
                          Dokončený
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-xs text-zinc-500">
                        <span className="tabular-nums font-medium text-zinc-700">
                          {formatFullDateSk(dateKey)}, {formatTimeSk(call.startedAt)}
                        </span>
                        <span>•</span>
                        <span className="tabular-nums font-semibold">
                          {formatDurationCompact(call.durationSec)}
                        </span>
                        {call.windowType === "vikend" ? (
                          <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DE0024]">
                            Víkend
                          </span>
                        ) : (
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                            Po 17:00
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed">
                        {call.summary}
                      </p>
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
              Autoservis Oravec s.r.o.
            </p>
            <p className="mt-0.5 text-zinc-400">
              Ľudovíta Štúra 700/130, 922 07 Veľké Kostoľany • Otváracie hodiny: Po–Pi 8:00–16:30, So 8:00–12:00
            </p>
          </div>

          <div className="text-center sm:text-right text-[11px] text-zinc-500">
            {data.isSampleData
              ? "Ukážkové dáta — pripravené na prepojenie s Cartesia API"
              : "Prehľad hovorov hlasového asistenta"}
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
              <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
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
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Status Row (inspired by Cartesia screenshot) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Dokončený
                    </span>

                    {selectedCall.windowType === "vikend" ? (
                      <span className="rounded-full border border-[#DE0024]/25 bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#DE0024]">
                        Víkend
                      </span>
                    ) : (
                      <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700">
                        Po 17:00
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-zinc-500">{selectedCall.endedReason}</p>
                </div>

                {/* Block 1: Číslo volajúceho */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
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
