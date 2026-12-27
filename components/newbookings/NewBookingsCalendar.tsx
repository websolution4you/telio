"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CalendarDays, CalendarSync, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Clock, Coins, LayoutDashboard, Lock, LogIn, LogOut, Palette, Plus, Receipt, Repeat, Settings, ShieldCheck, Sparkles, UserPlus, Users, X } from "lucide-react";
import TennisBallAvatar from "@/components/icons/TennisBallAvatar";
import { ThreeDChartIcon, ThreeDSettingsIcon, ThreeDUserAvatarIcon } from "@/components/icons/ThreeDNavIcons";
import { createBookingAction, createRecurringBookingAction, deleteBookingAction, fetchAuthorizedCalendarItemsAction, fetchMyRolePolicyAction, fetchPublicAvailabilityAction, rescheduleBookingAction } from "@/app/actions/bookings";
import { logoutAction, verifyEmailWithTokenAction } from "@/app/actions/auth";
import { createWalletCardPayAction, createWalletCheckoutAction, getWalletAction, reconcileWalletCardPayAction, reconcileWalletCheckoutAction } from "@/app/actions/wallet";
import { useModalBackDismiss } from "@/lib/hooks/useModalBackDismiss";

import { supabase } from "@/lib/supabase";
import type { BookingUser } from "@/lib/auth/bookingAuth";
import type { Booking, Court, SportType } from "@/lib/bookings/mockBookings";
import { openingHours } from "@/lib/bookings/mockBookings";
import { calculateNtcBookingPrice, getPricelistForDate } from "@/lib/bookings/pricing";
import type { NtcPricelist } from "@/lib/bookings/pricingTypes";
import { createBratislavaIso, getBratislavaDateKey, getCourtOperatingLimitMinutes, getDurationOptions, getMinBookingDurationMinutes, type RoleBookingPolicy } from "@/lib/bookings/rolePolicy";
import {
  type AdminReservationCategory,
  DEFAULT_ADMIN_CATEGORIES,
} from "@/lib/bookings/categoryTypes";
import {
  type CalendarAccessMode,
  type CalendarItem,
  type OwnBookingCalendarItem,
  type OwnBookingDto,
  type StaffBookingCalendarItem,
  isAdminReservationBlockRow,
  isNtcTeamReservationBlockRow,
  isPrivilegedReadRole,
  mapCreatedBookingToOwnBookingDto,
  toOwnBookingCalendarItem,
  toPublicCalendarItem,
  toStaffBookingCalendarItem,
} from "@/lib/bookings/publicAvailability";

import HolographicTennisCourt from "./HolographicTennisCourt";
import NewBookingsHeader from "./NewBookingsHeader";
import NewBookingAuth from "./NewBookingAuth";
import { BookingDetailDialog, CreateBookingDialog, DeleteDialog, FullDayBlockDialog, RescheduleConfirmDialog, SeriesOverviewDialog, formatCourtDisplayName, type DetailCalendarItem } from "./NewBookingDialogs";

type Props = {
  courts: Court[];
  initialItems: CalendarItem[];
  initialAccessMode?: CalendarAccessMode | null;
  initialCategories?: AdminReservationCategory[];
  currentUser: BookingUser | null;
  rolePolicy: RoleBookingPolicy | null;
  initialWalletBalance?: number | null;
  activePricelist?: NtcPricelist;
  pricelists?: NtcPricelist[];
};
type Slot = { courtId: string; date: Date; hour: number };

type PendingTopUpContext =
  | {
    mode: "auto_book";
    userId?: string;
    savedAt: number;
    operationId: string;
    courtId: string;
    sport?: SportType;
    date: string;
    hour: number;
    duration: number;
    phone?: string;
    title?: string;
    multisportCardsCount?: 0 | 1 | 2;
    isRecurring?: boolean;
    repeatFrequency?: "daily" | "weekly" | "monthly" | "yearly";
    frequencyWeeks?: number;
    daysOfWeek?: number[];
    untilDate?: string;
    repeatWeeks?: number;
    clientPlayerName?: string;
  }
  | {
    mode: "topup_only";
    userId?: string;
    savedAt: number;
    sport?: SportType;
    date?: string;
  };

const PENDING_TOPUP_STORAGE_KEY = "ntc_pending_booking_after_topup";

function clearPendingTopUpStorage() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(PENDING_TOPUP_STORAGE_KEY);
  } catch { }
  try {
    localStorage.removeItem(PENDING_TOPUP_STORAGE_KEY);
  } catch { }
}

function savePendingTopUpContext(ctx: PendingTopUpContext) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(ctx);
  try {
    sessionStorage.setItem(PENDING_TOPUP_STORAGE_KEY, serialized);
  } catch { }
  try {
    localStorage.setItem(PENDING_TOPUP_STORAGE_KEY, serialized);
  } catch { }
}

function consumePendingTopUpContext(): PendingTopUpContext | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(PENDING_TOPUP_STORAGE_KEY);
  } catch { }
  if (!raw) {
    try {
      raw = localStorage.getItem(PENDING_TOPUP_STORAGE_KEY);
    } catch { }
  }
  clearPendingTopUpStorage();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.savedAt === "number" && Date.now() - parsed.savedAt > 25 * 60 * 1000) {
      return null;
    }
    if (parsed.mode === "auto_book" || parsed.mode === "topup_only") {
      return parsed as PendingTopUpContext;
    }
  } catch (e) {
    console.warn("Could not parse pending top-up context:", e);
  }
  return null;
}

const sports: { id: SportType; label: string }[] = [
  { id: "badminton", label: "Bedminton" },
  { id: "squash", label: "Squash" },
  { id: "tennis", label: "Tenis indoor" },
  { id: "tennis-clay", label: "Tenis antuka" },
];

const dateKey = (date: Date) => getBratislavaDateKey(date);
const SK_TIME_FMT = new Intl.DateTimeFormat("sk-SK", { timeZone: "Europe/Bratislava", hour: "2-digit", minute: "2-digit" });
const SK_COMPACT_TIME_FMT = new Intl.DateTimeFormat("sk-SK", { timeZone: "Europe/Bratislava", hour: "numeric", minute: "numeric" });
const EN_BRATISLAVA_TIME_FMT = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Bratislava", hour: "numeric", minute: "numeric", hourCycle: "h23" });
const SK_LONG_DAY_FMT = new Intl.DateTimeFormat("sk-SK", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const SK_SHORT_DAY_BADGE_FMT = new Intl.DateTimeFormat("sk-SK", { weekday: "short", day: "numeric", month: "numeric" });

const formatTime = (value: string) => SK_TIME_FMT.format(new Date(value));
const formatCompactInterval = (startVal: string, endVal: string) => {
  const s = new Date(startVal);
  const e = new Date(endVal);
  const sParts = SK_COMPACT_TIME_FMT.formatToParts(s);
  const eParts = SK_COMPACT_TIME_FMT.formatToParts(e);
  const sHour = sParts.find(p => p.type === "hour")?.value || "";
  const sMin = sParts.find(p => p.type === "minute")?.value || "00";
  const eHour = eParts.find(p => p.type === "hour")?.value || "";
  const eMin = eParts.find(p => p.type === "minute")?.value || "00";
  const sText = sMin === "00" || sMin === "0" ? sHour : `${sHour}:${sMin}`;
  const eText = eMin === "00" || eMin === "0" ? eHour : `${eHour}:${eMin}`;
  return `${sText}–${eText}`;
};

function formatHorizonDaysSk(days: number): string {
  if (days === 1) return "1 deň";
  if (days >= 2 && days <= 4) return `${days} dni`;
  return `${days} dní`;
}

const EMPTY_CALENDAR_ITEMS: CalendarItem[] = [];

// Ak polling vráti rovnaké dáta, vrátime pôvodné pole – React vtedy kalendár vôbec neprekresľuje.
function keepIfSameItems(prev: CalendarItem[], next: CalendarItem[]): CalendarItem[] {
  if (prev === next) return prev;
  if (prev.length !== next.length) return next;
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
}

function DatePicker({
  value,
  min,
  max,
  horizonDays,
  isAuthenticated,
  isAdmin,
  bookingMaxDateKey,
  onSelect,
  onClose,
}: {
  value: Date;
  min: Date;
  max: Date;
  horizonDays: number;
  isAuthenticated: boolean;
  isAdmin: boolean;
  bookingMaxDateKey?: string | null;
  onSelect: (date: Date) => void;
  onClose: () => void;
}) {
  useModalBackDismiss(true, onClose);
  const [month, setMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const firstGridDay = useMemo(() => {
    const first = new Date(month);
    const mondayOffset = (first.getDay() + 6) % 7;
    first.setDate(first.getDate() - mondayOffset);
    return first;
  }, [month]);
  const days = useMemo(() => Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstGridDay);
    day.setDate(day.getDate() + index);
    day.setHours(12, 0, 0, 0);
    return day;
  }), [firstGridDay]);
  const minMonth = new Date(min.getFullYear(), min.getMonth(), 1);
  const maxMonth = new Date(max.getFullYear(), max.getMonth(), 1);
  const canMoveBack = month > minMonth;
  const canMoveForward = month < maxMonth;

  const moveMonth = (offset: number) => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  return (
    <div className="fixed inset-0 z-[200] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Vybrať dátum kalendára">
      <button type="button" className="absolute inset-0 bg-slate-950/35 backdrop-blur-sm" onClick={onClose} aria-label="Zavrieť kalendár" />
      <div className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <button type="button" disabled={!canMoveBack} onClick={() => moveMonth(-1)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 disabled:cursor-not-allowed disabled:opacity-25" aria-label="Predchádzajúci mesiac"><ChevronLeft className="h-4 w-4" /></button>
          <strong className="text-base capitalize">{new Intl.DateTimeFormat("sk-SK", { month: "long", year: "numeric" }).format(month)}</strong>
          <button type="button" disabled={!canMoveForward} onClick={() => moveMonth(1)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 disabled:cursor-not-allowed disabled:opacity-25" aria-label="Nasledujúci mesiac"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="mb-2 grid grid-cols-7 text-center text-xs font-bold text-slate-500">{["Po", "Ut", "St", "Št", "Pi", "So", "Ne"].map((day) => <span key={day} className="py-2">{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const dayKeyStr = dateKey(day);
            const allowed = day >= min && day <= max;
            const outsideMonth = day.getMonth() !== month.getMonth();
            const selected = dayKeyStr === dateKey(value);
            const isPreviewOnlyDay =
              allowed &&
              isAuthenticated &&
              !isAdmin &&
              Boolean(bookingMaxDateKey) &&
              dayKeyStr > (bookingMaxDateKey as string);

            return (
              <button
                type="button"
                key={dayKeyStr}
                disabled={!allowed}
                onClick={() => onSelect(day)}
                title={isPreviewOnlyDay ? `Náhľad obsadenosti (rezervácia možná max. ${formatHorizonDaysSk(horizonDays)} vopred)` : undefined}
                className={`aspect-square rounded-xl text-sm font-semibold transition ${selected
                  ? "bg-slate-950 text-white shadow-md"
                  : !allowed
                    ? "cursor-not-allowed bg-slate-50/70 text-slate-300 line-through decoration-slate-300"
                    : isPreviewOnlyDay
                      ? "cursor-pointer text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      : "cursor-pointer text-slate-800 hover:bg-emerald-50 hover:text-emerald-700"
                  } ${outsideMonth && allowed && !selected ? "opacity-55" : ""}`}
                aria-label={new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(day)}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
        <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-center text-xs font-medium text-slate-500">
          {!isAuthenticated
            ? "Obsadenosť kurtov si môžete prezerať bez obmedzenia. Pre vytvorenie rezervácie sa prihláste."
            : isAdmin
              ? "Administrátorský režim — neobmedzený výber dátumu."
              : `Obsadenosť kurtov môžete prezerať vopred. Rezervácia je možná najviac ${formatHorizonDaysSk(horizonDays)} vopred.`}
        </p>
      </div>
    </div>
  );
}

function blockedLabel(courtId: string, sport: SportType, hour: number) {
  if (sport !== "tennis-clay") return null;
  if (["tennis-clay-10", "tennis-clay-11"].includes(courtId)) {
    if (hour === 7 || hour >= 17) return "Mimo prevádzky";
  }
  return null;
}

function clayError(courtId: string, sport: SportType, hour: number, duration: number) {
  if (sport !== "tennis-clay") return null;
  const end = hour + duration / 60;
  if (["tennis-clay-10", "tennis-clay-11"].includes(courtId)) {
    if (hour < 8) return "Dvorce 10 a 11 sú pred 8:00 mimo prevádzky.";
    if (end > 16.5) return "Dvorce 10 a 11 sú otvorené iba do 16:30.";
  }
  return null;
}

let lastSoundPlayTime = 0;
function playTennisHitSound() {
  if (typeof window === "undefined") return;
  const nowMs = Date.now();
  if (nowMs - lastSoundPlayTime < 3000) return; // Throttle to max once per 3s
  lastSoundPlayTime = nowMs;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    const now = ctx.currentTime;

    // 1. Tennis Racket Hit
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    oscGain.gain.setValueAtTime(1.0, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = "triangle";
    popOsc.frequency.setValueAtTime(780, now);
    popOsc.frequency.exponentialRampToValueAtTime(240, now + 0.06);
    popGain.gain.setValueAtTime(0.7, now);
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.07);
    gain.gain.setValueAtTime(0.7, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);

    // 2. Ball pop resonance
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseBuffer.length; i++) output[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 850;
    filter.Q.value = 3.5;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5, ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start();
    noise.stop(ctx.currentTime + 0.05);

    // 3. Short court applause for successful reservation
    const applauseLen = 1.2;
    const applauseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * applauseLen), ctx.sampleRate);
    const applauseData = applauseBuffer.getChannelData(0);
    for (let i = 0; i < applauseBuffer.length; i++) applauseData[i] = Math.random() * 2 - 1;

    const applauseMasterGain = ctx.createGain();
    applauseMasterGain.gain.setValueAtTime(0.001, ctx.currentTime + 0.08);
    applauseMasterGain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.25);
    applauseMasterGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08 + applauseLen);
    applauseMasterGain.connect(ctx.destination);

    // Simulate multi-claps
    const claps = 18;
    const clapBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.035), ctx.sampleRate);
    const clapData = clapBuf.getChannelData(0);
    for (let i = 0; i < clapBuf.length; i++) clapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008));

    for (let i = 0; i < claps; i++) {
      const clapTime = ctx.currentTime + 0.09 + Math.random() * (applauseLen - 0.15);
      const clapSource = ctx.createBufferSource();
      clapSource.buffer = clapBuf;

      const clapFilter = ctx.createBiquadFilter();
      clapFilter.type = "bandpass";
      clapFilter.frequency.setValueAtTime(900 + Math.random() * 1300, clapTime);
      clapFilter.Q.setValueAtTime(1.5 + Math.random() * 1.5, clapTime);

      const clapGain = ctx.createGain();
      clapGain.gain.setValueAtTime(0.25 + Math.random() * 0.35, clapTime);

      clapSource.connect(clapFilter);
      clapFilter.connect(clapGain);
      clapGain.connect(applauseMasterGain);

      clapSource.start(clapTime);
      clapSource.stop(clapTime + 0.035);
    }
  } catch (e) {
    console.error("Audio play error:", e);
  }
}

export default function NewBookingsCalendar({
  courts,
  initialItems,
  initialAccessMode,
  initialCategories,
  currentUser: initialCurrentUser,
  rolePolicy: initialRolePolicy,
  initialWalletBalance,
  activePricelist,
  pricelists,
}: Props) {
  const router = useRouter();
  const voiceHighlightTimers = useRef(new Map<string, number>());
  const [currentUser, setCurrentUser] = useState(initialCurrentUser);
  const [rolePolicy, setRolePolicy] = useState(initialRolePolicy);
  const [accessMode, setAccessMode] = useState<CalendarAccessMode | null>(() => initialAccessMode ?? null);
  const [pendingSlot, setPendingSlot] = useState<Slot | null>(null);

  useEffect(() => {
    const origBodyBg = document.body.style.backgroundColor;
    const origHtmlBg = document.documentElement.style.backgroundColor;
    document.body.style.backgroundColor = "#f4f7f5";
    document.documentElement.style.backgroundColor = "#f4f7f5";
    return () => {
      document.body.style.backgroundColor = origBodyBg;
      document.documentElement.style.backgroundColor = origHtmlBg;
    };
  }, []);

  useEffect(() => {
    setCurrentUser(initialCurrentUser);
  }, [initialCurrentUser]);

  useEffect(() => {
    setRolePolicy(initialRolePolicy);
  }, [initialRolePolicy]);

  useEffect(() => {
    if (initialAccessMode !== undefined) {
      setAccessMode(initialAccessMode);
    }
  }, [initialAccessMode]);

  // Bezpečný prechod z prihláseného do anonymného stavu alebo zo staff do restricted:
  // Okamžite odstránime súkromné / staff booking objekty a resetujeme management stavy
  useEffect(() => {
    if (!currentUser) {
      setAccessMode(null);
      setRolePolicy(null);
      setItems((prev) => {
        const hasPrivate = prev.some((i) => i.kind !== "public-occupied");
        if (!hasPrivate) return prev;
        return prev.filter((i) => i.kind === "public-occupied");
      });
      setDetail(null);
      setDeleting(null);
      setReschedulingBooking(null);
      setRescheduleSlot(null);
      setSeriesOverviewGroupId(null);
      setSlot(null);
      setNotice("");
      return;
    }

    if (!isPrivilegedReadRole(currentUser.role)) {
      setAccessMode("restricted");
      const allowNtcTeamAdminBlocks = currentUser.role === "ntc_team";
      const isAllowedForCaller = (item: CalendarItem) => {
        if (item.kind !== "staff-booking") return true;
        return (
          allowNtcTeamAdminBlocks &&
          isNtcTeamReservationBlockRow({
            adminBlockType: item.booking.adminBlockType,
            customerName: item.booking.customerName,
            title: item.booking.title,
          })
        );
      };

      setItems((prev) => {
        const hasDisallowedStaff = prev.some((i) => !isAllowedForCaller(i));
        if (!hasDisallowedStaff) return prev;
        return prev.filter(isAllowedForCaller);
      });
      setDetail((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
      setDeleting((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
      setReschedulingBooking((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
    }
  }, [currentUser]);

  const [sport, setSport] = useState<SportType>("badminton");
  const [date, setDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<"day" | "week">("day");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [items, setItems] = useState<CalendarItem[]>(() => initialItems);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(false);

  const weekDays = useMemo(() => {
    return Array.from({ length: 8 }, (_, i) => {
      const d = new Date(date);
      d.setDate(d.getDate() + i);
      d.setHours(0, 0, 0, 0);
      return d;
    });
  }, [date]);

  const weekEndDate = useMemo(() => {
    const end = new Date(date);
    end.setDate(end.getDate() + 7);
    return end;
  }, [date]);
  const [auth, setAuth] = useState<"login" | "register" | "forgot" | "reset" | null>(null);
  const [resetToken, setResetToken] = useState<string | undefined>(undefined);
  const [authInitialEmail, setAuthInitialEmail] = useState<string | undefined>(undefined);
  const [authInitialNotice, setAuthInitialNotice] = useState<string | undefined>(undefined);
  const [authInitialError, setAuthInitialError] = useState<string | undefined>(undefined);

  // Check URL query parameters for password reset token or email verification token on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get("reset_token");
      const verifyToken = urlParams.get("verify_email_token");

      if (token) {
        setResetToken(token);
        setAuth("reset");
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      } else if (verifyToken) {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
        void (async () => {
          const res = await verifyEmailWithTokenAction(verifyToken);
          if (res.success) {
            setAuthInitialEmail((res as any).email || undefined);
            setAuthInitialNotice(res.message || "Váš e-mail bol úspešne overený! Teraz sa môžete prihlásiť.");
            setAuthInitialError(undefined);
          } else {
            setAuthInitialNotice(undefined);
            setAuthInitialError(res.error || "Overovací odkaz je neplatný alebo vypršal.");
          }
          setAuth("login");
        })();
      }
    }
  }, []);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [detail, setDetail] = useState<DetailCalendarItem | null>(null);
  const [deleting, setDeleting] = useState<DetailCalendarItem | null>(null);
  const [reschedulingBooking, setReschedulingBooking] = useState<DetailCalendarItem | null>(null);
  const [rescheduleSlot, setRescheduleSlot] = useState<{ courtId: string; date: Date; hour: number } | null>(null);
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState("");
  useModalBackDismiss(Boolean(reschedulingBooking), () => {
    setReschedulingBooking(null);
    setRescheduleSlot(null);
    setRescheduleError("");
  });
  const [notice, setNotice] = useState("");
  const handledUrlRescheduleRef = useRef(false);

  // Prevzatie požiadavky na presun rezervácie (alebo skoku na dátum) zo sekcie Moje rezervácie a štatistika
  useEffect(() => {
    if (typeof window === "undefined" || handledUrlRescheduleRef.current) return;
    const urlParams = new URLSearchParams(window.location.search);
    const rescheduleId = urlParams.get("reschedule");
    const targetDateParam = urlParams.get("date");
    if (!rescheduleId && !targetDateParam) return;

    handledUrlRescheduleRef.current = true;

    if (targetDateParam && /^\d{4}-\d{2}-\d{2}$/.test(targetDateParam)) {
      const parsedDate = new Date(`${targetDateParam}T00:00:00`);
      if (!Number.isNaN(parsedDate.getTime())) {
        setDate(parsedDate);
      }
    }

    if (rescheduleId && currentUser) {
      let candidate: DetailCalendarItem | null =
        items.find(
          (item): item is DetailCalendarItem =>
            (item.kind === "own-booking" || item.kind === "staff-booking") &&
            item.booking.id === rescheduleId
        ) ?? null;

      try {
        const raw = sessionStorage.getItem("ntc_pending_reschedule_booking");
        if (raw) {
          sessionStorage.removeItem("ntc_pending_reschedule_booking");
          const parsed = JSON.parse(raw) as DetailCalendarItem;
          if (
            parsed &&
            (parsed.kind === "own-booking" || parsed.kind === "staff-booking") &&
            parsed.booking &&
            parsed.booking.id === rescheduleId &&
            parsed.booking.status !== "cancelled"
          ) {
            if (!candidate) {
              candidate = parsed;
            }
          }
        }
      } catch (e) {
        console.warn("Could not parse pending reschedule booking:", e);
      }

      if (candidate) {
        const origCourt = courts.find((c) => c.id === candidate!.booking.courtId);
        if (origCourt) {
          setSport(origCourt.sport);
        }

        const startDt = new Date(candidate.booking.start);
        if (!Number.isNaN(startDt.getTime())) {
          const bDate = new Date(startDt);
          bDate.setHours(0, 0, 0, 0);
          setDate(bDate);
        }

        const confirmedCandidate = candidate;
        setItems((prev) => {
          const exists = prev.some(
            (i) =>
              (i.kind === "own-booking" || i.kind === "staff-booking") &&
              i.booking.id === confirmedCandidate.booking.id
          );
          return exists ? prev : [...prev, confirmedCandidate];
        });

        setReschedulingBooking(confirmedCandidate);
        setNotice("Vyberte nový voľný termín v kalendári s rovnakou cenou a dĺžkou.");
      }
    }

    window.history.replaceState(window.history.state, document.title, window.location.pathname);
  }, [currentUser, courts, items]);
  const [title, setTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [categories, setCategories] = useState<AdminReservationCategory[]>(
    initialCategories && initialCategories.length > 0
      ? initialCategories
      : DEFAULT_ADMIN_CATEGORIES
  );

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) {
      setCategories(initialCategories);
    }
  }, [initialCategories]);

  const [adminBlockType, setAdminBlockType] = useState<string>("Rezervácia Admin");
  const [duration, setDuration] = useState(60);
  const [isRecurring, setIsRecurring] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState(4);
  const [frequencyWeeks, setFrequencyWeeks] = useState(1);
  const [repeatFrequency, setRepeatFrequency] = useState<"daily" | "weekly" | "monthly" | "yearly">("weekly");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1]);
  const [untilDate, setUntilDate] = useState("");
  const [seriesOverviewGroupId, setSeriesOverviewGroupId] = useState<string | null>(null);
  const [fullDayBlockOpen, setFullDayBlockOpen] = useState(false);
  const [clientPlayerName, setClientPlayerName] = useState("");
  const [multisportCardsCount, setMultisportCardsCount] = useState<0 | 1 | 2>(0);
  const [walletBalance, setWalletBalance] = useState<number | null>(initialWalletBalance ?? null);
  const [walletHighlight, setWalletHighlight] = useState(false);
  const [topUpLoading, setTopUpLoading] = useState<number | null>(null);

  const canUserMakeRecurring = useMemo(() => {
    if (!currentUser) return false;
    if (currentUser.role === "admin" || currentUser.role === "ntc_team") return true;
    return Boolean(rolePolicy?.canMakeRecurring);
  }, [currentUser, rolePolicy]);

  const reschedDurationMin = useMemo(() => {
    if (!reschedulingBooking) return 60;
    const s = new Date(reschedulingBooking.booking.start).getTime();
    const e = new Date(reschedulingBooking.booking.end).getTime();
    return Math.max(30, Math.round((e - s) / 60000));
  }, [reschedulingBooking]);

  const reschedOriginalPrice = useMemo(() => {
    if (!reschedulingBooking) return 0;
    const b = reschedulingBooking.booking;
    if (b.priceEur != null) return Number(b.priceEur);
    const isRegistered = Boolean(currentUser);
    const roleDiscount = rolePolicy?.discountEurPerHour ?? 0;
    const targetPricelist = getPricelistForDate(b.start, pricelists || (activePricelist ? [activePricelist] : undefined));
    return calculateNtcBookingPrice(
      b.courtId,
      b.start,
      reschedDurationMin,
      isRegistered,
      roleDiscount,
      b.multisportCardsCount || 0,
      targetPricelist,
      currentUser?.discountTierId
    ).totalPriceEur;
  }, [reschedulingBooking, reschedDurationMin, currentUser, rolePolicy, activePricelist, pricelists]);
  const [now, setNow] = useState(() => new Date());
  const [highlightedVoiceBookings, setHighlightedVoiceBookings] = useState<string[]>([]);
  const handledRecurringSoundGroups = useRef(new Set<string>());
  const knownBookingIds = useRef<Set<string>>(
    new Set(
      initialItems
        .filter((i): i is DetailCalendarItem => i.kind === "own-booking" || i.kind === "staff-booking")
        .map((i) => i.booking.id)
    )
  );
  const today = useMemo(() => { const value = new Date(); value.setHours(0, 0, 0, 0); return value; }, []);
  const bookingHorizonDays = rolePolicy?.bookingHorizonDays ?? 14;
  // Prezeranie obsadenosti kurtov je povolené do budúcnosti bez blokovania horizontom roly (až +3 roky)
  const viewMaxDate = useMemo(() => {
    const value = new Date(today);
    value.setFullYear(value.getFullYear() + 3);
    value.setHours(23, 59, 59, 999);
    return value;
  }, [today]);
  // Horizont pre vytvorenie / presun rezervácie podľa roly prihláseného používateľa (zhodný so serverom v Europe/Bratislava)
  const bookingMaxDateKey = useMemo(() => {
    const todayKeyStr = dateKey(now);
    const d = new Date(`${todayKeyStr}T12:00:00`);
    d.setDate(d.getDate() + bookingHorizonDays);
    return dateKey(d);
  }, [now, bookingHorizonDays]);
  const isDateBeyondBookingHorizon = useCallback(
    (targetDate: Date) => {
      if (!currentUser) return false;
      if (currentUser.role === "admin") return false;
      return dateKey(targetDate) > bookingMaxDateKey;
    },
    [currentUser, bookingMaxDateKey]
  );
  const hours = useMemo(() => Array.from({ length: openingHours.endHour - openingHours.startHour }, (_, index) => openingHours.startHour + index), []);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const adminMenuRef = useRef<HTMLDivElement>(null);
  const [sportMenuOpen, setSportMenuOpen] = useState(false);
  const sportMenuRef = useRef<HTMLDivElement>(null);
  const [isEmbeddedMobileApp, setIsEmbeddedMobileApp] = useState(false);

  useEffect(() => {
    if (
      Boolean((window as unknown as Record<string, unknown>).__NTC_MOBILE_APP) ||
      /NtcRezervacieMobileApp/i.test(window.navigator?.userAgent || "")
    ) {
      setIsEmbeddedMobileApp(true);
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (adminMenuRef.current && !adminMenuRef.current.contains(event.target as Node)) {
        setAdminMenuOpen(false);
      }
      if (sportMenuRef.current && !sportMenuRef.current.contains(event.target as Node)) {
        setSportMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSportMenuOpen(false);
      }
    };
    if (userMenuOpen || adminMenuOpen || sportMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside, { passive: true });
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [userMenuOpen, adminMenuOpen, sportMenuOpen]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice("");
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const postTopUpHandlerRef = useRef<(creditedAmount?: number | null, freshBalance?: number | null) => Promise<void>>(
    async () => { }
  );
  const paymentReturnHandledRef = useRef(false);

  // Handle return from payment gateway (CardPay / Stripe)
  useEffect(() => {
    if (typeof window === "undefined" || paymentReturnHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const walletStatus = params.get("wallet");
    const amount = params.get("amount");
    const sessionId = params.get("session_id");

    if (!sessionId && !walletStatus) return;
    paymentReturnHandledRef.current = true;

    if (sessionId) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
      reconcileWalletCheckoutAction(sessionId).then(async (res) => {
        if (res.success) {
          const walletRes = await getWalletAction();
          const freshBal = walletRes.success && walletRes.enabled ? walletRes.balanceEur : null;
          if (freshBal !== null) {
            setWalletBalance(freshBal);
          }
          setWalletHighlight(true);
          setTimeout(() => setWalletHighlight(false), 3500);
          await postTopUpHandlerRef.current(null, freshBal);
        } else {
          clearPendingTopUpStorage();
          setNotice(res.error || "Platba sa nepodarila overiť.");
        }
      });
    } else if (walletStatus === "success" || walletStatus === "pending") {
      window.history.replaceState(window.history.state, "", window.location.pathname);
      const parsedAmount = amount && !Number.isNaN(Number(amount)) && Number(amount) > 0 ? Number(amount) : null;

      if (parsedAmount !== null) {
        setWalletBalance((prev) => Math.round(((prev ?? 0) + parsedAmount) * 100) / 100);
      }

      setWalletHighlight(true);
      setTimeout(() => setWalletHighlight(false), 3500);

      void (async () => {
        const walletRes = await getWalletAction();
        const freshBal =
          walletRes.success && walletRes.enabled && walletRes.balanceEur !== null
            ? walletRes.balanceEur
            : null;
        if (freshBal !== null) {
          setWalletBalance(freshBal);
        }
        await postTopUpHandlerRef.current(parsedAmount, freshBal);
      })();

      if (walletStatus === "pending") {
        let attempts = 0;
        const maxAttempts = 10; // 10 * 30s = 5 minút

        const checkPayment = async () => {
          attempts++;
          const res = await reconcileWalletCardPayAction();
          if (res.success && res.successful > 0) {
            clearInterval(interval);
            const walletRes = await getWalletAction();
            if (walletRes.success && walletRes.enabled && walletRes.balanceEur !== null) {
              setWalletBalance(walletRes.balanceEur);
            }
          } else if (attempts >= maxAttempts) {
            clearInterval(interval);
          }
        };

        checkPayment();
        const interval = setInterval(checkPayment, 30000);
        return () => clearInterval(interval);
      }
    } else if (walletStatus === "failed" || walletStatus === "cancelled" || walletStatus === "error") {
      clearPendingTopUpStorage();
      setNotice("Platba bola zrušená alebo zlyhala.");
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  // Restore pending slot if user just registered or logged in
  useEffect(() => {
    if (typeof window === "undefined" || !currentUser) return;
    if (currentUser.role !== "admin" && !rolePolicy) return;
    try {
      const savedRaw = sessionStorage.getItem("ntc_pending_auth_slot");
      if (savedRaw) {
        sessionStorage.removeItem("ntc_pending_auth_slot");
        const saved = JSON.parse(savedRaw);
        if (saved && saved.courtId && saved.date && typeof saved.hour === "number") {
          const parsedDate = new Date(saved.date);
          if (currentUser.role !== "admin" && dateKey(parsedDate) > bookingMaxDateKey) {
            setDate(parsedDate);
            setNotice(`Tento dátum je v režime náhľadu obsadenosti. Rezerváciu môžete vytvoriť najviac ${formatHorizonDaysSk(bookingHorizonDays)} vopred.`);
            return;
          }
          setTimeout(() => {
            const start = new Date(parsedDate);
            start.setHours(saved.hour, 0, 0, 0);
            const options = getAvailableDurationOptions(saved.courtId, start, currentUser.role);
            if (!options.length) {
              setDate(parsedDate);
              setNotice(
                getMinBookingDurationMinutes(currentUser.role) >= 60
                  ? "Do najbližšej rezervácie alebo konca prevádzky nie je voľná aspoň 1 hodina."
                  : "Do najbližšej rezervácie alebo konca prevádzky nie je voľných aspoň 30 minút."
              );
              return;
            }
            setTitle("");
            setPhone(currentUser.phone || "");
            setDuration(options.includes(60) ? 60 : options[0] || 60);
            setMultisportCardsCount(0);
            setNotice("");
            setSlot({
              courtId: saved.courtId,
              date: parsedDate,
              hour: saved.hour,
            });
          }, 200);
        }
      }
    } catch (e) {
      console.warn("Could not restore slot after auth:", e);
    }
  }, [currentUser, rolePolicy, bookingMaxDateKey, bookingHorizonDays]);

  const courtColumnWidth = 82;
  const timeColumnMinWidth = 64;
  const rightSpacerWidth = 24;
  const calendarMinWidth = courtColumnWidth + hours.length * timeColumnMinWidth + rightSpacerWidth;
  const calendarColumns = `${courtColumnWidth}px minmax(${hours.length * timeColumnMinWidth}px, 1fr) ${rightSpacerWidth}px`;
  const timeColumns = `repeat(${hours.length}, minmax(${timeColumnMinWidth}px, 1fr))`;

  useEffect(() => {
    let active = true;
    if (!currentUser || currentUser.role === "admin" || currentUser.role === "ntc_team") {
      if (!currentUser) setWalletBalance(null);
      return;
    }

    // Načítame čerstvý zostatok pri štarte a overovanie TatraPay spúšťame IBA vtedy, ak existuje reálna čakajúca platba
    const initWalletAndPending = async () => {
      const result = await getWalletAction();
      if (!active || !result.success || !result.enabled) return;

      setWalletBalance((prev) => (prev === result.balanceEur ? prev : result.balanceEur));

      if (!result.hasPendingPayment) return;

      const cardPayResult = await reconcileWalletCardPayAction();
      if (!active) return;
      if (cardPayResult.success && cardPayResult.successful > 0) {
        const walletRes = await getWalletAction();
        if (active && walletRes.success && walletRes.enabled) {
          setWalletBalance(walletRes.balanceEur);
          setWalletHighlight(true);
          setTimeout(() => setWalletHighlight(false), 3500);
        }
        return;
      }

      if (active && cardPayResult.success && cardPayResult.pending > 0) {
        for (let attempt = 0; attempt < 12 && active; attempt++) {
          await new Promise((r) => setTimeout(r, 5000));
          if (!active) return;
          if (typeof document !== "undefined" && document.visibilityState !== "visible") continue;
          const nextRes = await reconcileWalletCardPayAction();
          if (!active) return;
          if (nextRes.success && nextRes.successful > 0) {
            const walletRes = await getWalletAction();
            if (active && walletRes.success && walletRes.enabled) {
              setWalletBalance(walletRes.balanceEur);
              setWalletHighlight(true);
              setTimeout(() => setWalletHighlight(false), 3500);
            }
            return;
          }
          if (nextRes.success && nextRes.failed > 0 && nextRes.pending === 0) return;
        }
      }
    };
    void initWalletAndPending();

    return () => { active = false; };
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!currentUser) {
        // Pre anonymného návštevníka voláme výhradne fetchPublicAvailabilityAction
        // Rozsah: polootvorený interval [anchorMidnight, anchorMidnight + 8d / 1d), DST-safe <= 14 dní
        const anchorMidnightMs = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();
        const start = new Date(anchorMidnightMs);
        const end = new Date(anchorMidnightMs + (viewMode === "week" ? 8 : 1) * 24 * 60 * 60 * 1000);

        const result = await fetchPublicAvailabilityAction(start.toISOString(), end.toISOString());
        if (active && result.success && result.slots) {
          const publicItems = result.slots.map(toPublicCalendarItem);
          setItems((prev) => keepIfSameItems(prev, publicItems));
        }
        if (active) setLoading(false);
        return;
      }

      // Pre prihláseného používateľa voláme role-aware fetchAuthorizedCalendarItemsAction
      // Polootvorený 14-dňový interval [-2d, +12d) pokrývajúci 1-dňový aj 8-dňový pohľad (presne <= 14 × 24h, DST-safe)
      const anchorMidnightMs = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();
      const start = new Date(anchorMidnightMs - 2 * 24 * 60 * 60 * 1000);
      const end = new Date(anchorMidnightMs + 12 * 24 * 60 * 60 * 1000);

      const result = await fetchAuthorizedCalendarItemsAction(start.toISOString(), end.toISOString());
      if (!active) return;

      if (result.success) {
        setAccessMode(result.accessMode);
        if (result.accessMode === "restricted") {
          const allowNtcTeamAdminBlocks = currentUser?.role === "ntc_team";
          const isAllowedForCaller = (item: CalendarItem) => {
            if (item.kind !== "staff-booking") return true;
            return (
              allowNtcTeamAdminBlocks &&
              isNtcTeamReservationBlockRow({
                adminBlockType: item.booking.adminBlockType,
                customerName: item.booking.customerName,
                title: item.booking.title,
              })
            );
          };

          setDetail((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
          setDeleting((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
          setReschedulingBooking((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
          const allowedItems = result.items.filter(isAllowedForCaller);
          setItems((prev) => keepIfSameItems(prev, allowedItems));
        } else {
          for (const item of result.items) {
            if (item.kind === "staff-booking") {
              knownBookingIds.current.add(item.booking.id);
            }
          }
          setItems((prev) => {
            const freshMap = new Map<string, CalendarItem>();
            for (const item of prev) {
              if (item.kind === "staff-booking") {
                freshMap.set(item.booking.id, item);
              }
            }
            for (const item of result.items) {
              if (item.kind === "staff-booking") {
                freshMap.set(item.booking.id, item);
              }
            }
            return keepIfSameItems(prev, Array.from(freshMap.values()));
          });
        }
      }
      if (active) setLoading(false);
    }
    load();
    return () => { active = false; };
  }, [date, reload, currentUser, viewMode]);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    let active = true;
    const timers = voiceHighlightTimers.current;
    const isStaffUser =
      accessMode === "staff" &&
      currentUser.role === "admin";

    // 1. Supabase Realtime WebSocket listener IBA pre administrátora (admin)
    // Pre restricted roly (user / trainer / ntc_team) sa channel vôbec nevytvára ani neprihlasuje na odber.
    const channel = isStaffUser
      ? supabase.channel("newbookings-realtime").on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, (payload) => {
        if (!active) return;

        if (currentUser && currentUser.role !== "admin") {
          getWalletAction().then((res) => {
            if (!active) return;
            if (res.success && res.enabled) {
              setWalletBalance(res.balanceEur);
            }
          });
        }

        if (payload.eventType === "INSERT") {
          const raw = payload.new as Record<string, unknown> | null;
          if (!raw || typeof raw.id !== "string") return;

          const bookingId = raw.id;
          const alreadyKnown = knownBookingIds.current.has(bookingId);
          knownBookingIds.current.add(bookingId);

          let notesObj: Record<string, unknown> = {};
          try {
            notesObj = typeof raw.notes === "string" ? JSON.parse(raw.notes) : (raw.notes && typeof raw.notes === "object" ? (raw.notes as Record<string, unknown>) : {});
          } catch { }

          const resolvedCourtId =
            (typeof notesObj.courtId === "string" && notesObj.courtId) ||
            (typeof raw.court_id === "string" && raw.court_id) ||
            (typeof raw.courtId === "string" && raw.courtId) ||
            "badminton-1";
          const startIso = typeof raw.start_at === "string" ? raw.start_at : "";
          const endIso = typeof raw.end_at === "string" ? raw.end_at : "";
          if (!startIso || !endIso) return;

          const mappedBooking: Booking = {
            id: bookingId,
            courtId: resolvedCourtId,
            title: (typeof notesObj.notes === "string" && notesObj.notes) || (typeof raw.customer_name === "string" && raw.customer_name) || "Rezervácia",
            customerName: (typeof raw.customer_name === "string" && raw.customer_name) || "Rezervácia",
            phone: typeof raw.customer_phone === "string" ? raw.customer_phone : undefined,
            start: startIso,
            end: endIso,
            status: (raw.status === "blocked" || raw.status === "cancelled" || raw.status === "pending" ? raw.status : "confirmed"),
            source: (notesObj.source === "admin" || notesObj.source === "web" ? notesObj.source : "voice-assistant"),
            user_id: typeof raw.user_id === "string" ? raw.user_id : undefined,
            userRole: "user",
            adminBlockType: typeof notesObj.adminBlockType === "string" ? notesObj.adminBlockType : undefined,
            clientPlayerName: typeof notesObj.clientPlayerName === "string" ? notesObj.clientPlayerName : undefined,
          };

          setItems((current) => {
            const filtered = current.filter((item) => (item.kind === "staff-booking" ? item.booking.id !== mappedBooking.id : true));
            return [...filtered, toStaffBookingCalendarItem(mappedBooking)];
          });

          // If booking was already handled by our own submit action, skip sound and re-animation
          if (alreadyKnown) return;

          const recurringId = typeof notesObj.recurringGroupId === "string" ? notesObj.recurringGroupId : undefined;
          if (recurringId) {
            if (!handledRecurringSoundGroups.current.has(recurringId)) {
              handledRecurringSoundGroups.current.add(recurringId);
              playTennisHitSound();
            }
          } else {
            playTennisHitSound();
          }

          // Only animate if this booking falls on the currently viewed date / week
          const bStart = new Date(startIso);
          const bKey = dateKey(bStart);
          const isVisibleNow = viewMode === "week"
            ? bKey >= dateKey(date) && bKey <= dateKey(weekEndDate)
            : bKey === dateKey(date);

          if (isVisibleNow) {
            setHighlightedVoiceBookings((current) => current.includes(bookingId) ? current : [...current, bookingId]);
            const existingTimer = timers.get(bookingId);
            if (existingTimer) window.clearTimeout(existingTimer);
            const timer = window.setTimeout(() => {
              if (!active) return;
              setHighlightedVoiceBookings((current) => current.filter((id) => id !== bookingId));
              timers.delete(bookingId);
            }, 4500);
            timers.set(bookingId, timer);
          }
        } else if (payload.eventType === "DELETE") {
          const oldRaw = payload.old as Record<string, unknown> | null;
          const oldId = typeof oldRaw?.id === "string" ? oldRaw.id : null;
          if (oldId) {
            setItems((current) => current.filter((item) => (item.kind === "staff-booking" ? item.booking.id !== oldId : true)));
          }
        } else if (payload.eventType === "UPDATE") {
          const updated = payload.new as Record<string, unknown> | null;
          const updatedId = typeof updated?.id === "string" ? updated.id : null;
          if (updatedId) {
            if (updated?.status === "cancelled") {
              setItems((current) => current.filter((item) => (item.kind === "staff-booking" ? item.booking.id !== updatedId : true)));
            } else if (updated?.status === "confirmed" || updated?.status === "blocked" || updated?.status === "pending") {
              const nextStatus = updated.status;
              setItems((current) => current.map((item) => {
                if (item.kind === "staff-booking" && item.booking.id === updatedId) {
                  return { kind: "staff-booking", booking: { ...item.booking, status: nextStatus } };
                }
                return item;
              }));
            }
          }
        }
      }).subscribe()
      : null;

    // 2. Background Polling every 20s for logged-in users via role-aware action (ONLY when tab/app is visible, no overlapping requests, no wallet loop)
    let isPollingInFlight = false;
    const pollInterval = window.setInterval(async () => {
      if (!active) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (isPollingInFlight) return;
      isPollingInFlight = true;

      try {
        const anchorMidnightMs = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();
        const start = new Date(anchorMidnightMs);
        const end = new Date(anchorMidnightMs + (viewMode === "week" ? 8 : 1) * 24 * 60 * 60 * 1000);
        const startMs = start.getTime();
        const endMs = end.getTime();

        const result = await fetchAuthorizedCalendarItemsAction(start.toISOString(), end.toISOString());
        if (!active) return;
        if (!result.success) return;

        setAccessMode(result.accessMode);

        if (result.accessMode === "restricted") {
          const allowNtcTeamAdminBlocks = currentUser?.role === "ntc_team";
          const isAllowedForCaller = (item: CalendarItem) => {
            if (item.kind !== "staff-booking") return true;
            return (
              allowNtcTeamAdminBlocks &&
              isNtcTeamReservationBlockRow({
                adminBlockType: item.booking.adminBlockType,
                customerName: item.booking.customerName,
                title: item.booking.title,
              })
            );
          };

          setDetail((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
          setDeleting((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));
          setReschedulingBooking((prev) => (prev && !isAllowedForCaller(prev) ? null : prev));

          for (const item of result.items) {
            if (item.kind === "own-booking" || (item.kind === "staff-booking" && isAllowedForCaller(item))) {
              knownBookingIds.current.add(item.booking.id);
            }
          }

          if (!active) return;
          setItems((prevItems) => {
            if (!active) return prevItems;
            // Zachováme položky mimo dotazovaného okna a nahradíme položky v okne autorizovaným výsledkom
            const outsideWindow = prevItems.filter((item) => {
              if (!isAllowedForCaller(item)) return false;
              const iStartMs = new Date(item.kind === "public-occupied" ? item.start : item.booking.start).getTime();
              const iEndMs = new Date(item.kind === "public-occupied" ? item.end : item.booking.end).getTime();
              const overlaps = iEndMs > startMs && iStartMs < endMs;
              return !overlaps;
            });
            return keepIfSameItems(prevItems, [...outsideWindow, ...result.items.filter(isAllowedForCaller)]);
          });
        } else {
          const freshStaffItems = result.items.filter(
            (item): item is StaffBookingCalendarItem => item.kind === "staff-booking"
          );
          const freshBookings = freshStaffItems.map((i) => i.booking);
          const newArrivals = freshBookings.filter(
            (fb) => !knownBookingIds.current.has(fb.id) && fb.status !== "cancelled"
          );

          for (const fb of freshBookings) {
            knownBookingIds.current.add(fb.id);
          }

          if (newArrivals.length > 0) {
            const unplayedArrivals = newArrivals.filter((b) => {
              if (b.recurringGroupId) {
                if (handledRecurringSoundGroups.current.has(b.recurringGroupId)) return false;
                handledRecurringSoundGroups.current.add(b.recurringGroupId);
              }
              return true;
            });
            if (unplayedArrivals.length > 0) {
              playTennisHitSound();
            }
            for (const nb of newArrivals) {
              const bookingId = nb.id;
              const bKey = dateKey(new Date(nb.start));
              const isVisibleNow = viewMode === "week"
                ? bKey >= dateKey(date) && bKey <= dateKey(weekEndDate)
                : bKey === dateKey(date);

              if (isVisibleNow) {
                setHighlightedVoiceBookings((current) => current.includes(bookingId) ? current : [...current, bookingId]);
                const existingTimer = timers.get(bookingId);
                if (existingTimer) window.clearTimeout(existingTimer);
                const timer = window.setTimeout(() => {
                  if (!active) return;
                  setHighlightedVoiceBookings((current) => current.filter((id) => id !== bookingId));
                  timers.delete(bookingId);
                }, 4500);
                timers.set(bookingId, timer);
              }
            }
          }

          if (!active) return;
          setItems((prevItems) => {
            if (!active) return prevItems;
            const freshMap = new Map<string, CalendarItem>();
            for (const item of prevItems) {
              if (item.kind === "staff-booking") {
                const iStartMs = new Date(item.booking.start).getTime();
                const iEndMs = new Date(item.booking.end).getTime();
                const overlaps = iEndMs > startMs && iStartMs < endMs;
                if (!overlaps) {
                  freshMap.set(item.booking.id, item);
                }
              }
            }
            for (const staffItem of freshStaffItems) {
              freshMap.set(staffItem.booking.id, staffItem);
            }
            return keepIfSameItems(prevItems, Array.from(freshMap.values()));
          });
        }
      } catch (err) {
        console.error("Authorized calendar polling error:", err);
      } finally {
        isPollingInFlight = false;
      }
    }, 20_000);

    return () => {
      active = false;
      if (channel) {
        supabase.removeChannel(channel);
      }
      window.clearInterval(pollInterval);
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      setHighlightedVoiceBookings([]);
    };
  }, [currentUser, accessMode, date, viewMode, weekEndDate]);


  // Safe background polling for anonymous visitors:
  // Every 30s, calls fetchPublicAvailabilityAction only, unmount-safe, no overlaps.
  useEffect(() => {
    if (currentUser) return;

    let active = true;
    let isFetching = false;

    const pollInterval = window.setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (isFetching) return;
      isFetching = true;

      try {
        const anchorMidnightMs = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();
        const start = new Date(anchorMidnightMs);
        const end = new Date(anchorMidnightMs + (viewMode === "week" ? 8 : 1) * 24 * 60 * 60 * 1000);

        const result = await fetchPublicAvailabilityAction(start.toISOString(), end.toISOString());
        if (active && result.success && result.slots) {
          const publicItems = result.slots.map(toPublicCalendarItem);
          setItems((prev) => keepIfSameItems(prev, publicItems));
        }
      } catch (err) {
        console.error("Anonymous polling error:", err);
      } finally {
        isFetching = false;
      }
    }, 30_000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
    };
  }, [currentUser, date, viewMode]);

  // Okamžitý jednorazový refresh kalendára (a peňaženky) pri návrate používateľa na kartu / odomknutí appky (cooldown 12 s)
  const lastVisibilityRefreshRef = useRef<number>(Date.now());
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    let active = true;

    const handleResume = () => {
      if (document.visibilityState !== "visible") return;
      const nowMs = Date.now();
      if (nowMs - lastVisibilityRefreshRef.current < 12_000) return;
      lastVisibilityRefreshRef.current = nowMs;

      setNow(new Date());
      setReload((prev) => prev + 1);

      if (currentUser && currentUser.role !== "admin" && currentUser.role !== "ntc_team") {
        getWalletAction().then((wRes) => {
          if (!active) return;
          if (wRes.success && wRes.enabled && wRes.balanceEur !== null) {
            setWalletBalance((prev) => (prev === wRes.balanceEur ? prev : wRes.balanceEur));
          }
        });
      }
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, [currentUser]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const getVisibleCourtsForDay = useCallback((dayDate: Date) => {
    let result = courts.filter((court) => court.sport === sport);
    if (sport === "tennis-clay" && [0, 6].includes(dayDate.getDay())) {
      result = result.filter((court) => ["tennis-clay-1", "tennis-clay-2"].includes(court.id));
    }
    return result;
  }, [courts, sport]);

  const visibleCourts = useMemo(() => getVisibleCourtsForDay(date), [getVisibleCourtsForDay, date]);

  // Rezervácie roztriedené podľa dňa raz pri zmene dát (namiesto filtrovania celého poľa pre každý deň pri každom renderi)
  const bookingsByDayKey = useMemo(() => {
    const sportByCourt = new Map(courts.map((court) => [court.id, court.sport]));
    const byDay = new Map<string, CalendarItem[]>();
    for (const item of items) {
      const courtId = item.kind === "public-occupied" ? item.courtId : item.booking.courtId;
      if (sportByCourt.get(courtId) !== sport) continue;
      if (item.kind !== "public-occupied" && item.booking.status === "cancelled") continue;
      const key = dateKey(new Date(item.kind === "public-occupied" ? item.start : item.booking.start));
      const bucket = byDay.get(key);
      if (bucket) bucket.push(item);
      else byDay.set(key, [item]);
    }
    return byDay;
  }, [items, courts, sport]);

  const getBookingsForDay = useCallback(
    (targetDate: Date) => bookingsByDayKey.get(dateKey(targetDate)) ?? EMPTY_CALENDAR_ITEMS,
    [bookingsByDayKey]
  );

  const bookings = useMemo(() => getBookingsForDay(date), [getBookingsForDay, date]);
  const isToday = dateKey(date) === dateKey(now);
  const currentTimePercent = useMemo(() => {
    const elapsedMinutes = (now.getHours() - openingHours.startHour) * 60 + now.getMinutes();
    const totalMinutes = (openingHours.endHour - openingHours.startHour) * 60;
    return Math.max(0, Math.min(100, elapsedMinutes / totalMinutes * 100));
  }, [now]);
  const pastPercent = useMemo(() => {
    if (!isToday) {
      return dateKey(date) < dateKey(now) ? 100 : 0;
    }
    const elapsedHours = Math.max(
      0,
      Math.min(
        openingHours.endHour - openingHours.startHour,
        now.getHours() + 1 - openingHours.startHour
      )
    );
    const totalHours = openingHours.endHour - openingHours.startHour;
    return (elapsedHours / totalHours) * 100;
  }, [now, isToday, date]);
  const currentTimeLabel = new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(now);

  const calendarScrollRef = useRef<HTMLDivElement>(null);
  const floatingHeaderContainerRef = useRef<HTMLDivElement>(null);
  const floatingHeaderScrollRef = useRef<HTMLDivElement>(null);
  const isSyncingScrollRef = useRef<"calendar" | "floating" | null>(null);
  const showFloatingHeaderRef = useRef(false);
  const timeGridRef = useRef<HTMLDivElement>(null);
  const initialScrollDoneRef = useRef(false);

  useEffect(() => {
    let rafId: number | null = null;
    const updateFloatingHeader = () => {
      rafId = null;
      const el = calendarScrollRef.current;
      const headerEl = floatingHeaderContainerRef.current;
      if (!el || !headerEl) return;
      const rect = el.getBoundingClientRect();
      const shouldShow = rect.top < -30 && rect.bottom > 130;
      if (shouldShow !== showFloatingHeaderRef.current) {
        showFloatingHeaderRef.current = shouldShow;
        if (shouldShow) {
          headerEl.style.opacity = "1";
          headerEl.style.transform = "translate3d(0, 0, 0)";
          headerEl.style.pointerEvents = "auto";
        } else {
          headerEl.style.opacity = "0";
          headerEl.style.transform = "translate3d(0, -100%, 0)";
          headerEl.style.pointerEvents = "none";
        }
      }
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateFloatingHeader);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    updateFloatingHeader();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  const scrollToCurrentTime = useCallback((smooth = false) => {
    const container = calendarScrollRef.current;
    const timeGrid = timeGridRef.current;
    if (!container || !timeGrid) return;

    const currentNow = new Date();
    const elapsedMinutes = (currentNow.getHours() - openingHours.startHour) * 60 + currentNow.getMinutes();
    const totalMinutes = (openingHours.endHour - openingHours.startHour) * 60;
    const percent = Math.max(0, Math.min(100, (elapsedMinutes / totalMinutes) * 100));

    if (percent > 0) {
      const timeGridWidth = timeGrid.offsetWidth || (hours.length * timeColumnMinWidth);
      const lineLeftPx = timeGridWidth * (percent / 100);
      const targetScroll = Math.max(0, lineLeftPx - 6);

      if (smooth) {
        container.scrollTo({ left: targetScroll, behavior: "smooth" });
        if (floatingHeaderScrollRef.current) {
          floatingHeaderScrollRef.current.scrollTo({ left: targetScroll, behavior: "smooth" });
        }
      } else {
        container.scrollLeft = targetScroll;
        if (floatingHeaderScrollRef.current) {
          floatingHeaderScrollRef.current.scrollLeft = targetScroll;
        }
      }
    }
  }, [hours.length, timeColumnMinWidth]);

  // Vykoná sa IBA JEDENKRÁT pri prvom načítaní/otvorení stránky kalendára
  useEffect(() => {
    if (initialScrollDoneRef.current) return;
    initialScrollDoneRef.current = true;

    scrollToCurrentTime(false);
    const t1 = window.setTimeout(() => scrollToCurrentTime(false), 80);
    const t2 = window.setTimeout(() => scrollToCurrentTime(false), 300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [scrollToCurrentTime]);

  const moveDate = (days: number) => {
    const next = new Date(date); next.setDate(next.getDate() + days); next.setHours(0, 0, 0, 0);
    if (next < today && currentUser?.role !== "admin") return;
    if (next > viewMaxDate) return;
    setDate(next);
  };
  const selectDate = (value: string) => {
    if (!value) return;
    const selected = new Date(`${value}T12:00:00`);
    if ((selected < today && currentUser?.role !== "admin") || selected > viewMaxDate) {
      return setNotice("Vyberte prosím platný dátum od dnešného dňa.");
    }
    setDate(selected);
    setDatePickerOpen(false);
  };

  const getAvailableDurationOptions = (courtId: string, start: Date, roleOverride?: BookingUser["role"]) => {
    const effectiveRole = roleOverride ?? currentUser?.role;
    if (effectiveRole !== "admin" && rolePolicy && !rolePolicy.isActive) return [];
    const startDayKey = dateKey(start);
    const dayItems = items.filter((item) => {
      if (item.kind === "public-occupied") {
        return (
          dateKey(new Date(item.start)) === startDayKey &&
          courts.find((court) => court.id === item.courtId)?.sport === sport
        );
      }
      return (
        item.booking.status !== "cancelled" &&
        dateKey(new Date(item.booking.start)) === startDayKey &&
        courts.find((court) => court.id === item.booking.courtId)?.sport === sport
      );
    });

    const courtItems = dayItems.filter((item) => {
      const cId = item.kind === "public-occupied" ? item.courtId : item.booking.courtId;
      return cId === courtId;
    });

    if (
      courtItems.some((item) => {
        const itemStart = new Date(item.kind === "public-occupied" ? item.start : item.booking.start);
        const itemEnd = new Date(item.kind === "public-occupied" ? item.end : item.booking.end);
        return itemStart <= start && itemEnd > start;
      })
    ) {
      return [];
    }

    const nextItem = courtItems
      .filter((item) => {
        const itemStart = new Date(item.kind === "public-occupied" ? item.start : item.booking.start);
        return itemStart >= start;
      })
      .sort((a, b) => {
        const aStart = new Date(a.kind === "public-occupied" ? a.start : a.booking.start).getTime();
        const bStart = new Date(b.kind === "public-occupied" ? b.start : b.booking.start).getTime();
        return aStart - bStart;
      })[0];

    const nextStart = nextItem
      ? new Date(nextItem.kind === "public-occupied" ? nextItem.start : nextItem.booking.start)
      : null;

    const minutesUntilNextBooking = nextStart
      ? Math.floor((nextStart.getTime() - start.getTime()) / 60000)
      : Number.POSITIVE_INFINITY;
    const maxAllowed = rolePolicy?.maxBookingDurationMinutes ?? (effectiveRole === "admin" ? 720 : 120);
    const minAllowed = getMinBookingDurationMinutes(effectiveRole);
    const availableMinutes = Math.min(
      maxAllowed,
      getCourtOperatingLimitMinutes(courtId, start),
      minutesUntilNextBooking
    );
    return getDurationOptions(availableMinutes, minAllowed);
  };

  const handleAuthSuccess = (user?: BookingUser) => {
    setAuth(null);
    if (user) {
      setCurrentUser(user);
      getWalletAction().then((res) => {
        if (res.success && typeof res.balanceEur === "number") {
          setWalletBalance(res.balanceEur);
        } else {
          setWalletBalance(0);
        }
      });

      let targetSlot = pendingSlot;
      if (!targetSlot && typeof window !== "undefined") {
        try {
          const savedRaw = sessionStorage.getItem("ntc_pending_auth_slot");
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            if (saved && saved.courtId && saved.date && typeof saved.hour === "number") {
              targetSlot = {
                courtId: saved.courtId,
                date: new Date(saved.date),
                hour: saved.hour,
              };
            }
          }
        } catch (e) {
          console.warn("Could not restore pending auth slot:", e);
        }
      }

      if (typeof window !== "undefined") {
        sessionStorage.removeItem("ntc_pending_auth_slot");
      }
      setPendingSlot(null);

      void (async () => {
        let resolvedPolicy = rolePolicy;
        try {
          const policyRes = await fetchMyRolePolicyAction();
          if (policyRes.success && policyRes.rolePolicy) {
            resolvedPolicy = policyRes.rolePolicy;
            setRolePolicy(policyRes.rolePolicy);
          }
        } catch (e) {
          console.warn("Could not load role policy after login:", e);
        }

        if (!resolvedPolicy) {
          const fallbackRole = user.role || "user";
          resolvedPolicy = {
            role: fallbackRole,
            maxBookingDurationMinutes: fallbackRole === "admin" ? 900 : fallbackRole === "ntc_team" ? 480 : 120,
            bookingHorizonDays: fallbackRole === "admin" ? 365 : fallbackRole === "ntc_team" ? 180 : 14,
            discountEurPerHour: 0,
            cancellationDeadlineHours: fallbackRole === "admin" || fallbackRole === "ntc_team" ? 0 : 24,
            isActive: true,
            canMakeRecurring: fallbackRole === "admin" || fallbackRole === "ntc_team",
          };
          setRolePolicy(resolvedPolicy);
        }

        if (targetSlot) {
          const effectiveHorizon = resolvedPolicy.bookingHorizonDays ?? 14;
          const todayKeyStr = dateKey(new Date());
          const maxD = new Date(`${todayKeyStr}T12:00:00`);
          maxD.setDate(maxD.getDate() + effectiveHorizon);
          const maxKeyStr = dateKey(maxD);

          if (user.role !== "admin" && dateKey(targetSlot.date) > maxKeyStr) {
            setDate(targetSlot.date);
            setNotice(`Tento dátum je v režime náhľadu obsadenosti. Rezerváciu môžete vytvoriť najviac ${formatHorizonDaysSk(effectiveHorizon)} vopred.`);
            router.refresh();
            return;
          }

          const slotToOpen = targetSlot;
          setTimeout(() => {
            const start = new Date(slotToOpen.date);
            start.setHours(slotToOpen.hour, 0, 0, 0);
            const options = getAvailableDurationOptions(slotToOpen.courtId, start, user.role);
            if (!options.length) {
              setDate(slotToOpen.date);
              setNotice(
                getMinBookingDurationMinutes(user.role) >= 60
                  ? "Do najbližšej rezervácie alebo konca prevádzky nie je voľná aspoň 1 hodina."
                  : "Do najbližšej rezervácie alebo konca prevádzky nie je voľných aspoň 30 minút."
              );
              return;
            }
            setTitle("");
            setPhone(user.phone || "");
            setDuration(options.includes(60) ? 60 : options[0] || 60);
            setMultisportCardsCount(0);
            setNotice("");
            setSlot(slotToOpen);
          }, 150);
          router.refresh();
          return;
        }
        router.refresh();
      })();
    } else {
      router.refresh();
    }
  };

  const openSlot = (courtId: string, hour: number, targetDate: Date = date) => {
    if (reschedulingBooking) {
      const status = getRescheduleSlotStatus(courtId, hour, targetDate);
      if (!status || !status.eligible) {
        if (status?.reason === "horizon") {
          setNotice(`Rezerváciu je možné presunúť maximálne ${formatHorizonDaysSk(bookingHorizonDays)} vopred.`);
        } else if (status?.reason === "price_mismatch") {
          setNotice(`Tento termín má inú cenu (${status.targetPrice?.toFixed(2)} €). Vyberte termín s rovnakou cenou ${reschedOriginalPrice.toFixed(2)} €.`);
        } else if (status?.reason === "occupied") {
          setNotice("Tento termín je už obsadený.");
        } else if (status?.reason === "past") {
          setNotice("Termín v minulosti nie je možné vybrať.");
        } else if (status?.reason === "current") {
          setNotice("Toto je váš pôvodný termín rezervácie.");
        } else {
          setNotice("Tento termín nie je k dispozícii pre presun.");
        }
        return;
      }
      setRescheduleSlot({ courtId, date: new Date(targetDate), hour });
      setRescheduleError("");
      return;
    }
    if (!currentUser) {
      const pending = { courtId, date: new Date(targetDate), hour };
      setPendingSlot(pending);
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(
            "ntc_pending_auth_slot",
            JSON.stringify({
              courtId,
              date: targetDate instanceof Date ? targetDate.toISOString() : new Date(targetDate).toISOString(),
              hour,
            })
          );
        } catch (e) {
          console.warn("Could not save pending auth slot:", e);
        }
      }
      return setAuth("register");
    }
    const startIso = createBratislavaIso(targetDate, hour, 0);
    const start = new Date(startIso);
    setIsRecurring(false);
    setRepeatWeeks(4);
    setFrequencyWeeks(1);
    setDaysOfWeek([start.getDay()]);
    const defaultUntil = new Date(start);
    defaultUntil.setMonth(defaultUntil.getMonth() + 3);
    setUntilDate(defaultUntil.toISOString().slice(0, 10));
    setClientPlayerName("");
    if (currentUser.role !== "admin") {
      if (rolePolicy && !rolePolicy.isActive) return setNotice("Rezervácie sú pre vašu rolu momentálne deaktivované.");
      if (start < now) return setNotice("Rezerváciu v minulosti nie je možné vytvoriť.");
      if (isDateBeyondBookingHorizon(targetDate)) {
        return setNotice(`Tento dátum je v režime náhľadu obsadenosti. Rezerváciu môžete vytvoriť najviac ${formatHorizonDaysSk(bookingHorizonDays)} vopred.`);
      }
      const options = getAvailableDurationOptions(courtId, start);
      if (!options.length) {
        return setNotice(
          getMinBookingDurationMinutes(currentUser.role) >= 60
            ? "Do najbližšej rezervácie alebo konca prevádzky nie je voľná aspoň 1 hodina."
            : "Do najbližšej rezervácie alebo konca prevádzky nie je voľných aspoň 30 minút."
        );
      }
      setTitle(""); setPhone(currentUser.phone || ""); setDuration(options.includes(60) ? 60 : options[0]); setMultisportCardsCount(0); setNotice(""); setSlot({ courtId, date: new Date(targetDate), hour });
    } else {
      const options = getAvailableDurationOptions(courtId, start);
      const defaultDuration = options.length > 0 ? (options.includes(60) ? 60 : options[0]) : 60;
      const defaultAdminType = categories.find((c) => c.name.toLowerCase() === "rezervácia admin" || c.id === "admin_reservation")?.name || categories[0]?.name || "Rezervácia Admin";
      setAdminBlockType(defaultAdminType);
      setTitle("");
      setPhone("");
      setDuration(defaultDuration);
      setMultisportCardsCount(0);
      setNotice("");
      setSlot({ courtId, date: new Date(targetDate), hour });
    }
  };
  const hasConflict = (courtId: string, start: Date, end: Date) =>
    items.some((item) => {
      if (item.kind === "public-occupied") {
        return item.courtId === courtId && start < new Date(item.end) && end > new Date(item.start);
      }
      return (
        item.booking.status !== "cancelled" &&
        item.booking.courtId === courtId &&
        start < new Date(item.booking.end) &&
        end > new Date(item.booking.start)
      );
    });

  const toCurrentAccessBookingItem = useCallback((b: Omit<Booking, "source"> & { source: string }): DetailCalendarItem => {
    if (accessMode === "staff" || (currentUser?.role === "ntc_team" && (b.adminBlockType === "NTC Tím" || b.status === "blocked"))) {
      const normalizedSource: Booking["source"] = b.source === "admin" || b.source === "voice-assistant" || b.source === "google-calendar" ? b.source : "web";
      const resolvedAdminBlockType = currentUser?.role === "ntc_team" ? "NTC Tím" : b.adminBlockType;
      return toStaffBookingCalendarItem({ ...b, source: normalizedSource, adminBlockType: resolvedAdminBlockType, user_id: currentUser?.id });
    }
    return toOwnBookingCalendarItem(mapCreatedBookingToOwnBookingDto(b));
  }, [accessMode, currentUser?.role, currentUser?.id]);

  const getRescheduleSlotStatus = useCallback((courtId: string, hour: number, targetDate: Date = date) => {
    if (!reschedulingBooking) return null;
    const reschedB = reschedulingBooking.booking;
    const targetIsToday = dateKey(targetDate) === dateKey(now);
    const isPast = targetIsToday ? hour <= now.getHours() : dateKey(targetDate) < dateKey(now);
    if (isPast) return { eligible: false, reason: "past" as const };
    if (currentUser?.role !== "admin" && dateKey(targetDate) > bookingMaxDateKey) {
      return { eligible: false, reason: "horizon" as const };
    }

    const startIso = createBratislavaIso(targetDate, hour, 0);
    const start = new Date(startIso);
    const end = new Date(start.getTime() + reschedDurationMin * 60000);

    // Check if it's the current slot of the booking itself
    if (courtId === reschedB.courtId && start.getTime() === new Date(reschedB.start).getTime()) {
      return { eligible: false, reason: "current" as const };
    }

    // Check operating limit / blocked label
    const label = blockedLabel(courtId, sport, hour);
    if (label) return { eligible: false, reason: "blocked" as const };

    // Check conflicts (ignoring the booking being rescheduled itself)
    const targetDayKey = dateKey(targetDate);
    const conflict = items.some((item) => {
      if (item.kind === "public-occupied") {
        return (
          item.courtId === courtId &&
          dateKey(new Date(item.start)) === targetDayKey &&
          start < new Date(item.end) &&
          end > new Date(item.start)
        );
      }
      return (
        item.booking.status !== "cancelled" &&
        item.booking.id !== reschedB.id &&
        item.booking.courtId === courtId &&
        dateKey(new Date(item.booking.start)) === targetDayKey &&
        start < new Date(item.booking.end) &&
        end > new Date(item.booking.start)
      );
    });
    if (conflict) return { eligible: false, reason: "occupied" as const };

    // Check operating limits of court
    const courtLimit = getCourtOperatingLimitMinutes(courtId, start);
    if (courtLimit < reschedDurationMin) return { eligible: false, reason: "closed" as const };

    if (currentUser?.role !== "admin") {
      const isRegistered = Boolean(currentUser);
      const roleDiscount = rolePolicy?.discountEurPerHour ?? 0;
      const targetPricelist = getPricelistForDate(start, pricelists || (activePricelist ? [activePricelist] : undefined));
      const calc = calculateNtcBookingPrice(
        courtId,
        start.toISOString(),
        reschedDurationMin,
        isRegistered,
        roleDiscount,
        reschedB.multisportCardsCount || 0,
        targetPricelist,
        currentUser?.discountTierId
      );
      if (currentUser?.role !== "ntc_team" && Math.abs(calc.totalPriceEur - reschedOriginalPrice) > 0.05) {
        return { eligible: false, reason: "price_mismatch" as const, targetPrice: calc.totalPriceEur };
      }
    }

    return { eligible: true };
  }, [reschedulingBooking, now, date, reschedDurationMin, blockedLabel, sport, items, currentUser, rolePolicy, reschedOriginalPrice, activePricelist, pricelists, bookingMaxDateKey]);

  const handleConfirmReschedule = async () => {
    if (!reschedulingBooking || !rescheduleSlot) return;
    const reschedB = reschedulingBooking.booking;
    setRescheduleLoading(true);
    setRescheduleError("");

    const startIso = createBratislavaIso(rescheduleSlot.date, rescheduleSlot.hour, 0);
    const start = new Date(startIso);
    const end = new Date(start.getTime() + reschedDurationMin * 60000);
    const endIso = end.toISOString();

    const res = await rescheduleBookingAction({
      bookingId: reschedB.id,
      newCourtId: rescheduleSlot.courtId,
      newStart: startIso,
      newEnd: endIso,
    });

    setRescheduleLoading(false);
    if (!res.success) {
      setRescheduleError(res.error || "Presun rezervácie sa nepodaril.");
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.kind === "own-booking" && item.booking.id === reschedB.id) {
          return {
            kind: "own-booking",
            booking: {
              ...item.booking,
              courtId: rescheduleSlot.courtId,
              start: start.toISOString(),
              end: end.toISOString(),
              isRescheduled: true,
            },
          };
        }
        if (item.kind === "staff-booking" && item.booking.id === reschedB.id) {
          return {
            kind: "staff-booking",
            booking: {
              ...item.booking,
              courtId: rescheduleSlot.courtId,
              start: start.toISOString(),
              end: end.toISOString(),
              isRescheduled: true,
            },
          };
        }
        return item;
      })
    );

    playTennisHitSound();
    const reschedId = reschedB.id;
    const timers = voiceHighlightTimers.current;
    setHighlightedVoiceBookings((curr) => curr.includes(reschedId) ? curr : [...curr, reschedId]);
    const existingTimer = timers.get(reschedId);
    if (existingTimer) window.clearTimeout(existingTimer);
    const highlightTimer = window.setTimeout(() => {
      setHighlightedVoiceBookings((curr) => curr.filter((id) => id !== reschedId));
      timers.delete(reschedId);
    }, 4500);
    timers.set(reschedId, highlightTimer);

    setNotice("Rezervácia bola úspešne presunutá na nový termín.");
    setRescheduleSlot(null);
    setReschedulingBooking(null);
    setRescheduleError("");
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!slot || !currentUser) return;
    const validation = clayError(slot.courtId, sport, slot.hour, duration); if (validation) return setNotice(validation);
    const startIso = createBratislavaIso(slot.date, slot.hour, 0);
    const start = new Date(startIso);
    const end = new Date(start.getTime() + duration * 60000);
    const endIso = end.toISOString();
    if (hasConflict(slot.courtId, start, end)) return setNotice("Vybraný kurt je v tomto čase obsadený.");

    setLoading(true);
    const isNtcTeam = currentUser.role === "ntc_team";
    const effectiveBlockType = currentUser.role === "admin"
      ? (adminBlockType || categories[0]?.name || "Rezervácia Admin")
      : (isNtcTeam ? "NTC Tím" : undefined);
    const isMaintenanceBlock = currentUser.role === "admin" && effectiveBlockType === "Údržba kurtov";
    const customNote = title.trim();
    const effectivePlayerName = isMaintenanceBlock ? "" : clientPlayerName.trim();

    if (isRecurring && canUserMakeRecurring) {
      const result = await createRecurringBookingAction({
        courtId: slot.courtId,
        title: customNote || (currentUser.role === "admin" ? (effectiveBlockType || "Rezervácia Admin") : (isNtcTeam ? "NTC Tím" : (sports.find((item) => item.id === sport)?.label || "Rezervácia"))),
        customerName: effectivePlayerName || (currentUser.role === "admin" ? (effectiveBlockType || "Rezervácia Admin") : (isNtcTeam ? "NTC Tím" : currentUser.name)),
        phone: phone || undefined,
        start: startIso,
        end: endIso,
        repeatFrequency,
        frequencyWeeks,
        daysOfWeek,
        untilDate: untilDate || undefined,
        repeatWeeks,
        adminBlockType: currentUser.role === "admin" ? effectiveBlockType : (isNtcTeam ? "NTC Tím" : undefined),
        clientPlayerName: effectivePlayerName || undefined,
      });

      setLoading(false);
      if (!result.success || !result.bookings?.length) {
        return setNotice(result.error || "Opakovanú rezerváciu sa nepodarilo vytvoriť.");
      }

      const newBookings = result.bookings;
      for (const nb of newBookings) {
        knownBookingIds.current.add(nb.id);
      }
      setItems((current) => [...current, ...newBookings.map(toCurrentAccessBookingItem)]);
      setSlot(null);
      setIsRecurring(false);
      setRepeatFrequency("weekly");
      setClientPlayerName("");

      const createdGroupId = newBookings[0]?.recurringGroupId;
      if (createdGroupId) {
        handledRecurringSoundGroups.current.add(createdGroupId);
        setSeriesOverviewGroupId(createdGroupId);
      }

      playTennisHitSound();

      // Trigger magnify-drop animation ONLY on the booking visible on the current screen
      const visibleBooking = newBookings.find((b) => {
        const bKey = dateKey(new Date(b.start));
        if (viewMode === "week") {
          return bKey >= dateKey(date) && bKey <= dateKey(weekEndDate);
        }
        return bKey === dateKey(date);
      }) || newBookings[0];

      if (visibleBooking) {
        const vId = visibleBooking.id;
        const timers = voiceHighlightTimers.current;
        setHighlightedVoiceBookings((current) => current.includes(vId) ? current : [...current, vId]);
        const existingTimer = timers.get(vId);
        if (existingTimer) window.clearTimeout(existingTimer);
        const timer = window.setTimeout(() => {
          setHighlightedVoiceBookings((current) => current.filter((id) => id !== vId));
          timers.delete(vId);
        }, 4500);
        timers.set(vId, timer);
      }

      if (result.skippedDates && result.skippedDates.length > 0) {
        setNotice(
          `Vytvorených ${result.createdCount} z ${result.totalRequested} rezervácií. Preskočené termíny kvôli obsadenosti: ${result.skippedDates.join(", ")}.`
        );
      } else {
        setNotice(`Úspešne vytvorená opakovaná séria (${result.createdCount} termínov).`);
      }
      return;
    }

    const result = await createBookingAction({
      courtId: slot.courtId,
      title: currentUser.role === "admin"
        ? (customNote || effectiveBlockType || "Rezervácia Admin")
        : (customNote || (isNtcTeam ? "NTC Tím" : (sports.find((item) => item.id === sport)?.label || "Rezervácia"))),
      customerName: effectivePlayerName || (currentUser.role === "admin" ? (effectiveBlockType || "Rezervácia Admin") : (isNtcTeam ? "NTC Tím" : currentUser.name)),
      phone: phone || undefined,
      start: startIso,
      end: endIso,
      status: currentUser.role === "admin" || isNtcTeam ? "blocked" : "confirmed",
      source: currentUser.role === "admin" || isNtcTeam ? "admin" : "web",
      operationId: crypto.randomUUID(),
      multisportCardsCount: isNtcTeam ? 0 : multisportCardsCount,
      adminBlockType: currentUser.role === "admin" ? effectiveBlockType : (isNtcTeam ? "NTC Tím" : undefined),
      clientPlayerName: effectivePlayerName || undefined,
    });
    setLoading(false);
    if (!result.success || !result.booking) return setNotice(result.error || "Rezerváciu sa nepodarilo vytvoriť.");
    if (result.wallet && currentUser.role !== "admin" && !isNtcTeam) setWalletBalance(result.wallet.balanceEur);
    const newBooking: Booking = {
      ...result.booking,
      adminBlockType: currentUser.role === "admin" ? effectiveBlockType : (isNtcTeam ? "NTC Tím" : undefined),
      clientPlayerName: effectivePlayerName || undefined,
    };
    knownBookingIds.current.add(newBooking.id);
    playTennisHitSound();
    setItems((current) => [...current, toCurrentAccessBookingItem(newBooking)]);
    // Trigger highlight animation on the new booking box for 3 seconds
    const newId = newBooking.id;
    const timers = voiceHighlightTimers.current;
    setHighlightedVoiceBookings((current) => current.includes(newId) ? current : [...current, newId]);
    const existingTimer = timers.get(newId);
    if (existingTimer) window.clearTimeout(existingTimer);
    const highlightTimer = window.setTimeout(() => {
      setHighlightedVoiceBookings((current) => current.filter((id) => id !== newId));
      timers.delete(newId);
    }, 4500);
    timers.set(newId, highlightTimer);
    setSlot(null);
    setIsRecurring(false);
    setClientPlayerName("");
    setNotice(
      result.wallet && result.wallet.chargedEur > 0
        ? `Rezervácia bola vytvorená. Odpočítané: ${result.wallet.chargedEur.toFixed(2)} €.`
        : (currentUser.role === "admin"
          ? `Kurt bol úspešne zablokovaný (${effectiveBlockType}).`
          : (isNtcTeam ? "Rezervácia NTC Tím bola úspešne vytvorená." : "Rezervácia bola úspešne vytvorená."))
    );
  };

  const remove = async (deleteEntireSeries = false, explicitTargetItem?: DetailCalendarItem | null) => {
    const targetItem = explicitTargetItem !== undefined ? explicitTargetItem : deleting;
    if (!targetItem) return;
    const delBooking = targetItem.booking;
    const isSelf = targetItem.kind === "own-booking" || (targetItem.kind === "staff-booking" && currentUser?.id === targetItem.booking.user_id);
    setLoading(true);
    const result = await deleteBookingAction(delBooking.id, deleteEntireSeries);
    setLoading(false);
    if (!result.success) {
      setDeleting(null);
      return setNotice(result.error || "Rezerváciu sa nepodarilo zrušiť.");
    }
    if (result.wallet && isSelf) {
      setWalletBalance(result.wallet.balanceEur);
    }
    if (deleteEntireSeries && delBooking.recurringGroupId) {
      const rawCancelledIds = (result as { cancelledIds?: string[] }).cancelledIds;
      const cancelledIdSet = Array.isArray(rawCancelledIds) ? new Set(rawCancelledIds) : null;
      const wipeEntireGroup = Boolean((result as { cancelledEntireGroup?: boolean }).cancelledEntireGroup);
      setItems((current) =>
        current.filter((item) => {
          if (item.kind === "public-occupied") return true;
          const b = item.booking;
          if (cancelledIdSet && cancelledIdSet.has(b.id)) return false;
          if (wipeEntireGroup && b.recurringGroupId === delBooking.recurringGroupId) return false;
          return true;
        })
      );
    } else {
      setItems((current) =>
        current.filter((item) => (item.kind !== "public-occupied" ? item.booking.id !== delBooking.id : true))
      );
    }
    setDeleting(null);
    setDetail(null);
    if (deleteEntireSeries) {
      setNotice(`Celá séria (${result.deletedCount || 1} termínov) bola úspešne zrušená.`);
    } else if (result.wallet && result.wallet.refunded) {
      setNotice(
        isSelf
          ? `Rezervácia bola zrušená. Vrátené do peňaženky: ${result.wallet.refundedEur.toFixed(2)} €.`
          : `Rezervácia bola zrušená. Zákazníkovi (${delBooking.customerName || "používateľ"}) bol vrátený kredit: ${result.wallet.refundedEur.toFixed(2)} €.`
      );
    } else {
      setNotice("Rezervácia bola zrušená.");
    }
  };
  const executeAutoBookContext = useCallback(
    async (ctx: Extract<PendingTopUpContext, { mode: "auto_book" }>) => {
      if (!currentUser) return;
      if (ctx.userId && ctx.userId !== currentUser.id) return;

      const origCourt = courts.find((c) => c.id === ctx.courtId);
      const targetSport: SportType = origCourt?.sport || ctx.sport || "badminton";
      setSport(targetSport);

      const parsedDate = new Date(ctx.date);
      if (!Number.isNaN(parsedDate.getTime())) {
        const d0 = new Date(parsedDate);
        d0.setHours(0, 0, 0, 0);
        setDate(d0);
      }

      setSlot(null);
      setLoading(true);
      setNotice("Váš kredit bol dobitý, automaticky dokončujem rezerváciu...");

      const effectiveDuration = ctx.duration || 60;
      const startIso = createBratislavaIso(parsedDate, ctx.hour, 0);
      const start = new Date(startIso);
      const end = new Date(start.getTime() + effectiveDuration * 60000);
      const endIso = end.toISOString();
      const sportLabel = sports.find((s) => s.id === targetSport)?.label || "Rezervácia";
      const customNote = (ctx.title || "").trim();
      const effectivePlayerName = (ctx.clientPlayerName || "").trim();

      if (ctx.isRecurring && canUserMakeRecurring) {
        const recRes = await createRecurringBookingAction({
          courtId: ctx.courtId,
          title: customNote || sportLabel,
          customerName: effectivePlayerName || currentUser.name,
          phone: ctx.phone || undefined,
          start: startIso,
          end: endIso,
          repeatFrequency: ctx.repeatFrequency || "weekly",
          frequencyWeeks: ctx.frequencyWeeks || 1,
          daysOfWeek: ctx.daysOfWeek && ctx.daysOfWeek.length > 0 ? ctx.daysOfWeek : [start.getDay()],
          untilDate: ctx.untilDate || undefined,
          repeatWeeks: ctx.repeatWeeks || 4,
          clientPlayerName: effectivePlayerName || undefined,
        });
        setLoading(false);
        const freshW = await getWalletAction();
        if (freshW.success && freshW.enabled && freshW.balanceEur !== null) {
          setWalletBalance(freshW.balanceEur);
        }
        if (!recRes.success || !recRes.bookings?.length) {
          setNotice(
            `Váš kredit bol úspešne navýšený, ale opakovanú rezerváciu sa nepodarilo dokončiť: ${recRes.error || "skúste prosím vybrať termín znova"
            }.`
          );
          return;
        }
        for (const nb of recRes.bookings) {
          knownBookingIds.current.add(nb.id);
        }
        setItems((current) => [...current, ...recRes.bookings!.map(toCurrentAccessBookingItem)]);
        playTennisHitSound();
        setNotice(`Váš kredit bol dobitý a opakovaná séria (${recRes.createdCount} termínov) bola automaticky vytvorená!`);
        return;
      }

      const result = await createBookingAction({
        courtId: ctx.courtId,
        title: customNote || sportLabel,
        customerName: effectivePlayerName || currentUser.name,
        phone: ctx.phone || undefined,
        start: startIso,
        end: endIso,
        status: "confirmed",
        source: "web",
        operationId: ctx.operationId || crypto.randomUUID(),
        multisportCardsCount: ctx.multisportCardsCount || 0,
        clientPlayerName: effectivePlayerName || undefined,
      });

      setLoading(false);

      if (!result.success || !result.booking) {
        const freshW = await getWalletAction();
        if (freshW.success && freshW.enabled && freshW.balanceEur !== null) {
          setWalletBalance(freshW.balanceEur);
        }
        setNotice(
          `Váš kredit bol úspešne navýšený, ale vybraný termín sa medzitým nepodarilo rezervovať (${result.error || "skúste vybrať iný voľný termín"
          }).`
        );
        return;
      }

      if (result.wallet) {
        setWalletBalance(result.wallet.balanceEur);
      } else {
        const freshW = await getWalletAction();
        if (freshW.success && freshW.enabled && freshW.balanceEur !== null) {
          setWalletBalance(freshW.balanceEur);
        }
      }

      const createdBooking: Booking = {
        ...result.booking,
        clientPlayerName: effectivePlayerName || undefined,
      };
      knownBookingIds.current.add(createdBooking.id);
      playTennisHitSound();
      setItems((current) => {
        const exists = current.some(
          (i) => i.kind !== "public-occupied" && i.booking.id === createdBooking.id
        );
        return exists ? current : [...current, toCurrentAccessBookingItem(createdBooking)];
      });

      const newId = createdBooking.id;
      const timers = voiceHighlightTimers.current;
      setHighlightedVoiceBookings((current) => (current.includes(newId) ? current : [...current, newId]));
      const existingTimer = timers.get(newId);
      if (existingTimer) window.clearTimeout(existingTimer);
      const highlightTimer = window.setTimeout(() => {
        setHighlightedVoiceBookings((current) => current.filter((id) => id !== newId));
        timers.delete(newId);
      }, 4500);
      timers.set(newId, highlightTimer);

      setNotice(
        result.wallet && result.wallet.chargedEur > 0
          ? `Váš kredit bol dobitý a rezervácia bola automaticky vytvorená! (Odpočítané: ${result.wallet.chargedEur.toFixed(2)} €)`
          : "Váš kredit bol dobitý a rezervácia bola automaticky vytvorená!"
      );
    },
    [canUserMakeRecurring, courts, currentUser, playTennisHitSound, toCurrentAccessBookingItem]
  );

  postTopUpHandlerRef.current = async (creditedAmount?: number | null, freshBalance?: number | null) => {
    const ctx = consumePendingTopUpContext();
    if (ctx && ctx.mode === "auto_book" && currentUser && (!ctx.userId || ctx.userId === currentUser.id)) {
      await executeAutoBookContext(ctx);
      return;
    }

    if (ctx && ctx.mode === "topup_only") {
      if (ctx.sport) setSport(ctx.sport);
      if (ctx.date) {
        const parsedDate = new Date(ctx.date);
        if (!Number.isNaN(parsedDate.getTime())) {
          const d0 = new Date(parsedDate);
          d0.setHours(0, 0, 0, 0);
          setDate(d0);
        }
      }
    }

    setSlot(null);
    if (creditedAmount !== null && creditedAmount !== undefined && freshBalance !== null && freshBalance !== undefined) {
      setNotice(
        `Váš kredit bol úspešne navýšený o ${creditedAmount.toFixed(2)} € (aktuálny zostatok: ${freshBalance.toFixed(2)} €).`
      );
    } else if (creditedAmount !== null && creditedAmount !== undefined) {
      setNotice(`Váš kredit bol úspešne navýšený o ${creditedAmount.toFixed(2)} €.`);
    } else if (freshBalance !== null && freshBalance !== undefined) {
      setNotice(`Váš kredit bol úspešne navýšený (aktuálny zostatok: ${freshBalance.toFixed(2)} €).`);
    } else {
      setNotice("Váš kredit bol úspešne navýšený.");
    }
  };

  const startTopUp = async (
    amountEur: number,
    provider: "stripe" | "cardpay",
    options?: { autoBook?: boolean }
  ) => {
    const shouldAutoBook = Boolean(options?.autoBook && slot && currentUser);
    setTopUpLoading(amountEur);
    setNotice("");
    const operationId = crypto.randomUUID();
    const result = provider === "cardpay"
      ? await createWalletCardPayAction(amountEur, operationId)
      : await createWalletCheckoutAction(amountEur, operationId);

    if (!result.success) {
      setTopUpLoading(null);
      setNotice(result.error || "Kredit sa nepodarilo navýšiť.");
      return;
    }

    const activeSlot = slot;
    const pendingCtx: PendingTopUpContext =
      shouldAutoBook && activeSlot
        ? {
          mode: "auto_book",
          userId: currentUser?.id,
          savedAt: Date.now(),
          operationId: crypto.randomUUID(),
          courtId: activeSlot.courtId,
          sport,
          date: activeSlot.date instanceof Date ? activeSlot.date.toISOString() : new Date(activeSlot.date).toISOString(),
          hour: activeSlot.hour,
          duration,
          phone,
          title,
          multisportCardsCount,
          isRecurring: Boolean(isRecurring && canUserMakeRecurring),
          repeatFrequency,
          frequencyWeeks,
          daysOfWeek,
          untilDate,
          repeatWeeks,
          clientPlayerName,
        }
        : {
          mode: "topup_only",
          userId: currentUser?.id,
          savedAt: Date.now(),
          sport,
          date: activeSlot
            ? (activeSlot.date instanceof Date ? activeSlot.date.toISOString() : new Date(activeSlot.date).toISOString())
            : date.toISOString(),
        };

    if ("url" in result && (result as any).url) {
      savePendingTopUpContext(pendingCtx);
      window.location.replace((result as any).url);
      return;
    }

    const newBal = "balanceEur" in result && result.balanceEur !== undefined && result.balanceEur !== null
      ? result.balanceEur
      : Math.round(((walletBalance ?? 0) + amountEur) * 100) / 100;

    setWalletBalance(newBal);
    setTopUpLoading(null);
    setWalletHighlight(true);
    setTimeout(() => setWalletHighlight(false), 3500);

    if (pendingCtx.mode === "auto_book") {
      await executeAutoBookContext(pendingCtx);
      return;
    }

    setSlot(null);
    setNotice(
      `Váš kredit bol úspešne navýšený o ${amountEur.toFixed(2)} € (aktuálny zostatok: ${newBal.toFixed(2)} €).`
    );

    getWalletAction().then((fresh) => {
      if (fresh.success && fresh.enabled && fresh.balanceEur !== null) {
        setWalletBalance(fresh.balanceEur);
      }
    });
  };

  const getBratislavaMinutes = (dateStr: string) => {
    const parts = EN_BRATISLAVA_TIME_FMT.formatToParts(new Date(dateStr));
    const h = Number(parts.find((p) => p.type === "hour")?.value || 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value || 0);
    return h * 60 + m;
  };

  const position = (item: { start: string; end: string }) => {
    const startM = getBratislavaMinutes(item.start);
    const endM = getBratislavaMinutes(item.end);
    const total = (openingHours.endHour - openingHours.startHour) * 60;
    const offset = startM - openingHours.startHour * 60;
    const duration = Math.max(0, endM - startM);
    return { left: `${(offset / total) * 100}%`, width: `${(duration / total) * 100}%` };
  };

  const renderDaySection = (dayDate: Date, isFirstDay: boolean, showDayHeader: boolean) => {
    const dayKeyStr = dateKey(dayDate);
    const nowKeyStr = dateKey(now);
    const dayIsToday = dayKeyStr === nowKeyStr;
    const dayIsPastDay = dayKeyStr < nowKeyStr;
    const dayIsBeyondHorizon = isDateBeyondBookingHorizon(dayDate);
    const dayBookings = getBookingsForDay(dayDate);
    const dayCourts = getVisibleCourtsForDay(dayDate);
    const dayPastPercent = !dayIsToday
      ? (dayIsPastDay ? 100 : 0)
      : Math.max(
        0,
        Math.min(
          100,
          ((now.getHours() + 1 - openingHours.startHour) / (openingHours.endHour - openingHours.startHour)) * 100
        )
      );

    return (
      <div key={dayKeyStr} className="w-full">
        {showDayHeader && (
          <div className="border-y-2 border-slate-300 bg-gradient-to-r from-slate-800 via-slate-850 to-slate-900 shadow-xs">
            <div className="sticky left-0 z-30 flex items-center justify-between px-3 sm:px-4 py-2 text-white w-fit min-w-[280px] max-w-full">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <CalendarDays className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold capitalize tracking-wide whitespace-nowrap">
                  {SK_LONG_DAY_FMT.format(dayDate)}
                </span>
                {dayIsToday && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-300 border border-emerald-500/40 whitespace-nowrap">
                    Dnes
                  </span>
                )}
              </div>
              <span className="ml-4 text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                {dayBookings.length} {dayBookings.length === 1 ? "rezervácia" : (dayBookings.length >= 2 && dayBookings.length <= 4 ? "rezervácie" : "rezervácií")}
              </span>
            </div>
          </div>
        )}

        <div className="grid border-b-[1.5px] border-slate-300/90 bg-[#f1f5f9]" style={{ gridTemplateColumns: calendarColumns }}>
          <div className="sticky left-0 z-20 flex flex-col items-center justify-center text-center border-r-[1.5px] border-slate-300/90 bg-[#e8eef5] px-1 py-1.5 select-none">
            <b className="text-[10px] sm:text-[11px] font-extrabold tracking-wide text-slate-600 uppercase leading-tight">
              KURT
            </b>
            <span className="mt-0.5 rounded px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-emerald-800 bg-emerald-100/90 border border-emerald-300/70 leading-tight whitespace-nowrap">
              {(() => {
                const parts = SK_SHORT_DAY_BADGE_FMT.formatToParts(dayDate);
                const wdRaw = parts.find((p) => p.type === "weekday")?.value || "";
                const wd = wdRaw.charAt(0).toUpperCase() + wdRaw.slice(1);
                const d = parts.find((p) => p.type === "day")?.value || "";
                const m = parts.find((p) => p.type === "month")?.value || "";
                return `${wd} ${d}.${m}.`;
              })()}
            </span>
          </div>
          <div ref={isFirstDay ? timeGridRef : undefined} className="relative grid" style={{ gridTemplateColumns: timeColumns }}>
            {hours.map((hour) => (
              <div key={hour} className="py-3.5 text-center text-xs font-bold text-slate-500 tracking-wide">
                {hour}:00
              </div>
            ))}
            {dayIsToday && currentTimePercent > 0 && currentTimePercent < 100 && (
              <div className="pointer-events-none absolute inset-y-0 z-20 border-l-2 border-dashed border-[#84CC16]" style={{ left: `${currentTimePercent}%` }} />
            )}
          </div>
          <div className="bg-slate-50/50" aria-hidden="true" />
        </div>

        {dayCourts.map((court) => {
          const courtHasHighlight = dayBookings.some((item) => {
            if (item.kind === "public-occupied") return false;
            return item.booking.courtId === court.id && highlightedVoiceBookings.includes(item.booking.id);
          });
          return (
            <div key={court.id} className={`grid border-b border-slate-100 py-1 ${courtHasHighlight ? "relative z-30" : ""}`} style={{ gridTemplateColumns: calendarColumns }}>
              <div className="sticky left-0 z-20 flex min-h-20 flex-col items-center justify-center text-center border-r-[1.5px] border-slate-300/90 bg-[#f8fafc] px-1.5">
                <b className="w-full text-center text-slate-900 font-bold text-[11px] sm:text-[11.5px] leading-tight tracking-tight whitespace-nowrap">{court.name}</b>
                <small className="mt-0.5 w-full text-center text-[9.5px] sm:text-[10px] text-slate-500 font-medium leading-tight tracking-tight whitespace-nowrap">{court.surface.replace(" Court", "")}</small>
              </div>
              <div className="relative grid" style={{ gridTemplateColumns: timeColumns }}>
                {hours.map((hour) => {
                  const label = blockedLabel(court.id, sport, hour);
                  const isPast = dayIsToday
                    ? hour <= now.getHours()
                    : dayIsPastDay;
                  const isBeyondHorizon = dayIsBeyondHorizon;
                  const isClayPartial16 =
                    sport === "tennis-clay" &&
                    ["tennis-clay-10", "tennis-clay-11"].includes(court.id) &&
                    hour === 16;

                  const reschedStatus = reschedulingBooking ? getRescheduleSlotStatus(court.id, hour, dayDate) : null;

                  return (
                    <div key={hour} className="p-1 h-full">
                      {label ? (
                        <div className="grid h-full min-h-[72px] cursor-not-allowed place-items-center rounded-2xl bg-amber-50/80 border border-amber-200/70 px-1 text-center text-[10px] font-bold text-amber-700 shadow-xs">
                          {label}
                        </div>
                      ) : isPast ? (
                        <div className="h-full min-h-[72px] cursor-not-allowed rounded-2xl bg-slate-100/40 border border-slate-200/40" />
                      ) : reschedulingBooking ? (
                        reschedStatus?.reason === "current" ? (
                          <div className="flex flex-col items-center justify-center h-full min-h-[72px] rounded-2xl border-2 border-slate-300 bg-slate-100/80 text-slate-500 p-1 text-center shadow-xs">
                            <span className="text-[10px] font-bold leading-tight">Pôvodný termín</span>
                          </div>
                        ) : reschedStatus?.reason === "price_mismatch" ? (
                          <div
                            className="flex flex-col items-center justify-center h-full min-h-[72px] rounded-2xl border border-slate-200/60 bg-slate-100/70 text-slate-400 p-1 text-center shadow-2xs cursor-not-allowed select-none"
                            title={`Iná cena: ${reschedStatus.targetPrice?.toFixed(2)} € (pôvodná: ${reschedOriginalPrice.toFixed(2)} €)`}
                          >
                            <span className="text-[10px] font-semibold text-slate-400">Iná cena</span>
                            <span className="text-[9.5px] font-bold text-slate-400/80">{reschedStatus.targetPrice?.toFixed(0)} €</span>
                          </div>
                        ) : reschedStatus?.eligible ? (
                          <button
                            type="button"
                            onClick={() => openSlot(court.id, hour, dayDate)}
                            className="group flex flex-col items-center justify-center h-full min-h-[72px] w-full cursor-pointer rounded-2xl border-2 border-emerald-500 bg-emerald-50/90 hover:bg-emerald-100 hover:border-emerald-600 transition-all duration-150 hover:scale-[1.02] shadow-sm p-1"
                            title={`Presunúť sem (${hour}:00, ${reschedOriginalPrice.toFixed(2)} €)`}
                          >
                            <CalendarSync className="h-4 w-4 text-emerald-600 group-hover:scale-110 transition-transform" />
                            <span className="mt-1 text-[10px] sm:text-[10.5px] font-extrabold text-emerald-800 leading-tight text-center">
                              Presunúť sem
                            </span>
                          </button>
                        ) : (
                          <div className="h-full min-h-[72px] cursor-not-allowed rounded-2xl bg-slate-100/40 border border-slate-200/40" />
                        )
                      ) : isClayPartial16 ? (
                        <div className="flex h-full min-h-[72px] w-full overflow-hidden rounded-2xl border border-slate-200/70 shadow-xs">
                          {isPast || (currentUser && getMinBookingDurationMinutes(currentUser.role) > 30) ? (
                            <div
                              className="h-full w-1/2 cursor-not-allowed bg-slate-100/40 border-r border-slate-200/50"
                              title={currentUser && getMinBookingDurationMinutes(currentUser.role) > 30 ? "Minimálna dĺžka rezervácie je 1 hodina" : undefined}
                            />
                          ) : isBeyondHorizon ? (
                            <button
                              type="button"
                              onClick={() => openSlot(court.id, hour, dayDate)}
                              className="h-full w-1/2 cursor-default bg-[#F1F5F9]/75 border-r border-slate-200/70"
                              title={`Náhľad obsadenosti — rezerváciu je možné vytvoriť najviac ${formatHorizonDaysSk(bookingHorizonDays)} vopred`}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSlot(court.id, hour, dayDate)}
                              className="group grid h-full w-1/2 cursor-pointer place-items-center bg-[#F1F5F9] border-r border-slate-200 transition-all duration-150 hover:bg-slate-200/90"
                              title="Rezervácia 16:00 – 16:30"
                            >
                              <Plus className="hidden md:block h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </button>
                          )}
                          <div
                            className="h-full w-1/2 cursor-not-allowed bg-amber-50/80 border-l border-amber-200/60"
                            title="Od 16:30 mimo prevádzky"
                          />
                        </div>
                      ) : isBeyondHorizon ? (
                        <button
                          type="button"
                          onClick={() => openSlot(court.id, hour, dayDate)}
                          className="h-full min-h-[72px] w-full cursor-default rounded-2xl bg-[#F1F5F9]/75 border border-slate-200/60 shadow-2xs"
                          title={`Náhľad obsadenosti — rezerváciu je možné vytvoriť najviac ${formatHorizonDaysSk(bookingHorizonDays)} vopred`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => openSlot(court.id, hour, dayDate)}
                          className="group grid h-full min-h-[72px] w-full cursor-pointer place-items-center rounded-2xl bg-[#F1F5F9] border border-slate-200/70 transition-all duration-150 hover:scale-[1.02] hover:bg-slate-200/90 hover:border-slate-300 shadow-xs"
                        >
                          <Plus className="hidden md:block h-4 w-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {dayIsToday && dayPastPercent > 0 && (
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 z-[2]"
                    style={{
                      width: `${dayPastPercent}%`,
                      background: "repeating-linear-gradient(135deg, rgba(148,163,184,0.18) 0px, rgba(148,163,184,0.18) 5px, rgba(241,245,249,0.3) 5px, rgba(241,245,249,0.3) 10px)",
                    }}
                  />
                )}
                <div className={`pointer-events-none absolute inset-0 ${courtHasHighlight ? "z-40" : "z-10"}`}>
                  {dayBookings.filter((item) => (item.kind === "public-occupied" ? item.courtId : item.booking.courtId) === court.id).map((item) => {
                    // 1. Vetva: anonymná / cudzia obsadenosť (kind === "public-occupied")
                    if (item.kind === "public-occupied") {
                      return (
                        <div
                          key={item.key}
                          className="absolute inset-y-0 p-1"
                          style={position(item)}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              // Explicit guard: žiadny detail ani management pre public slot
                              return;
                            }}
                            className="pointer-events-auto h-full w-full overflow-hidden rounded-2xl border px-1.5 py-1 text-center transition duration-150 flex flex-col items-center justify-center cursor-not-allowed border-slate-300 bg-[#CBD5E1] text-slate-800 font-semibold shadow-xs"
                            title="Obsadené"
                          >
                            <div className="relative z-[1] flex flex-col items-center justify-center w-full px-0.5 text-center font-sans select-none pointer-events-none text-slate-800">
                              <span className="block text-[clamp(8.5px,0.65vw,11px)] font-bold leading-tight tracking-tight whitespace-nowrap inline-flex items-center gap-1 justify-center">
                                {formatCompactInterval(item.start, item.end)}
                              </span>
                              <div className="mt-0.5 flex flex-col items-center justify-center w-full px-0.5 text-center text-[clamp(8px,0.6vw,10.5px)] font-bold leading-[1.1] tracking-tight">
                                <span className="block whitespace-nowrap max-w-full">
                                  Obsadené
                                </span>
                              </div>
                            </div>
                          </button>
                        </div>
                      );
                    }

                    // 2. Vetva: vlastná rezervácia restricted používateľa (kind === "own-booking")
                    if (item.kind === "own-booking") {
                      const ownBooking = item.booking;
                      const voiceHighlight = highlightedVoiceBookings.includes(ownBooking.id);
                      const isBeingRescheduled = reschedulingBooking?.booking.id === ownBooking.id;
                      const ownLabelText = isBeingRescheduled ? "Presúva sa..." : "Vaša rezervácia";
                      const ownBookingClasses = isBeingRescheduled
                        ? "border-2 border-dashed border-emerald-500 bg-emerald-100/90 text-emerald-950 font-bold ring-2 ring-emerald-400"
                        : "border-emerald-300 bg-[#DCFCE7] text-emerald-950 font-bold shadow-xs hover:bg-[#BBF7D0]";

                      return (
                        <div
                          key={ownBooking.id}
                          className={`absolute inset-y-0 p-1 ${voiceHighlight ? "z-50" : ""}`}
                          style={position(ownBooking)}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (reschedulingBooking) {
                                if (ownBooking.id === reschedulingBooking.booking.id) {
                                  setNotice("Túto rezerváciu práve presúvate. Vyberte zelené okienko [Presunúť sem] pre nový termín.");
                                } else {
                                  setNotice("Tento termín je už obsadený inou rezerváciou.");
                                }
                                return;
                              }
                              setDetail(item);
                            }}
                            className={`pointer-events-auto h-full w-full overflow-hidden rounded-2xl border px-1.5 py-1 text-center transition duration-150 hover:scale-[1.01] flex flex-col items-center justify-center cursor-pointer ${voiceHighlight ? "booking-magnify-drop" : ""
                              } ${ownBookingClasses}`}
                            title={`Detail: ${ownLabelText}`}
                          >
                            <div className="relative z-[1] flex flex-col items-center justify-center w-full px-0.5 text-center font-sans select-none pointer-events-none text-emerald-950">
                              <span className="block text-[clamp(8.5px,0.65vw,11px)] font-bold leading-tight tracking-tight whitespace-nowrap inline-flex items-center gap-1 justify-center">
                                {ownBooking.recurringGroupId && (
                                  <Repeat className="h-2.5 w-2.5 opacity-75 shrink-0" />
                                )}
                                {formatCompactInterval(ownBooking.start, ownBooking.end)}
                              </span>
                              <div className="mt-0.5 flex flex-col items-center justify-center w-full px-0.5 text-center text-[clamp(8px,0.6vw,10.5px)] font-bold leading-[1.1] tracking-tight">
                                {ownLabelText.split(" ").filter(Boolean).map((part, idx) => (
                                  <span key={idx} className="block whitespace-nowrap max-w-full">
                                    {part}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </button>
                        </div>
                      );
                    }

                    // 3. Vetva: privilegovaný staff pohľad (kind === "staff-booking")
                    const booking = item.booking;
                    const isAdmin = currentUser?.role === "admin";
                    const isNtcTeam = currentUser?.role === "ntc_team";
                    const own = !!currentUser && currentUser.id === booking.user_id;
                    const canManage =
                      own ||
                      isAdmin ||
                      (isNtcTeam &&
                        isNtcTeamReservationBlockRow({
                          adminBlockType: booking.adminBlockType,
                          customerName: booking.customerName,
                          title: booking.title,
                        }));
                    const voiceHighlight = highlightedVoiceBookings.includes(booking.id);
                    const isTrainer = booking.userRole === "trainer";

                    const blockType = (booking.adminBlockType || "").toLowerCase();
                    const nameLower = (booking.customerName || "").toLowerCase();
                    const titleLower = (booking.title || "").toLowerCase();
                    // 1. Prioritné priradenie podľa explicitne zvoleného typu (adminBlockType)
                    let matchedCategory: AdminReservationCategory | undefined;

                    if (blockType) {
                      matchedCategory = categories.find((cat) => {
                        const cName = cat.name.toLowerCase();
                        const cId = cat.id.toLowerCase();
                        if (blockType === cName || blockType === cId) return true;
                        if (
                          cId === "training" &&
                          (blockType === "ntc tím" || blockType === "ntc tim" || blockType === "ntc_team" || blockType === "tréningy" || blockType === "treningy")
                        ) {
                          return true;
                        }
                        return false;
                      });
                    }

                    // 2. Fallback detekcia pre staré historické záznamy bez adminBlockType
                    if (!matchedCategory) {
                      if (
                        isTrainer ||
                        nameLower === "ntc tím" ||
                        nameLower === "ntc tim" ||
                        nameLower === "tréningy" ||
                        nameLower === "treningy" ||
                        nameLower === "tréning" ||
                        titleLower.includes("tréning") ||
                        titleLower.includes("trening")
                      ) {
                        matchedCategory = categories.find((c) => c.id === "training");
                      } else if (
                        nameLower === "rezervácia admin" ||
                        nameLower === "rezervacia admin" ||
                        titleLower.includes("admin")
                      ) {
                        matchedCategory = categories.find((c) => c.id === "admin_reservation");
                      } else if (
                        nameLower.includes("údržba") ||
                        titleLower.includes("údržba") ||
                        booking.status === "blocked" ||
                        booking.source === "admin"
                      ) {
                        matchedCategory = categories.find((c) => c.id === "maintenance");
                      }
                    }

                    const isMaintenance = matchedCategory?.id === "maintenance" || (!matchedCategory && (booking.status === "blocked" || booking.source === "admin"));
                    const isAnyAdminOrBlock = Boolean(matchedCategory) || booking.source === "admin" || booking.status === "blocked";

                    let bookingClasses = "";
                    let labelText = "";
                    let slotCustomStyle: React.CSSProperties = {};

                    if (isAdmin || isNtcTeam) {
                      if (matchedCategory) {
                        // Admin blokovanie / NTC Tím (má matchedCategory): zobrazíme poznámku ak bola zadaná, inak názov kategórie
                        const rawTitle = (booking.title || "").trim();
                        const isCategoryName = categories.some(
                          (c) => c.name.toLowerCase() === rawTitle.toLowerCase() || c.id.toLowerCase() === rawTitle.toLowerCase()
                        );
                        const customNote = isCategoryName ? "" : rawTitle;

                        labelText = customNote || matchedCategory.name;
                        slotCustomStyle = {
                          backgroundColor: matchedCategory.color,
                          borderColor: matchedCategory.border,
                        };
                        bookingClasses = "text-slate-950 font-bold shadow-xs hover:brightness-95";
                      } else {
                        // Bežný klient (rezervácia z webu): admin VŽDY vidí meno klienta!
                        labelText = booking.customerName || "Rezervácia";
                        slotCustomStyle = {
                          backgroundColor: "#FFF3B0",
                          borderColor: "#EAD77B",
                        };
                        bookingClasses = "text-slate-950 font-bold shadow-xs hover:bg-[#FEECA0]";
                      }
                    } else {
                      if (isAnyAdminOrBlock) {
                        labelText = isMaintenance ? "Údržba" : "Obsadené";
                        bookingClasses = "border-slate-400 bg-slate-500 text-white font-semibold shadow-xs";
                      } else if (own) {
                        labelText = "Vaša rezervácia";
                        bookingClasses = "border-emerald-300 bg-[#DCFCE7] text-emerald-950 font-bold shadow-xs hover:bg-[#BBF7D0]";
                      } else {
                        labelText = "Obsadené";
                        bookingClasses = "border-slate-300 bg-[#CBD5E1] text-slate-800 font-semibold shadow-xs";
                      }
                    }
                    const isBeingRescheduled = reschedulingBooking?.booking.id === booking.id;
                    if (isBeingRescheduled) {
                      labelText = "Presúva sa...";
                      slotCustomStyle = {};
                      bookingClasses = "border-2 border-dashed border-emerald-500 bg-emerald-100/90 text-emerald-950 font-bold ring-2 ring-emerald-400";
                    }

                    return (
                      <div
                        key={booking.id}
                        className={`absolute inset-y-0 p-1 ${voiceHighlight ? "z-50" : ""}`}
                        style={position(booking)}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (reschedulingBooking) {
                              if (booking.id === reschedulingBooking.booking.id) {
                                setNotice("Túto rezerváciu práve presúvate. Vyberte zelené okienko [Presunúť sem] pre nový termín.");
                              } else {
                                setNotice("Tento termín je už obsadený inou rezerváciou.");
                              }
                              return;
                            }
                            if (canManage) setDetail(item);
                          }}
                          style={slotCustomStyle}
                          className={`pointer-events-auto h-full w-full overflow-hidden rounded-2xl border px-1.5 py-1 text-center transition duration-150 hover:scale-[1.01] flex flex-col items-center justify-center ${voiceHighlight ? "booking-magnify-drop" : ""
                            } ${canManage ? "cursor-pointer" : "cursor-not-allowed"} ${bookingClasses}`}
                          title={canManage ? `Detail: ${labelText}` : (isAnyAdminOrBlock ? "Údržba" : "Obsadené")}
                        >
                          {isAdmin || isNtcTeam ? (
                            booking.subSlots && booking.subSlots.length > 0 ? (
                              <div className="relative z-[1] flex h-full w-full select-none pointer-events-none divide-x-2 divide-slate-950/30 overflow-hidden">
                                {(() => {
                                  const parseTimeToMin = (tStr: string) => {
                                    const [h, m] = tStr.split(":").map(Number);
                                    return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
                                  };
                                  const bStartMin = getBratislavaMinutes(booking.start);
                                  const bEndMin = getBratislavaMinutes(booking.end);
                                  const totalMins = Math.max(1, bEndMin - bStartMin);

                                  return booking.subSlots.map((slot, sIdx) => {
                                    const sMin = parseTimeToMin(slot.from);
                                    const eMin = parseTimeToMin(slot.to);
                                    let slotDur = eMin - sMin;
                                    if (slotDur <= 0) slotDur = totalMins / booking.subSlots!.length;
                                    const widthPct = Math.max(5, Math.min(100, (slotDur / totalMins) * 100));

                                    return (
                                      <div
                                        key={sIdx}
                                        style={{ width: `${widthPct}%` }}
                                        className="flex flex-col items-center justify-center h-full px-0.5 py-0.5 text-center min-w-0 overflow-hidden leading-tight"
                                      >
                                        <span className="block text-[clamp(7.5px,0.55vw,9.5px)] font-bold text-slate-700/90 leading-tight whitespace-nowrap mb-0.5">
                                          {slot.from}–{slot.to}
                                        </span>
                                        <div className="flex flex-col items-center justify-center w-full text-[clamp(7.5px,0.6vw,10.5px)] font-extrabold text-slate-950 leading-[1.1] tracking-tight">
                                          {slot.player.split(" ").filter(Boolean).map((part, pIdx) => (
                                            <span key={pIdx} className="block whitespace-nowrap max-w-full">
                                              {part}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  });
                                })()}
                              </div>
                            ) : (
                              <div className="relative z-[1] flex flex-col items-center justify-center w-full px-0.5 text-center text-[clamp(8px,0.65vw,11px)] font-bold leading-tight select-none pointer-events-none tracking-tight">
                                {booking.recurringGroupId && (
                                  <Repeat className="h-2.5 w-2.5 mb-0.5 opacity-75 shrink-0" />
                                )}
                                {labelText.split(" ").filter(Boolean).map((part, idx) => (
                                  <span key={idx} className="block leading-[1.15] whitespace-nowrap max-w-full">
                                    {part}
                                  </span>
                                ))}
                                {Boolean(booking.multisportCardsCount && booking.multisportCardsCount > 0) && (
                                  <span className="block text-[clamp(7px,0.52vw,9px)] font-medium text-slate-600/75 leading-tight mt-0.5 tracking-tight">
                                    {booking.multisportCardsCount === 2 ? "multi 2x" : "multi"}
                                  </span>
                                )}
                              </div>
                            )
                          ) : (
                            <div className={`relative z-[1] flex flex-col items-center justify-center w-full px-0.5 text-center font-sans select-none pointer-events-none ${own ? "text-emerald-950" : (isAnyAdminOrBlock ? "text-white" : "text-slate-800")
                              }`}>
                              <span className="block text-[clamp(8.5px,0.65vw,11px)] font-bold leading-tight tracking-tight whitespace-nowrap inline-flex items-center gap-1 justify-center">
                                {booking.recurringGroupId && (
                                  <Repeat className="h-2.5 w-2.5 opacity-75 shrink-0" />
                                )}
                                {formatCompactInterval(booking.start, booking.end)}
                              </span>
                              <div className="mt-0.5 flex flex-col items-center justify-center w-full px-0.5 text-center text-[clamp(8px,0.6vw,10.5px)] font-bold leading-[1.1] tracking-tight">
                                {labelText.split(" ").filter(Boolean).map((part, idx) => (
                                  <span key={idx} className="block whitespace-nowrap max-w-full">
                                    {part}
                                  </span>
                                ))}
                                {own && Boolean(booking.multisportCardsCount && booking.multisportCardsCount > 0) && (
                                  <span className="block text-[clamp(7px,0.52vw,8.5px)] font-medium text-emerald-800/70 leading-tight mt-0.5 tracking-tight">
                                    {booking.multisportCardsCount === 2 ? "multi 2x" : "multi"}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {dayIsToday && currentTimePercent > 0 && currentTimePercent < 100 && (
                  <div className="pointer-events-none absolute inset-y-0 z-20 border-l-2 border-dashed border-[#84CC16]" style={{ left: `${currentTimePercent}%` }} />
                )}
              </div>
              <div className="bg-slate-50/20" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
      <NewBookingsHeader
        currentUser={currentUser}
        walletBalance={walletBalance}
        walletHighlight={walletHighlight}
        activeTab="calendar"
        onAuthModal={(mode) => setAuth(mode)}
        onTopUp={startTopUp}
        topUpLoading={topUpLoading}
      />
      <main className="mx-auto max-w-[1500px] px-2 py-4 sm:px-6 sm:py-7 lg:py-8">
        <div className="mx-auto mb-4 sm:mb-7 flex w-full max-w-5xl flex-col items-center px-2 text-center pt-1 sm:pt-2">
          <h1
            className="text-xl font-medium tracking-tight text-slate-800 sm:text-3xl lg:text-4xl"
            style={{ fontFamily: "var(--font-poppins), sans-serif" }}
          >
            Rezervačný systém NTC
          </h1>
        </div>
        <AnimatePresence mode="wait">
          {notice && (
            <motion.div
              key={notice}
              initial={{ opacity: 0, y: -16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98, transition: { duration: 0.35, ease: "easeInOut" } }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="relative mb-2.5 sm:mb-5 overflow-hidden rounded-xl sm:rounded-2xl border border-amber-200/90 bg-gradient-to-r from-yellow-50/95 via-amber-50/90 to-orange-50/95 p-2.5 sm:p-4 text-left shadow-[0_6px_20px_rgba(245,158,11,0.12)] backdrop-blur-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-6 w-6 sm:h-7 sm:w-7 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-900 text-xs sm:text-sm">
                    🎾
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-amber-950">{notice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice("")}
                  className="shrink-0 rounded-lg p-1 text-amber-800/70 hover:bg-amber-100 hover:text-amber-950 transition cursor-pointer"
                  aria-label="Zavrieť hlásenie"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <motion.div
                initial={{ width: "100%" }}
                animate={{ width: "0%" }}
                transition={{ duration: 5, ease: "linear" }}
                className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-orange-500/40 via-orange-400/30 to-amber-400/20"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Plávajúca prichytená hlavička s hodinami pri vertikálnom scrollovaní nadol (riadená cez ref bez React re-renderu) */}
        <div
          ref={floatingHeaderContainerRef}
          className="fixed top-0 left-0 right-0 z-40 transition-[transform,opacity] duration-150"
          style={{
            opacity: 0,
            transform: "translate3d(0, -100%, 0)",
            pointerEvents: "none",
            boxShadow: "0 4px 14px -2px rgba(15, 23, 42, 0.12)",
            willChange: "transform, opacity",
          }}
        >
          <div className="border-b border-slate-200 bg-slate-50 md:bg-slate-50/98 md:backdrop-blur-md">
            <div className="mx-auto max-w-[1500px] px-2 sm:px-6">
              <div
                ref={floatingHeaderScrollRef}
                className="overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                onScroll={(e) => {
                  if (calendarScrollRef.current && isSyncingScrollRef.current !== "calendar") {
                    isSyncingScrollRef.current = "floating";
                    calendarScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
                    isSyncingScrollRef.current = null;
                  }
                }}
              >
                <div className="w-full" style={{ minWidth: `${calendarMinWidth}px` }}>
                  <div className="grid border-b border-slate-200 bg-slate-50" style={{ gridTemplateColumns: calendarColumns }}>
                    <div className="sticky left-0 z-30 flex flex-col items-center justify-center text-center border-r border-slate-200 bg-slate-100 px-1 py-1.5 text-slate-700 shadow-[2px_0_6px_rgba(15,23,42,0.04)] select-none">
                      <b className="text-[10px] sm:text-[11px] font-extrabold tracking-wide uppercase leading-tight">
                        KURT
                      </b>
                      {viewMode === "day" && (
                        <span className="mt-0.5 rounded px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-emerald-800 bg-emerald-100/90 border border-emerald-300/70 leading-tight whitespace-nowrap shadow-2xs">
                          {(() => {
                            const parts = new Intl.DateTimeFormat("sk-SK", { weekday: "short", day: "numeric", month: "numeric" }).formatToParts(date);
                            const wdRaw = parts.find((p) => p.type === "weekday")?.value || "";
                            const wd = wdRaw.charAt(0).toUpperCase() + wdRaw.slice(1);
                            const d = parts.find((p) => p.type === "day")?.value || "";
                            const m = parts.find((p) => p.type === "month")?.value || "";
                            return `${wd} ${d}.${m}.`;
                          })()}
                        </span>
                      )}
                    </div>
                    <div className="relative grid bg-slate-50" style={{ gridTemplateColumns: timeColumns }}>
                      {hours.map((hour) => (
                        <div key={hour} className="py-2.5 text-center text-xs font-bold text-slate-600 tracking-wide">
                          {hour}:00
                        </div>
                      ))}
                      {isToday && currentTimePercent > 0 && currentTimePercent < 100 && (
                        <div className="pointer-events-none absolute inset-y-0 z-20 border-l-2 border-dashed border-[#84CC16]" style={{ left: `${currentTimePercent}%` }} />
                      )}
                    </div>
                    <div className="bg-slate-50" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Samostatná ovládacia karta nad kalendárom (tmavomodrá v mobilnej appke, svetlá vo farbách kalendára na mobilnom/desktop webe) */}
        <div
          data-ntc-controls-card="true"
          className={`relative z-30 mb-3.5 sm:mb-5 rounded-[22px] sm:rounded-3xl p-3.5 sm:p-5 ${isEmbeddedMobileApp
            ? "border border-slate-800/90 bg-gradient-to-br from-[#0B1528] via-[#0F1D36] to-[#132342] text-white shadow-[0_14px_34px_-12px_rgba(7,14,31,0.45)]"
            : "border border-slate-300/85 bg-white text-slate-900 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.10)]"
            }`}
        >
          {reschedulingBooking && (
            <div className="mb-3 sm:mb-4 rounded-xl sm:rounded-2xl border-2 border-emerald-500 bg-emerald-50/95 p-3 sm:p-4 text-slate-900 shadow-sm">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                    <CalendarSync className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                        Režim presunu rezervácie
                      </span>
                      <span className="text-xs font-bold text-emerald-950">
                        {reschedDurationMin} min.{currentUser?.role !== "admin" && currentUser?.role !== "ntc_team" ? ` | ${reschedOriginalPrice.toFixed(2)} €` : ""}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-700">
                      {currentUser?.role === "admin" || currentUser?.role === "ntc_team" ? (
                        <>Vyberte zelené okienko <b>Presunúť sem</b>. Obsadené termíny sú vyblokované.</>
                      ) : (
                        <>Vyberte zelené okienko <b>Presunúť sem</b>. Ostatné okienka s inou cenou alebo obsadené termíny sú vyblokované.</>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReschedulingBooking(null);
                    setRescheduleSlot(null);
                    setRescheduleError("");
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  <X className="h-4 w-4 text-slate-500" /> Zrušiť presun
                </button>
              </div>
            </div>
          )}

          {/* Mobilný a appkový dropdown "Vyber šport:" */}
          <div ref={sportMenuRef} data-ntc-sport-dropdown="true" className="relative md:hidden">
            <button
              type="button"
              data-ntc-sport-trigger="true"
              data-ntc-sport-menu-open={sportMenuOpen ? "true" : "false"}
              onClick={() => setSportMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={sportMenuOpen}
              className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition active:scale-[0.99] ${isEmbeddedMobileApp
                ? "border border-white/12 bg-white/[0.07]"
                : "border border-slate-200/95 bg-[#f1f5f9] hover:border-slate-300"
                }`}
            >
              <div className="min-w-0">
                <span
                  className={`block text-[10px] font-bold uppercase tracking-[0.09em] ${isEmbeddedMobileApp ? "text-slate-400" : "text-slate-500"
                    }`}
                >
                  Vyber šport:
                </span>
                <span
                  className={`mt-0.5 block truncate text-[15px] font-extrabold tracking-tight ${isEmbeddedMobileApp ? "text-white" : "text-slate-800"
                    }`}
                >
                  {sports.find((s) => s.id === sport)?.label ?? "Bedminton"}
                </span>
              </div>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${isEmbeddedMobileApp
                  ? "bg-[#84CC16]/15 text-[#84CC16] ring-1 ring-[#84CC16]/30"
                  : "bg-slate-200/85 text-slate-700 ring-1 ring-slate-300/80"
                  }`}
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${sportMenuOpen ? "rotate-180" : ""
                    }`}
                />
              </span>
            </button>

            {sportMenuOpen && (
              <div
                role="listbox"
                aria-label="Vyber šport"
                className={`absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl p-1.5 ${isEmbeddedMobileApp
                  ? "border border-slate-700/90 bg-[#0F1B33] shadow-[0_20px_48px_-10px_rgba(4,10,24,0.65)]"
                  : "border border-slate-200 bg-white shadow-[0_18px_40px_-10px_rgba(15,23,42,0.18)]"
                  }`}
              >
                <div className="flex flex-col gap-1">
                  {sports.map((item) => {
                    const origCourt = courts.find((c) => c.id === reschedulingBooking?.booking.courtId);
                    const isSportLocked = Boolean(reschedulingBooking && origCourt && item.id !== origCourt.sport);
                    const isSelected = sport === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={isSportLocked}
                        onClick={() => {
                          setSport(item.id);
                          setSportMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition ${isSelected
                          ? isEmbeddedMobileApp
                            ? "bg-[#84CC16] text-slate-950"
                            : "bg-slate-200/85 text-slate-900 ring-1 ring-slate-300/80"
                          : isSportLocked
                            ? "cursor-not-allowed text-slate-400 opacity-50"
                            : isEmbeddedMobileApp
                              ? "cursor-pointer text-slate-100 hover:bg-white/10 active:bg-white/15"
                              : "cursor-pointer text-slate-700 hover:bg-slate-100 active:bg-slate-200/70"
                          }`}
                      >
                        <span>{item.label}</span>
                        {isSelected ? (
                          <Check
                            className={`h-4 w-4 shrink-0 ${isEmbeddedMobileApp ? "text-slate-950" : "text-slate-700"
                              }`}
                          />
                        ) : isSportLocked ? (
                          <span className="text-[10px] font-semibold text-slate-400">Uzamknuté</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Desktopové prepínače športov */}
          <div className="hidden md:grid md:grid-cols-4 md:gap-2.5">
            {sports.map((item) => {
              const origCourt = courts.find((c) => c.id === reschedulingBooking?.booking.courtId);
              const isSportLocked = Boolean(reschedulingBooking && origCourt && item.id !== origCourt.sport);
              return (
                <button
                  key={item.id}
                  disabled={isSportLocked}
                  onClick={() => setSport(item.id)}
                  title={isSportLocked ? "Počas presunu rezervácie je možné vybrať iba rovnaký šport" : undefined}
                  className={`cursor-pointer rounded-xl border p-3 text-sm font-bold transition duration-200 ${sport === item.id
                    ? "border-slate-950 bg-slate-950 text-white shadow-sm"
                    : isSportLocked
                      ? "border-slate-200 bg-slate-100 text-slate-400 opacity-40 cursor-not-allowed"
                      : "border-slate-200 bg-white text-slate-600 shadow-2xs hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 hover:shadow-xs"
                    }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Navigácia dátumu a režimu zobrazenia */}
          <div className="mt-2.5 flex flex-col gap-2.5 md:mt-4 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3 md:border-t md:border-slate-100 md:pt-4">
            {/* Hero date navigator */}
            <div
              className={`flex w-full items-center justify-between gap-1 rounded-2xl p-1.5 md:order-2 md:w-auto md:flex-initial md:gap-1.5 md:rounded-full md:border-0 md:bg-slate-100/90 md:p-1 ${isEmbeddedMobileApp
                ? "border border-white/10 bg-[#070E1F]/70"
                : "border border-slate-200/95 bg-[#f1f5f9]"
                }`}
            >
              <button
                type="button"
                onClick={() => moveDate(-7)}
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 md:rounded-full md:hover:bg-white md:hover:text-slate-700 ${isEmbeddedMobileApp
                  ? "text-slate-400 hover:bg-white/10 hover:text-white"
                  : "text-slate-400 hover:bg-white hover:text-slate-700"
                  }`}
                aria-label="Predchádzajúci týždeň (-7 dní)"
                title="Predchádzajúci týždeň (-7 dní)"
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => moveDate(-1)}
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 md:rounded-full md:bg-white md:text-slate-700 md:shadow-2xs md:ring-1 md:ring-slate-200/80 md:hover:bg-slate-50 ${isEmbeddedMobileApp
                  ? "bg-white/12 text-white"
                  : "bg-white text-slate-700 shadow-2xs ring-1 ring-slate-200/80 hover:bg-slate-50"
                  }`}
                aria-label="Predchádzajúci deň"
                title="Predchádzajúci deň"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className={`flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-2 text-center text-[13px] font-extrabold tracking-tight transition md:min-w-[230px] md:flex-initial md:rounded-full md:text-sm md:text-slate-900 md:hover:bg-white/80 ${isEmbeddedMobileApp
                  ? "text-white hover:bg-white/10"
                  : "text-slate-800 hover:bg-white/85"
                  }`}
                aria-haspopup="dialog"
              >
                <CalendarDays
                  className={`h-4 w-4 shrink-0 md:text-slate-500 ${isEmbeddedMobileApp ? "text-[#84CC16]" : "text-emerald-600"
                    }`}
                />
                <span className="truncate">
                  {viewMode === "week" ? (
                    `${new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "numeric" }).format(date)} – ${new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "numeric", year: "numeric" }).format(weekEndDate)}`
                  ) : (
                    new Intl.DateTimeFormat("sk-SK", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }).format(date)
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => moveDate(1)}
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 md:rounded-full md:bg-white md:text-slate-700 md:shadow-2xs md:ring-1 md:ring-slate-200/80 md:hover:bg-slate-50 ${isEmbeddedMobileApp
                  ? "bg-white/12 text-white"
                  : "bg-white text-slate-700 shadow-2xs ring-1 ring-slate-200/80 hover:bg-slate-50"
                  }`}
                aria-label="Nasledujúci deň"
                title="Nasledujúci deň"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => moveDate(7)}
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 md:rounded-full md:hover:bg-white md:hover:text-slate-700 ${isEmbeddedMobileApp
                  ? "text-slate-400 hover:bg-white/10 hover:text-white"
                  : "text-slate-400 hover:bg-white hover:text-slate-700"
                  }`}
                aria-label="Nasledujúci týždeň (+7 dní)"
                title="Nasledujúci týždeň (+7 dní)"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 md:order-1 md:justify-start">
              <button
                onClick={() => {
                  setDate(new Date());
                  setTimeout(() => scrollToCurrentTime(true), 60);
                }}
                className={`shrink-0 cursor-pointer rounded-xl px-4 py-1.5 text-xs font-extrabold transition active:scale-95 md:rounded-full md:border-slate-200 md:bg-white md:py-2 md:text-sm md:font-bold md:text-slate-700 md:shadow-2xs md:hover:border-slate-300 md:hover:bg-slate-50 ${isEmbeddedMobileApp
                  ? "border border-[#84CC16]/40 bg-[#84CC16]/12 text-[#A3E635]"
                  : "border border-slate-200/95 bg-[#f1f5f9] text-slate-700 hover:bg-slate-200/75"
                  }`}
              >
                Dnes
              </button>
              <div
                className={`inline-flex rounded-xl p-1 md:rounded-full md:border-0 md:bg-slate-100/90 ${isEmbeddedMobileApp
                  ? "border border-white/10 bg-[#070E1F]/70"
                  : "border border-slate-200/95 bg-[#f1f5f9]"
                  }`}
              >
                <button
                  type="button"
                  onClick={() => startTransition(() => setViewMode("day"))}
                  className={`cursor-pointer rounded-lg px-3.5 py-1 text-xs font-extrabold transition md:rounded-full md:py-1.5 ${viewMode === "day"
                    ? isEmbeddedMobileApp
                      ? "bg-[#84CC16] text-slate-950 shadow-xs"
                      : "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 md:bg-slate-900 md:text-white md:ring-0"
                    : isEmbeddedMobileApp
                      ? "text-slate-300 hover:text-white"
                      : "text-slate-500 hover:text-slate-900"
                    }`}
                >
                  1 deň
                </button>
                <button
                  type="button"
                  onClick={() => {
                    startTransition(() => {
                      setViewMode("week");
                      if (dateKey(date) < dateKey(today)) {
                        setDate(new Date());
                      }
                    });
                  }}
                  className={`cursor-pointer rounded-lg px-3.5 py-1 text-xs font-extrabold transition md:rounded-full md:py-1.5 ${viewMode === "week"
                    ? isEmbeddedMobileApp
                      ? "bg-[#84CC16] text-slate-950 shadow-xs"
                      : "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80 md:bg-slate-900 md:text-white md:ring-0"
                    : isEmbeddedMobileApp
                      ? "text-slate-300 hover:text-white"
                      : "text-slate-500 hover:text-slate-900"
                    }`}
                >
                  Dnes + 7 dní
                </button>
              </div>

              {currentUser?.role === "admin" && (
                <button
                  type="button"
                  onClick={() => setFullDayBlockOpen(true)}
                  className={`md:hidden inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer shrink-0 ${
                    isEmbeddedMobileApp
                      ? "border border-white/15 bg-white/10 text-white hover:bg-white/15"
                      : "border border-slate-300 bg-slate-900 text-white shadow-2xs hover:bg-slate-800"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Akcia / deň</span>
                </button>
              )}
            </div>

            {currentUser?.role === "admin" ? (
              <div className="hidden md:flex md:order-3 items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFullDayBlockOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-900 bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
                  title="Hromadne zablokovať celý deň pre akciu v NTC"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Zablokovať deň (Akcia)</span>
                </button>
              </div>
            ) : (
              <span className="hidden md:flex md:order-3 items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
                <Clock className={`h-4 w-4 ${isDateBeyondBookingHorizon(date) ? "text-amber-500" : "text-slate-400"}`} />
                {!currentUser
                  ? "Prehľad obsadenosti"
                  : isDateBeyondBookingHorizon(date)
                    ? `Náhľad obsadenosti (rez. max. ${formatHorizonDaysSk(bookingHorizonDays)})`
                    : `Rezervácia max. ${formatHorizonDaysSk(bookingHorizonDays)}`}
              </span>
            )}
          </div>
        </div>

        {/* Samostatne orámovaná biela sekcia mriežky kalendára */}
        <section
          data-ntc-calendar-card="true"
          className="overflow-hidden rounded-[22px] sm:rounded-3xl border border-slate-300/85 bg-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.12)]"
        >
          <div
            ref={calendarScrollRef}
            className="overflow-x-auto overflow-y-hidden bg-white"
            onScroll={(e) => {
              if (floatingHeaderScrollRef.current && isSyncingScrollRef.current !== "floating") {
                isSyncingScrollRef.current = "calendar";
                floatingHeaderScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
                isSyncingScrollRef.current = null;
              }
            }}
          >
            <div className="w-full" style={{ minWidth: `${calendarMinWidth}px` }}>
              {viewMode === "day"
                ? renderDaySection(date, true, false)
                : weekDays.map((day, idx) => renderDaySection(day, idx === 0, true))}
            </div>
          </div>
        </section>
        <div className="mt-4 sm:mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs sm:text-sm font-semibold">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            {currentUser?.role === "admin" ? (
              <>
                <span className="flex items-center gap-2">
                  <i className="h-3.5 w-3.5 rounded-md border border-[#EAD77B] bg-[#FFF3B0] shadow-xs" />
                  Klient
                </span>
                {categories.map((cat) => (
                  <span key={cat.id} className="flex items-center gap-2">
                    <i
                      className="h-3.5 w-3.5 rounded-md border shadow-xs"
                      style={{
                        backgroundColor: cat.color,
                        borderColor: cat.border,
                      }}
                    />
                    {cat.name}
                  </span>
                ))}
                <Link
                  href="/dashboard/users-roles#categories"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer active:scale-95"
                  title="Upraviť farby a kategórie v nastaveniach"
                >
                  <Palette className="h-3.5 w-3.5 text-slate-500" />
                  <span>Farby & kategórie</span>
                </Link>
              </>
            ) : (
              <>
                {currentUser && (
                  <span className="flex items-center gap-2">
                    <i className="h-3.5 w-3.5 rounded-md border border-emerald-300 bg-[#DCFCE7] shadow-xs" />
                    Vaša rezervácia
                  </span>
                )}
                <span className="flex items-center gap-2">
                  <i className="h-3.5 w-3.5 rounded-md border border-slate-300 bg-[#CBD5E1] shadow-xs" />
                  Obsadené
                </span>
                {currentUser?.role === "ntc_team" && (
                  <span className="flex items-center gap-2">
                    <i className="h-3.5 w-3.5 rounded-md border border-[#FACC15] bg-[#FEF08A] shadow-xs" />
                    Rezervácia Admin
                  </span>
                )}
              </>
            )}
            {loading && <span className="text-slate-500 font-normal">Aktualizujem...</span>}
          </div>

          <div className="flex items-center sm:justify-end">
            <a
              href="https://telio.sk"
              target="_blank"
              rel="noopener noreferrer"
              className="group relative inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-3.5 py-1.5 text-xs text-slate-600 shadow-xs backdrop-blur-sm transition-all duration-300 hover:border-emerald-400 hover:bg-white hover:text-slate-900 hover:shadow-[0_4px_20px_rgba(16,185,129,0.15)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[10px] font-medium tracking-wider uppercase text-slate-400 group-hover:text-slate-500 transition-colors">
                  powered by
                </span>
                <strong className="font-extrabold tracking-tight bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 bg-clip-text text-transparent group-hover:from-emerald-500 group-hover:to-teal-500 transition-all">
                  Telio
                </strong>
              </span>
              <span className="h-3 w-[1px] bg-slate-200" />
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 group-hover:text-slate-700 transition-colors">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                AI hlasové služby 24/7
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-600" />
            </a>
          </div>
        </div>
      </main>
      {datePickerOpen && (
        <DatePicker
          value={date}
          min={today}
          max={viewMaxDate}
          horizonDays={bookingHorizonDays}
          isAuthenticated={Boolean(currentUser)}
          isAdmin={currentUser?.role === "admin"}
          bookingMaxDateKey={bookingMaxDateKey}
          onSelect={(selected) => selectDate(dateKey(selected))}
          onClose={() => setDatePickerOpen(false)}
        />
      )}
      {auth && (
        <NewBookingAuth
          mode={auth}
          resetToken={resetToken}
          initialEmail={authInitialEmail}
          initialNotice={authInitialNotice}
          initialError={authInitialError}
          onClose={() => {
            setAuth(null);
            setResetToken(undefined);
            setAuthInitialEmail(undefined);
            setAuthInitialNotice(undefined);
            setAuthInitialError(undefined);
            setPendingSlot(null);
          }}
          onSuccess={(user) => handleAuthSuccess(user)}
        />
      )}
      {fullDayBlockOpen && currentUser?.role === "admin" && (
        <FullDayBlockDialog
          initialDateKey={dateKey(date)}
          categories={categories}
          onClose={() => setFullDayBlockOpen(false)}
          onSuccess={(res) => {
            setFullDayBlockOpen(false);
            for (const b of res.bookings) {
              knownBookingIds.current.add(b.id);
            }
            const cancelledSet = new Set(res.cancelledBookingIds || []);
            setItems((prev) => {
              const filtered = cancelledSet.size > 0
                ? prev.filter((item) => item.kind === "public-occupied" || !cancelledSet.has(item.booking.id))
                : prev;
              const existingIds = new Set(
                filtered
                  .filter((i): i is DetailCalendarItem => i.kind !== "public-occupied")
                  .map((i) => i.booking.id)
              );
              const added = res.bookings
                .filter((b) => !existingIds.has(b.id))
                .map((b) => toCurrentAccessBookingItem(b));
              return [...filtered, ...added];
            });
            const refundInfo =
              res.cancelledConflictsCount > 0
                ? ` (zrušené kolidujúce rezervácie: ${res.cancelledConflictsCount}, vrátený kredit: ${res.totalRefundedEur.toFixed(2)} €)`
                : "";
            setNotice(`Celodenná blokácia bola úspešne vytvorená (${res.createdCount} blokov kurtov)${refundInfo}.`);
          }}
        />
      )}
      {slot && (
        <CreateBookingDialog
          court={courts.find((court) => court.id === slot.courtId)}
          date={slot.date}
          hour={slot.hour}
          duration={duration}
          pricelist={getPricelistForDate(slot.date, pricelists || (activePricelist ? [activePricelist] : undefined))}
          durationOptions={getAvailableDurationOptions(slot.courtId, new Date(new Date(slot.date).setHours(slot.hour, 0, 0, 0)))}
          discountEurPerHour={rolePolicy?.discountEurPerHour ?? 0}
          userDiscountTierId={currentUser?.discountTierId}
          multisportCardsCount={multisportCardsCount}
          onMultisportCardsCount={setMultisportCardsCount}
          title={title}
          phone={phone}
          categories={categories}
          adminBlockType={adminBlockType}
          onAdminBlockType={setAdminBlockType}
          isAdmin={currentUser?.role === "admin"}
          isNtcTeam={currentUser?.role === "ntc_team"}
          canMakeRecurring={canUserMakeRecurring}
          isRecurring={isRecurring}
          onIsRecurring={setIsRecurring}
          repeatFrequency={repeatFrequency}
          onRepeatFrequency={setRepeatFrequency}
          frequencyWeeks={frequencyWeeks}
          onFrequencyWeeks={setFrequencyWeeks}
          daysOfWeek={daysOfWeek}
          onDaysOfWeek={setDaysOfWeek}
          untilDate={untilDate}
          onUntilDate={setUntilDate}
          repeatWeeks={repeatWeeks}
          onRepeatWeeks={setRepeatWeeks}
          clientPlayerName={clientPlayerName}
          onClientPlayerName={setClientPlayerName}
          hasCard={Boolean(currentUser)}
          hasMultisport={Boolean(currentUser?.hasMultisport)}
          error={notice || undefined}
          loading={loading}
          walletBalance={walletBalance}
          onTopUp={startTopUp}
          topUpLoading={topUpLoading}
          onDuration={setDuration}
          onTitle={setTitle}
          onPhone={setPhone}
          onClose={() => {
            setSlot(null);
            setIsRecurring(false);
            setRepeatFrequency("weekly");
            setClientPlayerName("");
            if (typeof window !== "undefined") {
              sessionStorage.removeItem("ntc_pending_auth_slot");
            }
          }}
          onSubmit={submit}
        />
      )}
      {detail && (
        <BookingDetailDialog
          detailItem={detail}
          accessMode={accessMode}
          court={courts.find((court) => court.id === detail.booking.courtId)}
          categories={categories}
          canManage={
            Boolean(currentUser) &&
            (detail.kind === "own-booking" ||
              currentUser?.role === "admin" ||
              currentUser?.id === detail.booking.user_id)
          }
          canCancel={
            currentUser?.role === "admin" ||
            new Date(detail.booking.start).getTime() - now.getTime() > (rolePolicy?.cancellationDeadlineHours ?? 24) * 60 * 60 * 1000
          }
          cancellationDeadlineHours={rolePolicy?.cancellationDeadlineHours ?? 24}
          currentRole={currentUser?.role}
          onSubSlotsUpdated={(bookingId, subSlots) => {
            setItems((prev) =>
              prev.map((item) => {
                if (item.kind === "staff-booking" && item.booking.id === bookingId) {
                  return { kind: "staff-booking", booking: { ...item.booking, subSlots } };
                }
                return item;
              })
            );
            setDetail(null);
            setNotice("Rozpis hráčov bol úspešne uložený.");
          }}
          onSubSlotReleased={(res) => {
            for (const item of res.resultingItems) {
              knownBookingIds.current.add(item.booking.id);
            }
            setItems((prev) => {
              const withoutOriginal = prev.filter(
                (item) => item.kind === "public-occupied" || item.booking.id !== res.originalBookingId
              );
              const existingIds = new Set(
                withoutOriginal
                  .filter((i): i is DetailCalendarItem => i.kind !== "public-occupied")
                  .map((i) => i.booking.id)
              );
              const added = res.resultingItems.filter((i) => !existingIds.has(i.booking.id));
              return [...withoutOriginal, ...added];
            });
            setDetail(null);
            if (res.resultingItems.length === 2) {
              const leftStr = formatCompactInterval(res.resultingItems[0].booking.start, res.resultingItems[0].booking.end);
              const rightStr = formatCompactInterval(res.resultingItems[1].booking.start, res.resultingItems[1].booking.end);
              setNotice(`Čas ${res.releasedFrom} – ${res.releasedTo} bol uvoľnený pre verejnosť. Zvyšné časti (${leftStr} a ${rightStr}) zostali rezervované.`);
            } else if (res.resultingItems.length === 1) {
              const keptStr = formatCompactInterval(res.resultingItems[0].booking.start, res.resultingItems[0].booking.end);
              setNotice(`Čas ${res.releasedFrom} – ${res.releasedTo} bol uvoľnený pre verejnosť. Zvyšná časť (${keptStr}) zostala rezervovaná.`);
            } else {
              setNotice(`Termín ${res.releasedFrom} – ${res.releasedTo} bol kompletne uvoľnený pre verejnosť.`);
            }
          }}
          onClose={() => setDetail(null)}
          onDelete={(target) => setDeleting(target || detail)}
          onOpenSeriesOverview={(groupId) => setSeriesOverviewGroupId(groupId)}
          onNavigateToDate={(targetDate) => {
            setDate(targetDate);
            setDetail(null);
            setTimeout(() => scrollToCurrentTime(true), 100);
          }}
          onStartReschedule={(target) => {
            const targetItem = target || detail;
            const origCourt = courts.find((court) => court.id === targetItem.booking.courtId);
            if (origCourt && origCourt.sport !== sport) {
              setSport(origCourt.sport);
            }
            setReschedulingBooking(targetItem);
            setDetail(null);
            setNotice("Vyberte nový voľný termín v kalendári s rovnakou cenou a dĺžkou.");
          }}
        />
      )}
      {rescheduleSlot && reschedulingBooking && (
        <RescheduleConfirmDialog
          booking={reschedulingBooking.booking}
          court={courts.find((court) => court.id === reschedulingBooking.booking.courtId)}
          targetCourt={courts.find((court) => court.id === rescheduleSlot.courtId)}
          targetDate={rescheduleSlot.date}
          targetHour={rescheduleSlot.hour}
          durationMinutes={reschedDurationMin}
          loading={rescheduleLoading}
          error={rescheduleError}
          onCancel={() => {
            setRescheduleSlot(null);
            setRescheduleError("");
          }}
          onConfirm={handleConfirmReschedule}
        />
      )}
      {deleting && (
        <DeleteDialog
          loading={loading}
          error={notice || undefined}
          isSeries={Boolean(deleting.booking.recurringGroupId)}
          onCancel={() => { setDeleting(null); setNotice(""); }}
          onConfirm={(deleteSeries) => remove(deleteSeries, deleting)}
        />
      )}
      {seriesOverviewGroupId && (
        <SeriesOverviewDialog
          recurringGroupId={seriesOverviewGroupId}
          courtName={detail ? formatCourtDisplayName(courts.find((c) => c.id === detail.booking.courtId)) : undefined}
          courts={courts}
          canManageSeries={
            Boolean(currentUser) &&
            (currentUser?.role === "admin" ||
              detail?.kind === "own-booking" ||
              (detail ? currentUser?.id === detail.booking.user_id : false))
          }
          onClose={() => setSeriesOverviewGroupId(null)}
          onSelectDate={(targetDate) => {
            setDate(targetDate);
            setDetail(null);
            setTimeout(() => scrollToCurrentTime(true), 100);
          }}
          onCancelSingleBooking={async (bookingId) => {
            const res = await deleteBookingAction(bookingId, false);
            if (res.success) {
              setItems((prev) => prev.filter((item) => (item.kind !== "public-occupied" ? item.booking.id !== bookingId : true)));
              setNotice("Termín bol úspešne uvoľnený pre verejnosť.");
            } else {
              setNotice(res.error || "Termín sa nepodarilo uvoľniť.");
            }
          }}
          onCancelEntireSeries={async (groupId, selectedTargetItem) => {
            const foundItem = items.find(
              (item): item is DetailCalendarItem =>
                (item.kind === "own-booking" || item.kind === "staff-booking") &&
                item.booking.recurringGroupId === groupId
            );
            const targetItem = selectedTargetItem || detail || foundItem || null;
            if (targetItem) {
              await remove(true, targetItem);
            }
            setSeriesOverviewGroupId(null);
          }}
        />
      )}
      <style jsx global>{`
        @keyframes booking-magnify-and-drop {
          0% {
            transform: scale(0.86) translateY(0);
            box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
            filter: brightness(1);
          }
          /* 1. Fast dynamic spring lift-off into the foreground */
          9% {
            transform: scale(1.38) translateY(-6px);
            box-shadow: 
              0 28px 52px -6px rgba(15, 23, 42, 0.4),
              0 0 0 3.5px rgba(255, 255, 255, 0.98),
              0 0 36px rgba(16, 185, 129, 0.6),
              0 0 68px rgba(56, 189, 248, 0.38);
            filter: brightness(1.09) contrast(1.05);
          }
          /* 2. Floating showcase phase with gentle breathing hover (~2.8 seconds of clear visibility) */
          25% {
            transform: scale(1.33) translateY(-8px);
            box-shadow: 
              0 24px 44px -8px rgba(15, 23, 42, 0.34),
              0 0 0 3px rgba(255, 255, 255, 0.95),
              0 0 30px rgba(16, 185, 129, 0.45),
              0 0 55px rgba(56, 189, 248, 0.28);
            filter: brightness(1.06) contrast(1.03);
          }
          48% {
            transform: scale(1.36) translateY(-9px);
            box-shadow: 
              0 26px 48px -8px rgba(15, 23, 42, 0.38),
              0 0 0 3.5px rgba(255, 255, 255, 0.98),
              0 0 42px rgba(16, 185, 129, 0.55),
              0 0 72px rgba(56, 189, 248, 0.36);
            filter: brightness(1.10) contrast(1.05);
          }
          68% {
            transform: scale(1.33) translateY(-7px);
            box-shadow: 
              0 22px 40px -8px rgba(15, 23, 42, 0.32),
              0 0 0 3px rgba(255, 255, 255, 0.92),
              0 0 30px rgba(16, 185, 129, 0.4);
            filter: brightness(1.05);
          }
          /* 3. Rapid gravity drop back into the calendar day */
          82% {
            transform: scale(0.92) translateY(3px);
            box-shadow: 
              0 6px 14px rgba(15, 23, 42, 0.24),
              0 0 0 1.5px rgba(255, 255, 255, 0.85),
              0 0 18px rgba(16, 185, 129, 0.32);
            filter: brightness(1.02);
          }
          /* 4. Elastic impact rebound & settle */
          90% {
            transform: scale(1.06) translateY(-2px);
            box-shadow: 
              0 10px 20px rgba(15, 23, 42, 0.16),
              0 0 12px rgba(16, 185, 129, 0.22);
          }
          96% {
            transform: scale(0.98) translateY(1px);
            box-shadow: 0 4px 10px rgba(15, 23, 42, 0.12);
          }
          100% {
            transform: scale(1) translateY(0);
            box-shadow: none;
            filter: none;
          }
        }
        .booking-magnify-drop,
        .voice-booking-highlight {
          position: relative;
          animation: booking-magnify-and-drop 4.5s cubic-bezier(0.22, 1, 0.36, 1) forwards !important;
          z-index: 50 !important;
          transform-origin: center center;
          will-change: transform, box-shadow, filter;
        }
        @media (prefers-reduced-motion: reduce) {
          .booking-magnify-drop,
          .voice-booking-highlight {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
