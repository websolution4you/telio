"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Calendar, CalendarSync, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Coins, CreditCard, List, Loader2, Lock, MessageSquare, Phone, Plus, Repeat, Sparkles, Trash2, User, Users, X } from "lucide-react";
import type { Booking, BookingSubSlot, Court, SportType } from "@/lib/bookings/mockBookings";
import {
  type CalendarAccessMode,
  isAdminReservationBlockRow,
  isNtcTeamReservationBlockRow,
  type OwnBookingCalendarItem,
  type OwnBookingDto,
  type StaffBookingCalendarItem,
} from "@/lib/bookings/publicAvailability";
import { calculateNtcBookingPrice } from "@/lib/bookings/pricing";
import type { NtcPricelist } from "@/lib/bookings/pricingTypes";
import { formatDuration } from "@/lib/bookings/rolePolicy";
import {
  createFullDayBlockAction,
  fetchSeriesBookingsAction,
  releaseBookingSubSlotAction,
  updateBookingSubSlotsAction,
  type CreateFullDayBlockResult,
  type FullDayBlockConflictItem,
} from "@/app/actions/bookings";
import {
  type AdminReservationCategory,
  DEFAULT_ADMIN_CATEGORIES,
} from "@/lib/bookings/categoryTypes";
import { useModalBackDismiss } from "@/lib/hooks/useModalBackDismiss";

export const ADMIN_BLOCK_OPTIONS = DEFAULT_ADMIN_CATEGORIES.map((c) => ({
  value: c.name,
  color: c.color,
  border: c.border,
}));

export const DAYS_OF_WEEK = [
  { id: 1, label: "Po", full: "Pondelok" },
  { id: 2, label: "Ut", full: "Utorok" },
  { id: 3, label: "St", full: "Streda" },
  { id: 4, label: "Št", full: "Štvrtok" },
  { id: 5, label: "Pi", full: "Piatok" },
  { id: 6, label: "So", full: "Sobota" },
  { id: 0, label: "Ne", full: "Nedeľa" },
] as const;

export function countRecurringOccurrences(
  startDate: Date,
  untilDateStr: string,
  frequencyWeeks: number,
  selectedDays: number[],
  repeatFrequency: "daily" | "weekly" | "monthly" | "yearly" = "weekly"
): number {
  if (!untilDateStr) return 0;
  const endDate = new Date(untilDateStr + "T23:59:59");
  if (isNaN(endDate.getTime()) || endDate < startDate) return 0;

  let count = 0;

  if (repeatFrequency === "daily") {
    let current = new Date(startDate);
    while (current <= endDate && count < 1500) {
      count++;
      current.setDate(current.getDate() + 1);
    }
    return count;
  }

  if (repeatFrequency === "monthly") {
    let current = new Date(startDate);
    const origDay = startDate.getDate();
    while (current <= endDate && count < 1500) {
      count++;
      current = new Date(current.getFullYear(), current.getMonth() + 1, origDay, startDate.getHours(), startDate.getMinutes(), 0, 0);
    }
    return count;
  }

  if (repeatFrequency === "yearly") {
    let current = new Date(startDate);
    while (current <= endDate && count < 1500) {
      count++;
      current = new Date(current.getFullYear() + 1, current.getMonth(), current.getDate(), startDate.getHours(), startDate.getMinutes(), 0, 0);
    }
    return count;
  }

  // "weekly"
  if (selectedDays.length === 0) return 0;
  let currentWeekBase = new Date(startDate);
  const dayOfWeekIndex = (currentWeekBase.getDay() + 6) % 7;
  currentWeekBase.setDate(currentWeekBase.getDate() - dayOfWeekIndex);
  currentWeekBase.setHours(0, 0, 0, 0);

  const freq = frequencyWeeks === 2 ? 2 : 1;

  while (currentWeekBase <= endDate && count < 1500) {
    for (const dow of selectedDays) {
      const dayOffset = (dow === 0 ? 7 : dow) - 1;
      const slotDate = new Date(currentWeekBase);
      slotDate.setDate(slotDate.getDate() + dayOffset);
      slotDate.setHours(startDate.getHours(), startDate.getMinutes(), 0, 0);

      if (slotDate.getTime() >= startDate.getTime() && slotDate.getTime() <= endDate.getTime()) {
        count++;
      }
    }
    currentWeekBase.setDate(currentWeekBase.getDate() + 7 * freq);
  }

  return count;
}

type CreateDialogProps = {
  court?: Court;
  date: Date;
  hour: number;
  duration: number;
  title: string;
  phone: string;
  categories?: AdminReservationCategory[];
  adminBlockType?: string;
  onAdminBlockType?: (value: string) => void;
  hasCard?: boolean;
  isAdmin?: boolean;
  isNtcTeam?: boolean;
  canMakeRecurring?: boolean;
  isRecurring?: boolean;
  onIsRecurring?: (value: boolean) => void;
  repeatFrequency?: "daily" | "weekly" | "monthly" | "yearly";
  onRepeatFrequency?: (freq: "daily" | "weekly" | "monthly" | "yearly") => void;
  frequencyWeeks?: number;
  onFrequencyWeeks?: (value: number) => void;
  daysOfWeek?: number[];
  onDaysOfWeek?: (days: number[]) => void;
  untilDate?: string;
  onUntilDate?: (dateStr: string) => void;
  repeatWeeks?: number;
  onRepeatWeeks?: (value: number) => void;
  clientPlayerName?: string;
  onClientPlayerName?: (value: string) => void;
  hasMultisport?: boolean;
  userDiscountTierId?: string;
  durationOptions: number[];
  discountEurPerHour: number;
  multisportCardsCount: 0 | 1 | 2;
  onMultisportCardsCount: (count: 0 | 1 | 2) => void;
  pricelist?: NtcPricelist;
  error?: string;
  loading: boolean;
  walletBalance?: number | null;
  onTopUp?: (amountEur: number, provider: "stripe" | "cardpay", options?: { autoBook?: boolean }) => Promise<void>;
  topUpLoading?: number | null;
  onDuration: (value: number) => void;
  onTitle: (value: string) => void;
  onPhone: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
};

export function formatCourtDisplayName(court?: Court): string {
  if (!court) return "Kurt";

  let prefix = "";
  if (court.sport === "tennis-clay") {
    prefix = "Tenis Antuka";
  } else if (court.sport === "tennis") {
    prefix = court.surface && !court.surface.toLowerCase().includes("tennis")
      ? `Tenis ${court.surface}`
      : "Tenis";
  } else if (court.sport === "badminton") {
    prefix = "Bedminton";
  } else if (court.sport === "squash") {
    prefix = "Squash";
  } else {
    prefix = court.surface || court.sport || "";
  }

  if (prefix && !court.name.toLowerCase().startsWith(prefix.toLowerCase())) {
    return `${prefix} ${court.name}`.trim();
  }
  return court.name;
}

function getSportDisplayLabel(sport?: Court["sport"]): string {
  switch (sport) {
    case "badminton":
      return "Bedminton";
    case "squash":
      return "Squash";
    case "tennis":
      return "Tenis";
    case "tennis-clay":
      return "Tenis";
    default:
      return "Šport";
  }
}

function SportRacketIcon({ sport, className = "h-4 w-4 text-slate-600 shrink-0" }: { sport?: Court["sport"]; className?: string }) {
  if (sport === "badminton") {
    // Bedmintonová raketa (malá oválna hlava + dlhý tenký shaft)
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <ellipse cx="15.5" cy="8.5" rx="4.2" ry="5.5" transform="rotate(45 15.5 8.5)" />
        <line x1="13" y1="7" x2="17" y2="11" strokeWidth="1.2" opacity="0.6" />
        <line x1="13.5" y1="10.5" x2="17.5" y2="6.5" strokeWidth="1.2" opacity="0.6" />
        <line x1="11.6" y1="12.4" x2="4.5" y2="19.5" />
        <line x1="3.5" y1="18.5" x2="5.5" y2="20.5" strokeWidth="2.4" />
      </svg>
    );
  }
  if (sport === "squash") {
    // Squashová raketa (kvapkovitá hlava)
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M10.8 13.2L14 6.2a4.6 4.6 0 1 1 3.8 3.8l-7 3.2z" />
        <line x1="14.2" y1="7.5" x2="16.8" y2="10.1" strokeWidth="1.2" opacity="0.6" />
        <line x1="13.6" y1="10.4" x2="17.4" y2="6.6" strokeWidth="1.2" opacity="0.6" />
        <line x1="10.8" y1="13.2" x2="4.5" y2="19.5" />
        <line x1="3.5" y1="18.5" x2="5.5" y2="20.5" strokeWidth="2.4" />
      </svg>
    );
  }
  // Tenisová raketa (väčšia oválna hlava + vidličkový krčok)
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <ellipse cx="14.8" cy="9.2" rx="4.9" ry="6.2" transform="rotate(45 14.8 9.2)" />
      <line x1="11.8" y1="7.2" x2="16.8" y2="12.2" strokeWidth="1.15" opacity="0.6" />
      <line x1="12.3" y1="11.7" x2="17.3" y2="6.7" strokeWidth="1.15" opacity="0.6" />
      <path d="M10.4 13.6L8.2 15.8" />
      <path d="M9.7 10.7L8.2 15.8L13.3 14.3" strokeWidth="1.5" />
      <line x1="8.2" y1="15.8" x2="4.5" y2="19.5" />
      <line x1="3.5" y1="18.5" x2="5.5" y2="20.5" strokeWidth="2.4" />
    </svg>
  );
}

export function CreateBookingDialog(props: CreateDialogProps) {
  useModalBackDismiss(true, props.onClose);
  const [adminBlockTypeOpen, setAdminBlockTypeOpen] = useState(false);
  const [showCustomTopUp, setShowCustomTopUp] = useState(false);
  const [customTopUpInput, setCustomTopUpInput] = useState("");
  const [customTopUpError, setCustomTopUpError] = useState<string | null>(null);
  const [clickedTopUpKey, setClickedTopUpKey] = useState<string | null>(null);

  useEffect(() => {
    if (props.topUpLoading === null) {
      setClickedTopUpKey(null);
    }
  }, [props.topUpLoading]);

  const availableCategories = useMemo(() => {
    return props.categories && props.categories.length > 0
      ? props.categories
      : DEFAULT_ADMIN_CATEGORIES;
  }, [props.categories]);

  const currentBlockType = props.adminBlockType || availableCategories[0]?.name || "Rezervácia Admin";
  const selectedOption = useMemo(() => {
    const lower = currentBlockType.toLowerCase();
    return (
      availableCategories.find(
        (opt) => opt.name.toLowerCase() === lower || opt.id.toLowerCase() === lower
      ) || availableCategories[0]
    );
  }, [availableCategories, currentBlockType]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const bookingDate = new Date(props.date);
  bookingDate.setHours(props.hour, 0, 0, 0);

  const selectedDays = props.daysOfWeek && props.daysOfWeek.length > 0 ? props.daysOfWeek : [bookingDate.getDay()];
  const frequencyWeeks = props.frequencyWeeks === 2 ? 2 : 1;
  const repeatFrequency = props.repeatFrequency || "weekly";
  const occurrencesCount = props.isRecurring
    ? countRecurringOccurrences(bookingDate, props.untilDate || "", frequencyWeeks, selectedDays, repeatFrequency)
    : 1;

  const pricing = calculateNtcBookingPrice(
    props.court?.sport || "badminton",
    bookingDate,
    props.duration,
    Boolean(props.hasCard),
    props.discountEurPerHour,
    props.multisportCardsCount,
    props.pricelist,
    props.userDiscountTierId
  );

  const userBalanceCents = typeof props.walletBalance === "number" ? Math.round(props.walletBalance * 100) : null;
  const totalPriceCents = Math.round(pricing.totalPriceEur * 100);

  const ntcTeamCategory = useMemo(() => {
    return (
      availableCategories.find(
        (c) =>
          c.id === "training" ||
          c.id === "ntc_team" ||
          c.name.toLowerCase() === "ntc tím" ||
          c.name.toLowerCase() === "ntc tim"
      ) || availableCategories[1] || availableCategories[0]
    );
  }, [availableCategories]);

  // Používateľ má nedostatočný kredit LEN vtedy, ak má na účte skutočne menej centov ako je cena
  const isInsufficientCredit =
    !props.isAdmin &&
    !props.isNtcTeam &&
    pricing.totalPriceEur > 0 &&
    userBalanceCents !== null &&
    userBalanceCents < totalPriceCents;

  const missingEur = Math.max(0, Math.round(totalPriceCents - (userBalanceCents ?? 0)) / 100);

  const formatEndTime = (durationMinutes: number) => {
    const startH = Math.floor(props.hour);
    const startM = Math.round((props.hour - startH) * 60);

    const totalEndMinutes = startH * 60 + startM + durationMinutes;
    const endH = Math.floor(totalEndMinutes / 60);
    const endM = totalEndMinutes % 60;

    return `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
  };

  const formatTimeSlot = (durationMinutes: number) => {
    const startH = Math.floor(props.hour);
    const startM = Math.round((props.hour - startH) * 60);
    const startStr = `${String(startH).padStart(2, "0")}:${String(startM).padStart(2, "0")}`;
    const endStr = formatEndTime(durationMinutes);

    return `${startStr} - ${endStr}`;
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4">
      <button aria-label="Zavrieť" className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={props.onClose} />
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-7">
        <DialogHeader
          title={props.isAdmin ? "Administrátorská rezervácia" : "Nová rezervácia"}
          subtitle={props.isAdmin ? "Výber dôvodu rezervácie kurtu a voliteľná poznámka." : "Skontrolujte vybraný termín a potvrďte rezerváciu."}
          onClose={props.onClose}
        />

        {!isInsufficientCredit && props.error && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 sm:mb-4 sm:text-sm">
            {props.error}
          </div>
        )}

        <form onSubmit={props.onSubmit} className="space-y-3.5 sm:space-y-4">
          {/* 1. Dĺžka rezervácie */}
          <div>
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 sm:mb-2 sm:text-sm">
                <span className="flex items-center gap-1.5">
                  <Clock3 className="h-4 w-4 text-slate-400 shrink-0" />
                  <span>Dĺžka rezervácie</span>
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {formatDuration(props.duration)} ({formatTimeSlot(props.duration)})
                </span>
              </span>
              <div className="relative">
                <select
                  value={props.duration}
                  onChange={(event) => props.onDuration(Number(event.target.value))}
                  className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-10 text-xs font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 hover:bg-white focus:border-emerald-400 focus:bg-emerald-50/40 focus:ring-4 focus:ring-emerald-500/15 sm:py-3 sm:pl-4 sm:text-sm shadow-2xs"
                >
                  {props.durationOptions.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {formatDuration(minutes)} ({formatTimeSlot(minutes)})
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </label>
          </div>

          {/* 2. Dôvod rezervácie */}
          {props.isAdmin ? (
            <div className="relative">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 sm:mb-2 sm:text-sm">
                Dôvod rezervácie
              </span>
              <button
                type="button"
                onClick={() => setAdminBlockTypeOpen((prev) => !prev)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold text-slate-950 transition sm:px-4 sm:py-3 sm:text-sm cursor-pointer shadow-2xs ${adminBlockTypeOpen
                  ? "border-emerald-400 bg-emerald-50/40 ring-4 ring-emerald-500/15"
                  : "border-slate-200 bg-slate-50 hover:bg-white focus:border-emerald-400 focus:bg-emerald-50/40 focus:ring-4 focus:ring-emerald-500/15"
                  }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-4 w-4 rounded-md border shadow-2xs shrink-0"
                    style={{
                      backgroundColor: selectedOption.color,
                      borderColor: selectedOption.border,
                    }}
                  />
                  <span>{selectedOption.name}</span>
                </div>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${adminBlockTypeOpen ? "rotate-180 text-emerald-600" : ""}`} />
              </button>

              {adminBlockTypeOpen && (
                <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl animate-in fade-in zoom-in-95 duration-100">
                  {availableCategories.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        props.onAdminBlockType?.(opt.name);
                        if (!opt.hasPlayerField) {
                          props.onClientPlayerName?.("");
                        }
                        setAdminBlockTypeOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition text-left cursor-pointer ${currentBlockType.toLowerCase() === opt.name.toLowerCase() || currentBlockType === opt.id
                        ? "bg-emerald-50/70 text-emerald-950 font-bold border border-emerald-200/70"
                        : "hover:bg-slate-50 text-slate-700"
                        }`}
                    >
                      <span
                        className="h-4 w-4 rounded-md border shadow-2xs shrink-0"
                        style={{
                          backgroundColor: opt.color,
                          borderColor: opt.border,
                        }}
                      />
                      <span className="text-xs sm:text-sm">{opt.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : props.isNtcTeam ? (
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 sm:mb-2 sm:text-sm">
                Dôvod rezervácie
              </span>
              <div className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-4 w-4 rounded-md border shadow-2xs shrink-0"
                    style={{
                      backgroundColor: ntcTeamCategory?.color || "#F4CDE4",
                      borderColor: ntcTeamCategory?.border || "#EAAECF",
                    }}
                  />
                  <span className="text-xs sm:text-sm font-bold text-slate-900">NTC Tím</span>
                </div>
              </div>
            </div>
          ) : (
            <Field icon={Phone} label="Telefón" value={props.phone} onChange={props.onPhone} type="tel" />
          )}

          {/* MultiSport karty (len pre bežných klientov) */}
          {!props.isAdmin && !props.isNtcTeam && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {/* Karta 1 */}
                <label className={`flex items-center gap-2 sm:gap-2.5 rounded-2xl border px-2.5 py-2.5 sm:p-3 cursor-pointer transition select-none ${props.multisportCardsCount >= 1
                  ? "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold shadow-2xs"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100/70"
                  }`}>
                  <input
                    type="checkbox"
                    checked={props.multisportCardsCount >= 1}
                    onChange={(e) => {
                      if (e.target.checked) {
                        props.onMultisportCardsCount(1);
                      } else {
                        props.onMultisportCardsCount(0);
                      }
                    }}
                    className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer shrink-0"
                  />
                  <span className="text-[11.5px] sm:text-xs font-bold leading-snug whitespace-nowrap">MultiSport karta 1</span>
                </label>

                {/* Karta 2 */}
                <label className={`flex items-center gap-2 sm:gap-2.5 rounded-2xl border px-2.5 py-2.5 sm:p-3 cursor-pointer transition select-none ${props.multisportCardsCount === 2
                  ? "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold shadow-2xs"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100/70"
                  }`}>
                  <input
                    type="checkbox"
                    checked={props.multisportCardsCount === 2}
                    onChange={(e) => {
                      if (e.target.checked) {
                        props.onMultisportCardsCount(2);
                      } else {
                        props.onMultisportCardsCount(1);
                      }
                    }}
                    className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer shrink-0"
                  />
                  <span className="text-[11.5px] sm:text-xs font-bold leading-snug whitespace-nowrap">MultiSport karta 2</span>
                </label>
              </div>
              {props.multisportCardsCount > 0 && (
                <p className="text-[11px] text-slate-500 font-medium px-1">
                  Z kreditu sa stiahne plná cena rezervácie. Zľava za MultiSport sa uplatní pri overení karty na recepcii.
                </p>
              )}
            </div>
          )}

          <Field
            icon={MessageSquare}
            label="Poznámka"
            value={props.title}
            onChange={props.onTitle}
            placeholder="Voliteľná poznámka k rezervácii..."
          />

          {props.canMakeRecurring && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 shadow-2xs transition">
              <label className="flex items-center justify-between cursor-pointer select-none">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs">
                    <Repeat className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="block text-xs sm:text-sm font-semibold text-slate-900 leading-tight">
                      Opakovaná rezervácia
                    </span>
                    <span className="block text-[11px] text-slate-500 leading-snug">
                      Vytvoriť pravidelný termín každý týždeň
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(props.isRecurring)}
                  onChange={(e) => props.onIsRecurring?.(e.target.checked)}
                  className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                />
              </label>

              {props.isRecurring && (
                <div className="pt-2 border-t border-slate-200 space-y-3 animate-in fade-in zoom-in-95 duration-100">
                  {/* Opakovať frekvencia (podľa systému NTC) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="block text-xs font-semibold text-slate-700 mb-1">
                        Opakovať
                      </span>
                      <select
                        value={repeatFrequency}
                        onChange={(e) => props.onRepeatFrequency?.(e.target.value as any)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-950 outline-none transition hover:bg-white focus:border-emerald-400 focus:bg-emerald-50/40 focus:ring-4 focus:ring-emerald-500/15 cursor-pointer shadow-2xs"
                      >
                        <option value="daily">Každý deň</option>
                        <option value="weekly">Každý týždeň</option>
                        <option value="monthly">Každý mesiac</option>
                        <option value="yearly">Každý rok</option>
                      </select>
                    </label>

                    {repeatFrequency === "weekly" ? (
                      <label className="block">
                        <span className="block text-xs font-semibold text-slate-700 mb-1">
                          Frekvencia cyklu
                        </span>
                        <select
                          value={frequencyWeeks}
                          onChange={(e) => props.onFrequencyWeeks?.(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-950 outline-none transition hover:bg-white focus:border-emerald-400 focus:bg-emerald-50/40 focus:ring-4 focus:ring-emerald-500/15 cursor-pointer shadow-2xs"
                        >
                          <option value={1}>1. týždeň (každých 7 dní)</option>
                          <option value={2}>2. týždeň (každých 14 dní)</option>
                        </select>
                      </label>
                    ) : (
                      <div className="flex flex-col justify-end">
                        <span className="text-[11px] text-slate-500 mb-1">Popis cyklu</span>
                        <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 border border-slate-200 flex items-center justify-between">
                          <span className="truncate">
                            {repeatFrequency === "daily" && "Každý deň v týždni"}
                            {repeatFrequency === "monthly" && `Mesačne (${bookingDate.getDate()}. v mesiaci)`}
                            {repeatFrequency === "yearly" && `Ročne (${bookingDate.getDate()}.${bookingDate.getMonth() + 1}.)`}
                          </span>
                          <Repeat className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dni v týždni (iba ak repeatFrequency === "weekly") */}
                  {repeatFrequency === "weekly" && (
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Dni v týždni
                      </span>
                      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                        {DAYS_OF_WEEK.map((d) => {
                          const isSelected = selectedDays.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => {
                                let next: number[];
                                if (isSelected) {
                                  if (selectedDays.length === 1) return;
                                  next = selectedDays.filter((id) => id !== d.id);
                                } else {
                                  next = [...selectedDays, d.id];
                                }
                                props.onDaysOfWeek?.(next);
                              }}
                              className={`flex flex-col items-center justify-center py-2 rounded-xl text-xs font-bold transition cursor-pointer border select-none ${isSelected
                                ? "bg-slate-900 text-white border-slate-900 shadow-2xs scale-[1.02]"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                }`}
                              title={d.full}
                            >
                              <span>{d.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Až do */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-slate-700">
                        Až do (koniec opakovania)
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        <Sparkles className="h-3 w-3 text-slate-500" />
                        ({occurrencesCount} {occurrencesCount === 1 ? "opakovanie" : occurrencesCount < 5 ? "opakovania" : "opakovaní"})
                      </span>
                    </div>

                    <input
                      type="date"
                      value={props.untilDate || ""}
                      min={bookingDate.toISOString().slice(0, 10)}
                      onChange={(e) => props.onUntilDate?.(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 outline-none transition focus:border-emerald-400 focus:bg-emerald-50/40 focus:ring-4 focus:ring-emerald-500/15 cursor-pointer shadow-2xs"
                    />

                    {/* Quick selection presets */}
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-slate-400 font-medium mr-0.5">Rýchly výber:</span>
                      {[
                        { label: "+1 mes.", months: 1 },
                        { label: "+3 mes.", months: 3 },
                        { label: "+6 mes.", months: 6 },
                        { label: "+1 rok", months: 12 },
                        { label: "Do 30.04. (koniec sezóny)", endSeason: true },
                      ].map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const d = new Date(bookingDate);
                            if (item.endSeason) {
                              const targetYear = (d.getMonth() >= 4) ? d.getFullYear() + 1 : d.getFullYear();
                              props.onUntilDate?.(`${targetYear}-04-30`);
                            } else {
                              d.setMonth(d.getMonth() + (item.months || 1));
                              props.onUntilDate?.(d.toISOString().slice(0, 10));
                            }
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-2xs"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Footnote without arbitrary limit */}
                  <div className="pt-1 text-[11px] text-slate-600 leading-relaxed">
                    <p className="text-slate-600">
                      💡 Systém automaticky vytvorí všetky termíny, ktoré sú voľné. Ak nastane kolízia s inou rezerváciou, obsadený termín preskočí a vypíše vám hlásenie.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Kompaktné 2×2 zhrnutie rezervácie (šport + cena, dátum + čas) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:px-4 sm:py-3 sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 min-w-0">
                <SportRacketIcon sport={props.court?.sport} className="h-4 w-4 text-slate-600 shrink-0" />
                <span className="truncate">{getSportDisplayLabel(props.court?.sport)}</span>
              </div>
              {!props.isNtcTeam && (
                <div className="flex items-baseline justify-end gap-1.5 flex-wrap text-right">
                  {props.isAdmin ? (
                    <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      Bez kreditu
                    </span>
                  ) : (
                    <>
                      {pricing.originalPriceEur > pricing.totalPriceEur && pricing.multisportCardsCount === 0 && (
                        <span className="text-[11px] text-slate-400 line-through font-semibold">
                          {pricing.originalPriceEur.toFixed(2)} €
                        </span>
                      )}
                      <span className="text-sm font-extrabold text-slate-950 sm:text-base tabular-nums">
                        {pricing.formattedPrice}
                      </span>
                      {pricing.multisportCardsCount > 0 && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          (po MS: {pricing.priceAfterMultisportEur.toFixed(2)} €)
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200/75 pt-2 text-slate-700">
              <span className="font-semibold">
                {new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(props.date)}
              </span>
              <span className="font-bold text-slate-900 tabular-nums shrink-0">
                {String(props.hour).padStart(2, "0")}:00 – {formatEndTime(props.duration)}
              </span>
            </div>

            {!props.isNtcTeam && !props.isAdmin && (
              (Boolean(pricing.userDiscountEur && pricing.userDiscountEur > 0) ||
                Boolean(pricing.nonMemberSurchargeEur && pricing.nonMemberSurchargeEur > 0) ||
                pricing.multisportCardsCount > 0) && (
                <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5">
                  {Boolean(pricing.userDiscountEur && pricing.userDiscountEur > 0) && (
                    <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {pricing.userDiscountTierName || "Zľava"}: -{(pricing.userDiscountEur || 0).toFixed(2)} €
                    </span>
                  )}
                  {Boolean(pricing.nonMemberSurchargeEur && pricing.nonMemberSurchargeEur > 0) && (
                    <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      +{(pricing.nonMemberSurchargeEur || 2).toFixed(2)} € bez registrácie
                    </span>
                  )}
                  {pricing.multisportCardsCount === 1 && (
                    <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      MultiSport 1x
                    </span>
                  )}
                  {pricing.multisportCardsCount === 2 && (
                    <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      MultiSport 2x
                    </span>
                  )}
                </div>
              )
            )}
          </div>

          {isInsufficientCredit && props.onTopUp ? (
            <div className="pt-1 space-y-2">
              <p className="text-center text-xs font-semibold text-red-600">
                Nedostatočný kredit ({(props.walletBalance ?? 0).toFixed(2)} € / {pricing.formattedPrice})
              </p>

              <button
                type="button"
                disabled={props.topUpLoading !== null}
                onClick={() => {
                  setClickedTopUpKey("auto_book");
                  void props.onTopUp!(missingEur, "cardpay", { autoBook: true });
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 cursor-pointer sm:py-3.5 sm:text-sm"
              >
                {props.topUpLoading !== null && clickedTopUpKey === "auto_book" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Presmerovávam na platbu...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4" />
                    <span>Dobiť {missingEur.toFixed(2)} € a rezervovať</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-4 gap-1.5">
                {[10, 20, 50].map((amount) => {
                  const key = `only_${amount}`;
                  return (
                    <button
                      key={amount}
                      type="button"
                      disabled={props.topUpLoading !== null}
                      onClick={() => {
                        setClickedTopUpKey(key);
                        void props.onTopUp!(amount, "cardpay", { autoBook: false });
                      }}
                      className="flex items-center justify-center rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:bg-slate-100 active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {props.topUpLoading !== null && clickedTopUpKey === key ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        `+${amount} €`
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={props.topUpLoading !== null}
                  onClick={() => setShowCustomTopUp((v) => !v)}
                  className={`flex items-center justify-center rounded-xl border px-1.5 py-2 text-[11px] sm:text-xs font-semibold shadow-2xs transition active:scale-95 cursor-pointer whitespace-nowrap ${showCustomTopUp
                    ? "border-slate-400 bg-slate-200/70 text-slate-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                >
                  Iná suma
                </button>
              </div>

              {showCustomTopUp && (
                <div className="pt-1 flex items-center justify-end gap-1.5">
                  <div className="relative flex-1 sm:flex-initial sm:w-32">
                    <input
                      type="number"
                      min="0.5"
                      max="1000"
                      step="0.5"
                      placeholder="Suma (min. 0,50)"
                      value={customTopUpInput}
                      onChange={(e) => {
                        setCustomTopUpInput(e.target.value);
                        setCustomTopUpError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const parsed = parseFloat(customTopUpInput.trim().replace(",", "."));
                          if (isNaN(parsed) || parsed < 0.5) {
                            setCustomTopUpError("Min. 0,50 €");
                            return;
                          }
                          setClickedTopUpKey("custom");
                          void props.onTopUp!(Math.round(parsed * 100) / 100, "cardpay", { autoBook: false });
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 pr-6 text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                      €
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={props.topUpLoading !== null || !customTopUpInput.trim()}
                    onClick={() => {
                      const parsed = parseFloat(customTopUpInput.trim().replace(",", "."));
                      if (isNaN(parsed) || parsed < 0.5) {
                        setCustomTopUpError("Min. 0,50 €");
                        return;
                      }
                      setClickedTopUpKey("custom");
                      void props.onTopUp!(Math.round(parsed * 100) / 100, "cardpay", { autoBook: false });
                    }}
                    className="rounded-xl bg-slate-950 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {props.topUpLoading !== null && clickedTopUpKey === "custom" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Dobiť"
                    )}
                  </button>
                </div>
              )}
              {customTopUpError && (
                <p className="text-right text-[11px] font-semibold text-red-600">
                  {customTopUpError}
                </p>
              )}
            </div>
          ) : (
            <button
              type="submit"
              disabled={props.loading || isInsufficientCredit}
              className={`mt-2 w-full rounded-xl px-4 py-3 text-xs font-bold transition sm:px-5 sm:py-3.5 sm:text-sm ${isInsufficientCredit
                ? "border border-red-200 bg-red-50/90 text-red-700 cursor-not-allowed"
                : props.isRecurring
                  ? "bg-indigo-600 text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  : props.isAdmin || props.isNtcTeam
                    ? "bg-slate-950 text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    : "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                }`}
            >
              {props.loading
                ? "Ukladanie..."
                : isInsufficientCredit
                  ? `Nedostatočný kredit (${(props.walletBalance ?? 0).toFixed(2)} € / ${pricing.formattedPrice})`
                  : props.isRecurring
                    ? `Vytvoriť opakovanú sériu (${occurrencesCount} ${occurrencesCount === 1 ? "termín" : occurrencesCount < 5 ? "termíny" : "termínov"})`
                    : props.isAdmin
                      ? `Rezervovať (${selectedOption.name})`
                      : props.isNtcTeam
                        ? "Rezervovať (NTC Tím)"
                        : "Vytvoriť rezerváciu"}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

export type DetailCalendarItem = OwnBookingCalendarItem | StaffBookingCalendarItem;

type DetailProps = {
  detailItem: DetailCalendarItem;
  accessMode?: CalendarAccessMode | null;
  court?: Court;
  canManage: boolean;
  canCancel: boolean;
  cancellationDeadlineHours: number;
  currentRole?: string;
  categories?: AdminReservationCategory[];
  onClose: () => void;
  onDelete: (target?: DetailCalendarItem) => void;
  onStartReschedule?: (target?: DetailCalendarItem) => void;
  onOpenSeriesOverview?: (recurringGroupId: string) => void;
  onNavigateToDate?: (date: Date) => void;
  onSubSlotsUpdated?: (bookingId: string, subSlots: BookingSubSlot[]) => void;
  onSubSlotReleased?: (result: {
    originalBookingId: string;
    releasedFrom: string;
    releasedTo: string;
    resultingItems: StaffBookingCalendarItem[];
  }) => void;
};

export function BookingDetailDialog({
  detailItem,
  accessMode,
  court,
  canManage,
  canCancel,
  cancellationDeadlineHours,
  currentRole,
  categories,
  onClose,
  onDelete,
  onStartReschedule,
  onOpenSeriesOverview,
  onNavigateToDate,
  onSubSlotsUpdated,
  onSubSlotReleased,
}: DetailProps) {
  useModalBackDismiss(true, onClose);
  const [activeItem, setActiveItem] = useState<DetailCalendarItem>(detailItem);
  const [seriesItems, setSeriesItems] = useState<DetailCalendarItem[]>([]);
  const [fetchingSeries, setFetchingSeries] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date(detailItem.booking.start));

  // Sub-slots management state (iba pre staff-booking)
  const [subSlots, setSubSlots] = useState<BookingSubSlot[]>(() =>
    detailItem.kind === "staff-booking" && detailItem.booking.subSlots ? [...detailItem.booking.subSlots] : []
  );
  const [savingSubSlots, setSavingSubSlots] = useState(false);
  const [releasingSubSlot, setReleasingSubSlot] = useState(false);
  const [confirmReleaseIdx, setConfirmReleaseIdx] = useState<number | null>(null);
  const [subSlotsSuccess, setSubSlotsSuccess] = useState(false);
  const [subSlotsError, setSubSlotsError] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    setActiveItem(detailItem);
    setCalendarMonth(new Date(detailItem.booking.start));
    setSubSlots(
      detailItem.kind === "staff-booking" && detailItem.booking.subSlots ? [...detailItem.booking.subSlots] : []
    );
    setConfirmReleaseIdx(null);
    setSubSlotsSuccess(false);
    setSubSlotsError(null);
  }, [detailItem]);

  useEffect(() => {
    const groupId = detailItem.booking.recurringGroupId;
    if (!groupId) return;
    let active = true;
    setFetchingSeries(true);
    fetchSeriesBookingsAction(groupId).then((res) => {
      if (active && res.success) {
        setSeriesItems(res.items);
      }
      if (active) setFetchingSeries(false);
    });
    return () => {
      active = false;
    };
  }, [detailItem.booking.recurringGroupId]);

  const formatDate = (value: string) => new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
  const formatTime = (value: string) => new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bratislava" }).format(new Date(value));
  const toDateKey = (val: Date) =>
    `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, "0")}-${String(val.getDate()).padStart(2, "0")}`;

  const bookingsByDateKey = useMemo(() => {
    const map = new Map<string, DetailCalendarItem[]>();
    for (const sItem of seriesItems) {
      const k = toDateKey(new Date(sItem.booking.start));
      const list = map.get(k) || [];
      list.push(sItem);
      map.set(k, list);
    }
    return map;
  }, [seriesItems]);

  const monthCalendarDays = useMemo(() => {
    const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const offset = (firstDay.getDay() + 6) % 7; // Mon=0, Sun=6
    const startGrid = new Date(firstDay);
    startGrid.setDate(startGrid.getDate() - offset);

    const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    const totalNeeded = offset + daysInMonth > 35 ? 42 : 35;

    return Array.from({ length: totalNeeded }, (_, i) => {
      const d = new Date(startGrid);
      d.setDate(d.getDate() + i);
      d.setHours(12, 0, 0, 0);
      return d;
    });
  }, [calendarMonth]);

  const activeSeriesCount = useMemo(() => {
    return seriesItems.filter((item) => item.booking.status !== "cancelled").length;
  }, [seriesItems]);

  const activeBooking = activeItem.booking;
  const isMaintenanceOrAdmin =
    (activeItem.kind === "staff-booking" && (
      activeItem.booking.source === "admin" ||
      activeItem.booking.userRole === "admin" ||
      activeItem.booking.status === "blocked" ||
      Boolean(activeItem.booking.adminBlockType)
    )) ||
    activeBooking.status === "blocked" ||
    Boolean(activeBooking.customerName && (
      activeBooking.customerName.toLowerCase().includes("údržba") ||
      activeBooking.customerName.toLowerCase().includes("rezervácia admin") ||
      activeBooking.customerName.toLowerCase().includes("rezervacia admin") ||
      activeBooking.customerName.toLowerCase().includes("ntc tím") ||
      activeBooking.customerName.toLowerCase().includes("ntc tim")
    ));

  const isStaffDetail = activeItem.kind === "staff-booking";
  const staffBooking = isStaffDetail ? activeItem.booking : undefined;

  // Rozpis hráčov (subSlots) patrí VÝHRADNE tréningom NTC Tímu (alebo kategóriám s povoleným hasPlayerField), NIKDY nie "Rezervácia Admin", "Údržba" ani bežným rezerváciám klientov
  const isNtcTeamBooking = isNtcTeamReservationBlockRow({
    adminBlockType: staffBooking?.adminBlockType,
    customerName: activeBooking.customerName,
    title: activeBooking.title,
  });

  const activeCategory = (categories || DEFAULT_ADMIN_CATEGORIES).find((c) => {
    const rawType = (staffBooking?.adminBlockType || activeBooking.customerName || activeBooking.title || "").toLowerCase();
    return c.name.toLowerCase() === rawType || c.id.toLowerCase() === rawType;
  });

  const categoryAllowsSubSlots = isNtcTeamBooking || (activeCategory ? Boolean(activeCategory.hasPlayerField) : false);

  const canEditSubSlots =
    isStaffDetail &&
    isMaintenanceOrAdmin &&
    categoryAllowsSubSlots &&
    ((accessMode === "staff" && currentRole === "admin") ||
      (currentRole === "ntc_team" && isNtcTeamBooking));

  const isMaintenanceBlock =
    (activeItem.kind === "staff-booking" && (
      activeItem.booking.adminBlockType === "Údržba kurtov" ||
      activeItem.booking.adminBlockType === "maintenance"
    )) ||
    Boolean(activeBooking.customerName && activeBooking.customerName.toLowerCase().includes("údržba")) ||
    Boolean(activeBooking.title && activeBooking.title.toLowerCase().includes("údržba"));

  const isFuture = new Date(activeBooking.start).getTime() > Date.now();
  const isRescheduled = Boolean(activeBooking.isRescheduled);
  const isCancelled = activeBooking.status === "cancelled";
  const isRecurringSeries = Boolean(detailItem.booking.recurringGroupId || activeBooking.recurringGroupId);
  const showRescheduleButton = Boolean(canManage && !isRecurringSeries && isFuture && !isCancelled && onStartReschedule);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4">
      <button aria-label="Zavrieť" className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative max-h-[92vh] w-full overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl transition-all sm:p-6 ${detailItem.booking.recurringGroupId ? "max-w-xl sm:max-w-2xl" : "max-w-md sm:p-8"
        }`}>
        <DialogHeader
          title={isMaintenanceOrAdmin ? "Detail rezervácie kurtu" : "Detail rezervácie"}
          subtitle={formatCourtDisplayName(court) || "Rezervované športovisko"}
          onClose={onClose}
        />

        {isRescheduled && currentRole !== "admin" && (
          <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-900">
            <CalendarSync className="h-4 w-4 shrink-0 text-blue-600" />
            <span>Tento termín bol <b>presunutý</b>. Rezerváciu už nie je možné stornovať, máte však možnosť ju opätovne presunúť.</span>
          </div>
        )}
        {isRescheduled && currentRole === "admin" && (
          <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-900">
            <CalendarSync className="h-4 w-4 shrink-0 text-blue-600" />
            <span>Tento termín bol <b>presunutý</b>. Ako administrátor máte oprávnenie tento termín presunúť aj stornovať.</span>
          </div>
        )}

        {/* Embedded Monthly Recurring Series Calendar in Upper Section */}
        {detailItem.booking.recurringGroupId && (
          <div className="mb-4 rounded-2xl border border-indigo-200/90 bg-indigo-50/60 p-3 sm:p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                  <Repeat className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-indigo-950">Prehľad opakovanej série</span>
                    <span className="rounded-full bg-indigo-200/80 px-2 py-0.5 text-[10px] font-extrabold text-indigo-900">
                      {fetchingSeries ? "..." : `${activeSeriesCount} termínov`}
                    </span>
                  </div>
                  <span className="block text-[11px] text-indigo-700">
                    Kliknutím na dátum zobrazíte detail termínu
                  </span>
                </div>
              </div>

              {/* Month switcher */}
              <div className="flex items-center gap-1 bg-white border border-indigo-200 rounded-xl px-1.5 py-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                  className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                  title="Predchádzajúci mesiac"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 text-xs font-extrabold capitalize text-slate-900 min-w-[95px] text-center">
                  {new Intl.DateTimeFormat("sk-SK", { month: "short", year: "numeric" }).format(calendarMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                  className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                  title="Nasledujúci mesiac"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 7-column Calendar Grid */}
            <div className="rounded-xl border border-indigo-100/80 bg-white p-2 sm:p-2.5 shadow-2xs">
              <div className="grid grid-cols-7 mb-1 text-center text-[10px] font-bold text-slate-400">
                {["Po", "Ut", "St", "Št", "Pi", "So", "Ne"].map((d) => (
                  <div key={d} className="py-0.5">{d}</div>
                ))}
              </div>

              {fetchingSeries ? (
                <div className="flex items-center justify-center py-6 text-xs text-slate-400 gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>Načítavam termíny série...</span>
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {monthCalendarDays.map((cellDate) => {
                    const isCurrentMonth = cellDate.getMonth() === calendarMonth.getMonth();
                    const key = toDateKey(cellDate);
                    const matchingSlots = bookingsByDateKey.get(key) || [];
                    const hasSlot = matchingSlots.length > 0;
                    const slotItem = matchingSlots[0];
                    const isSlotCancelled = slotItem?.booking.status === "cancelled";
                    const isSelected = activeBooking && toDateKey(new Date(activeBooking.start)) === key;
                    const isToday = toDateKey(new Date()) === key;

                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={!hasSlot}
                        onClick={() => {
                          if (slotItem) {
                            setActiveItem(slotItem);
                            setSubSlots(
                              slotItem.kind === "staff-booking" && slotItem.booking.subSlots
                                ? [...slotItem.booking.subSlots]
                                : []
                            );
                            setConfirmReleaseIdx(null);
                            setSubSlotsError(null);
                            setSubSlotsSuccess(false);
                          }
                        }}
                        className={`relative min-h-[46px] sm:min-h-[50px] p-1 rounded-xl flex flex-col justify-between transition border text-left ${!isCurrentMonth
                          ? "opacity-25 bg-slate-50 border-slate-100 cursor-default"
                          : hasSlot
                            ? isSlotCancelled
                              ? "bg-red-50/70 border-red-200 cursor-pointer"
                              : isSelected
                                ? "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500 shadow-xs cursor-pointer"
                                : "bg-emerald-50/70 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-100/50 cursor-pointer shadow-2xs"
                            : "border-slate-100 bg-white cursor-default"
                          }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className={`text-[10px] sm:text-[11px] font-bold leading-none ${hasSlot
                              ? isSlotCancelled
                                ? "text-red-700"
                                : isSelected
                                  ? "text-emerald-950 font-extrabold"
                                  : "text-emerald-900"
                              : isToday
                                ? "text-blue-600 font-extrabold"
                                : "text-slate-400"
                              }`}
                          >
                            {cellDate.getDate()}
                          </span>
                          {isSelected && (
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
                          )}
                        </div>

                        {hasSlot && slotItem && (
                          <div className="w-full mt-0.5">
                            {isSlotCancelled ? (
                              <span className="block truncate rounded bg-red-100 px-0.5 py-0.5 text-[8px] sm:text-[8.5px] font-bold text-red-700 text-center">
                                Uvoľnené
                              </span>
                            ) : (
                              <div className={`rounded px-0.5 py-0.5 text-[8px] sm:text-[8.5px] font-extrabold text-center shadow-2xs flex items-center justify-center gap-0.5 ${isSelected ? "bg-emerald-700 text-white" : "bg-emerald-600 text-white"
                                }`}>
                                <span className="truncate">{formatTime(slotItem.booking.start)}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick action bar */}
            <div className="flex items-center justify-between text-xs pt-0.5">
              {onNavigateToDate ? (
                <button
                  type="button"
                  onClick={() => onNavigateToDate(new Date(activeBooking.start))}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:text-indigo-900 transition cursor-pointer"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Prejsť na tento deň v kalendári ↗</span>
                </button>
              ) : <div />}

              {onOpenSeriesOverview && (
                <button
                  type="button"
                  onClick={() => onOpenSeriesOverview(detailItem.booking.recurringGroupId!)}
                  className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Kompletný zoznam ({seriesItems.length})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {isCancelled && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-center text-xs font-bold text-red-700">
            Tento termín ({formatDate(activeBooking.start)}) bol uvoľnený pre verejnosť.
          </div>
        )}

        <div className="space-y-2.5 sm:space-y-3">
          <Detail icon={Clock3} label="Termín" value={`${formatDate(activeBooking.start)}, ${formatTime(activeBooking.start)} – ${formatTime(activeBooking.end)}`} />
          <Detail
            icon={User}
            label={isMaintenanceOrAdmin ? (activeBooking.clientPlayerName || (activeBooking.customerName && !["údržba kurtov", "udrzba kurtov", "údržba", "udrzba", "rezervácia admin", "rezervacia admin", "tréningy", "treningy", "ntc tím", "ntc tim"].includes(activeBooking.customerName.toLowerCase())) ? "Meno hráča / zverenca" : "Dôvod rezervácie") : "Meno"}
            value={activeBooking.clientPlayerName || activeBooking.customerName || (isMaintenanceOrAdmin ? "Údržba kurtov" : "Neznáme")}
          />
          {activeBooking.phone && !isMaintenanceOrAdmin && <Detail icon={Phone} label="Telefón" value={activeBooking.phone} />}
          {activeBooking.multisportCardsCount && activeBooking.multisportCardsCount > 0 ? (
            <Detail
              icon={CreditCard}
              label="MultiSport karty"
              value={activeBooking.multisportCardsCount === 2 ? "2x MultiSport karta" : "1x MultiSport karta"}
            />
          ) : null}
          {activeBooking.title && activeBooking.title !== activeBooking.customerName && activeBooking.title !== "Údržba" && activeBooking.title !== "Údržba kurtov" && (
            <Detail icon={MessageSquare} label="Poznámka" value={activeBooking.title} />
          )}
        </div>

        {/* Rozpis hráčov (hodinové / časové bloky) IBA pre serverom overené staff detail položky (Admin a NTC Team) */}
        {canEditSubSlots && !isCancelled && (
          <div className="mt-3.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-2xs">
                  <Users className="h-4 w-4" />
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">Rozpis hráčov</h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  const bStart = formatTime(activeBooking.start);
                  const bEnd = formatTime(activeBooking.end);
                  let nextFrom = bStart;
                  if (subSlots.length > 0) {
                    const last = subSlots[subSlots.length - 1];
                    nextFrom = last.to;
                  }
                  setSubSlots([
                    ...subSlots,
                    { from: nextFrom, to: bEnd, player: "" }
                  ]);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs hover:border-slate-300 hover:bg-slate-100 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-slate-500" />
                <span>Pridať hráča</span>
              </button>
            </div>

            {(() => {
              const parseTimeToMin = (tStr: string) => {
                const [h, m] = tStr.split(":").map(Number);
                return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
              };
              const minToTime = (min: number) => {
                const h = Math.floor(min / 60);
                const m = min % 60;
                return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
              };

              const bStartMin = parseTimeToMin(formatTime(activeBooking.start));
              const bEndMin = parseTimeToMin(formatTime(activeBooking.end));

              // Generate all 30-min options from bStartMin to bEndMin
              const allTimeOptions: string[] = [];
              for (let m = bStartMin; m <= bEndMin; m += 30) {
                allTimeOptions.push(minToTime(m));
              }

              return (
                <>
                  {subSlots.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-white rounded-xl p-3 border border-dashed border-slate-200 text-center">
                      Zatiaľ nie sú pridaní žiadni hráči.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {subSlots.map((slot, idx) => {
                        const currentFromMin = parseTimeToMin(slot.from);
                        const currentToMin = parseTimeToMin(slot.to);
                        // Available 'from' options: from bStartMin to bEndMin - 30
                        const fromOptions = allTimeOptions.filter(t => parseTimeToMin(t) < bEndMin);
                        // Available 'to' options: strictly greater than slot.from, up to bEndMin
                        const toOptions = allTimeOptions.filter(t => parseTimeToMin(t) > currentFromMin);
                        const persistedSubSlots =
                          activeItem.kind === "staff-booking" && activeItem.booking.subSlots
                            ? activeItem.booking.subSlots
                            : [];
                        const isUnsavedBlankDraft = !slot.player.trim() && idx >= persistedSubSlots.length;
                        const isConfirmingThisRow = confirmReleaseIdx === idx;

                        const keptPreviewIntervals: string[] = [];
                        if (currentFromMin > bStartMin) {
                          keptPreviewIntervals.push(`${minToTime(bStartMin)}–${slot.from}`);
                        }
                        if (currentToMin < bEndMin) {
                          keptPreviewIntervals.push(`${slot.to}–${minToTime(bEndMin)}`);
                        }

                        return (
                          <div key={idx} className="space-y-1.5">
                            <div className={`flex items-center gap-1.5 bg-white p-2 rounded-xl border shadow-2xs transition ${isConfirmingThisRow ? "border-red-300 ring-2 ring-red-500/10" : "border-slate-200"}`}>
                              <div className="flex items-center gap-1 shrink-0">
                                <select
                                  value={slot.from}
                                  disabled={releasingSubSlot || savingSubSlots}
                                  onChange={(e) => {
                                    const newFrom = e.target.value;
                                    const newFromMin = parseTimeToMin(newFrom);
                                    const updated = [...subSlots];
                                    let newTo = slot.to;
                                    if (parseTimeToMin(newTo) <= newFromMin) {
                                      newTo = minToTime(Math.min(bEndMin, newFromMin + 60));
                                    }
                                    updated[idx] = { ...updated[idx], from: newFrom, to: newTo };
                                    setSubSlots(updated);
                                    setConfirmReleaseIdx(null);
                                  }}
                                  className="w-[74px] rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-xs font-bold text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-hidden cursor-pointer disabled:opacity-50"
                                >
                                  {fromOptions.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                                <span className="text-xs text-slate-400 font-bold">–</span>
                                <select
                                  value={slot.to}
                                  disabled={releasingSubSlot || savingSubSlots}
                                  onChange={(e) => {
                                    const updated = [...subSlots];
                                    updated[idx] = { ...updated[idx], to: e.target.value };
                                    setSubSlots(updated);
                                    setConfirmReleaseIdx(null);
                                  }}
                                  className="w-[74px] rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-xs font-bold text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-hidden cursor-pointer disabled:opacity-50"
                                >
                                  {toOptions.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                placeholder="Meno hráča..."
                                value={slot.player}
                                disabled={releasingSubSlot || savingSubSlots}
                                onChange={(e) => {
                                  const updated = [...subSlots];
                                  updated[idx] = { ...updated[idx], player: e.target.value };
                                  setSubSlots(updated);
                                }}
                                className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-hidden disabled:opacity-50"
                              />
                              <button
                                type="button"
                                disabled={releasingSubSlot || savingSubSlots}
                                onClick={() => {
                                  setSubSlotsError(null);
                                  setSubSlotsSuccess(false);
                                  if (isUnsavedBlankDraft) {
                                    setSubSlots(subSlots.filter((_, i) => i !== idx));
                                    setConfirmReleaseIdx(null);
                                    return;
                                  }
                                  setConfirmReleaseIdx((prev) => (prev === idx ? null : idx));
                                }}
                                className={`p-1.5 rounded-lg transition cursor-pointer shrink-0 disabled:opacity-50 ${isConfirmingThisRow
                                  ? "bg-red-100 text-red-700"
                                  : "text-slate-400 hover:text-red-600 hover:bg-red-50"
                                  }`}
                                title="Vymazať hráča a uvoľniť jeho čas do kalendára"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {isConfirmingThisRow && (
                              <div className="rounded-xl border border-red-200 bg-white p-3 text-xs shadow-xs space-y-2">
                                <div className="text-slate-800 leading-relaxed">
                                  <strong className="block font-bold text-red-700">
                                    Uvoľniť čas {slot.from} – {slot.to} do kalendára pre verejnosť?
                                  </strong>
                                  {keptPreviewIntervals.length > 0 ? (
                                    <span className="block mt-0.5 text-[11px] text-slate-600">
                                      Čas <b>{slot.from}–{slot.to}</b> bude opäť voľný na rezerváciu. Zvyšné časti{" "}
                                      <b>({keptPreviewIntervals.join(" a ")})</b> zostanú nepretržite rezervované.
                                    </span>
                                  ) : (
                                    <span className="block mt-0.5 text-[11px] text-slate-600">
                                      Tento čas pokrýva celú rezerváciu — kurt sa v čase <b>{slot.from}–{slot.to}</b> kompletne uvoľní pre verejnosť.
                                    </span>
                                  )}
                                  {currentToMin - currentFromMin < 60 && (
                                    <span className="block mt-1 text-[10.5px] font-semibold text-amber-700">
                                      Poznámka: Bežní klienti si vedia rezervovať kurt minimálne na 1 hodinu (60 min.).
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  <button
                                    type="button"
                                    disabled={releasingSubSlot}
                                    onClick={async () => {
                                      setSubSlotsError(null);
                                      setSubSlotsSuccess(false);

                                      const remaining = subSlots.filter((_, i) => i !== idx);
                                      for (let i = 0; i < remaining.length; i++) {
                                        const rem = remaining[i];
                                        if (!rem.player.trim()) continue;
                                        const rf = parseTimeToMin(rem.from);
                                        const rt = parseTimeToMin(rem.to);
                                        if (rt <= rf) {
                                          setSubSlotsError(`Čas ukončenia (${rem.to}) musí byť neskorší ako začiatok (${rem.from}) pre hráča "${rem.player}".`);
                                          return;
                                        }
                                        if (rf < currentToMin && rt > currentFromMin) {
                                          setSubSlotsError(`Zostávajúci hráč "${rem.player}" (${rem.from}–${rem.to}) sa prekrýva s uvoľňovaným časom ${slot.from}–${slot.to}. Najprv upravte jeho čas.`);
                                          return;
                                        }
                                      }

                                      setReleasingSubSlot(true);
                                      const res = await releaseBookingSubSlotAction({
                                        bookingId: activeBooking.id,
                                        releaseFrom: slot.from,
                                        releaseTo: slot.to,
                                        remainingSubSlots: remaining.filter((r) => r.player.trim().length > 0),
                                      });
                                      setReleasingSubSlot(false);

                                      if (!res.success) {
                                        setSubSlotsError(res.error || "Nepodarilo sa uvoľniť zvolený čas.");
                                        return;
                                      }

                                      setConfirmReleaseIdx(null);
                                      if (onSubSlotReleased) {
                                        onSubSlotReleased(res);
                                      } else {
                                        onClose();
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs hover:bg-red-700 transition disabled:opacity-50 cursor-pointer"
                                  >
                                    {releasingSubSlot ? (
                                      <>
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        <span>Uvoľňujem čas...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Trash2 className="h-3 w-3" />
                                        <span>Uvoľniť {slot.from}–{slot.to} pre verejnosť</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={releasingSubSlot}
                                    onClick={() => {
                                      setSubSlots(subSlots.filter((_, i) => i !== idx));
                                      setConfirmReleaseIdx(null);
                                    }}
                                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                                    title="Odstráni iba riadok z rozpisu; po kliknutí na Uložiť rozpis hráčov zostane kurt rezervovaný"
                                  >
                                    Iba zmazať meno z rozpisu
                                  </button>

                                  <button
                                    type="button"
                                    disabled={releasingSubSlot}
                                    onClick={() => setConfirmReleaseIdx(null)}
                                    className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
                                  >
                                    Zrušiť
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {subSlotsError && (
                    <p className="text-[11px] font-semibold text-red-600 bg-red-50 p-2 rounded-lg border border-red-200">
                      {subSlotsError}
                    </p>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      disabled={savingSubSlots || releasingSubSlot}
                      onClick={async () => {
                        setSavingSubSlots(true);
                        setSubSlotsError(null);
                        setSubSlotsSuccess(false);

                        // Client-side validation:
                        for (let i = 0; i < subSlots.length; i++) {
                          const s = subSlots[i];
                          if (!s.player.trim()) {
                            setSubSlotsError(`Zadajte meno hráča pre riadok ${i + 1} (${s.from}–${s.to}).`);
                            setSavingSubSlots(false);
                            return;
                          }
                          const fMin = parseTimeToMin(s.from);
                          const tMin = parseTimeToMin(s.to);
                          if (tMin <= fMin) {
                            setSubSlotsError(`Čas ukončenia (${s.to}) musí byť neskorší ako začiatok (${s.from}) pre hráča "${s.player}".`);
                            setSavingSubSlots(false);
                            return;
                          }
                          if (fMin < bStartMin || tMin > bEndMin) {
                            setSubSlotsError(`Čas ${s.from}–${s.to} musí byť v rámci trvania rezervácie (${formatTime(activeBooking.start)}–${formatTime(activeBooking.end)}).`);
                            setSavingSubSlots(false);
                            return;
                          }
                        }

                        const res = await updateBookingSubSlotsAction(activeBooking.id, subSlots);
                        setSavingSubSlots(false);

                        if (res.success) {
                          const cleanSlots = subSlots.filter(s => s.player && s.player.trim().length > 0);
                          if (onSubSlotsUpdated) {
                            onSubSlotsUpdated(activeBooking.id, cleanSlots);
                          }
                          onClose();
                        } else {
                          setSubSlotsError(res.error || "Nepodarilo sa uložiť rozpis.");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition disabled:opacity-50 cursor-pointer"
                    >
                      {savingSubSlots ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Ukladám...
                        </>
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" /> Uložiť rozpis hráčov
                        </>
                      )}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {showRescheduleButton && onStartReschedule && (
          <button
            type="button"
            onClick={() => onStartReschedule(activeItem)}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-slate-50 sm:mt-5 sm:px-5 sm:text-sm cursor-pointer"
          >
            <CalendarSync className="h-4 w-4 text-slate-600" /> Presunúť termín rezervácie
          </button>
        )}

        {canManage && (!isRescheduled || currentRole === "admin") && !isCancelled && canCancel && (
          <button onClick={() => onDelete(activeItem)} className={`${showRescheduleButton ? "mt-2.5" : "mt-4 sm:mt-5"} inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100 sm:px-5 sm:text-sm cursor-pointer`}>
            <Trash2 className="h-4 w-4" /> {isMaintenanceBlock ? "Odblokovať kurt" : "Vymazať rezerváciu"}
          </button>
        )}
        {canManage && !isRescheduled && !isCancelled && !canCancel && currentRole !== "admin" && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-center text-xs font-semibold text-amber-800 sm:px-4 sm:text-sm">
            Rezerváciu už nie je možné zrušiť. Zrušenie je povolené iba viac ako {cancellationDeadlineHours} hodín pred začiatkom.
          </p>
        )}
        {canManage && isRescheduled && currentRole !== "admin" && (
          <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center text-xs text-slate-600">
            Presunutú rezerváciu nie je možné zrušiť za refundáciu kreditu. Môžete ju kedykoľvek presunúť na iný termín.
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 sm:px-5 sm:text-sm cursor-pointer"
        >
          Zavrieť okno
        </button>
      </div>
    </div>
  );
}

export function RescheduleConfirmDialog({
  booking,
  court,
  targetCourt,
  targetDate,
  targetHour,
  durationMinutes,
  loading,
  error,
  onCancel,
  onConfirm,
}: {
  booking: OwnBookingDto | Booking;
  court?: Court;
  targetCourt?: Court;
  targetDate: Date;
  targetHour: number;
  durationMinutes: number;
  loading: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useModalBackDismiss(true, () => {
    if (!loading) onCancel();
  });
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const formatDate = (value: string | Date) => new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
  const formatTime = (value: string | Date) => new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bratislava" }).format(new Date(value));

  const targetStart = new Date(targetDate);
  targetStart.setHours(targetHour, 0, 0, 0);
  const targetEnd = new Date(targetStart.getTime() + durationMinutes * 60000);

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={loading ? undefined : onCancel} />
      <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl bg-white p-5 shadow-2xl sm:p-7 border border-slate-200">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 sm:h-12 sm:w-12">
              <CalendarSync className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-950 sm:text-xl">Presun rezervácie</h3>
              <p className="text-xs text-slate-500">Potvrďte presun na nový voľný termín</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loading ? undefined : onCancel}
            disabled={loading}
            className="shrink-0 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* Comparison card */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Pôvodný termín</span>
            <div className="mt-1 flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-slate-700">{formatCourtDisplayName(court)}</span>
              <span className="font-bold text-slate-900 line-through decoration-slate-400">
                {formatDate(booking.start)}, {formatTime(booking.start)} – {formatTime(booking.end)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center py-1 text-emerald-600">
            <ArrowRight className="h-5 w-5" />
          </div>

          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-emerald-700">Nový termín</span>
            <div className="mt-1 flex items-center justify-between text-xs sm:text-sm">
              <span className="font-bold text-emerald-950">{formatCourtDisplayName(targetCourt)}</span>
              <span className="font-extrabold text-emerald-800">
                {formatDate(targetStart)}, {formatTime(targetStart)} – {formatTime(targetEnd)}
              </span>
            </div>
          </div>
        </div>

        {/* Pricing notice */}
        <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs sm:text-sm">
          <span className="font-medium text-emerald-900">Doplatok za zmenu:</span>
          <b className="text-base font-extrabold text-emerald-700">0,00 €</b>
        </div>

        {/* Important cancellation policy reminder */}
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
          <p className="font-semibold">Dôležité upozornenie:</p>
          <p className="mt-1 text-[11.5px] leading-relaxed">
            Presunutá rezervácia stráca možnosť byť zrušená (stornovaná za refundáciu kreditu). V prípade zmeny plánov ju však budete môcť kedykoľvek opätovne presunúť na iný termín.
          </p>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-200 py-3 text-xs font-bold text-slate-700 transition-all duration-150 hover:bg-slate-50 active:scale-[0.95] active:translate-y-[1px] active:bg-slate-100 disabled:opacity-50 sm:text-sm cursor-pointer"
          >
            Späť do kalendára
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white shadow-md shadow-emerald-700/20 transition hover:bg-emerald-700 disabled:opacity-50 sm:text-sm cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarSync className="h-4 w-4" />}
            {loading ? "Presúvam..." : "Potvrdiť presun"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DeleteDialog({
  loading,
  error,
  isSeries,
  onCancel,
  onConfirm
}: {
  loading: boolean;
  error?: string;
  isSeries?: boolean;
  onCancel: () => void;
  onConfirm: (deleteEntireSeries: boolean) => void;
}) {
  useModalBackDismiss(true, () => {
    if (!loading) onCancel();
  });
  const [deleteSeries, setDeleteSeries] = useState(false);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative max-h-[90vh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-12 sm:w-12">
            <Trash2 className="h-5 w-5" />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="shrink-0 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-50"
            aria-label="Zavrieť"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <h3 className="text-lg font-bold text-slate-950 sm:text-xl">Vymazať rezerváciu?</h3>
        <p className="mt-2 text-xs leading-5 text-slate-600 sm:text-sm sm:leading-6">
          Táto rezervácia bude vymazaná z kalendára. Naozaj chcete pokračovať?
        </p>

        {isSeries && (
          <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs space-y-2.5">
            <span className="font-bold text-indigo-950 block">Táto rezervácia je súčasťou série / skupinovej blokácie:</span>
            <label className="flex items-center gap-2.5 text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="deleteScope"
                checked={!deleteSeries}
                onChange={() => setDeleteSeries(false)}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span>Vymazať <b>iba tento jeden kurt / termín</b></span>
            </label>
            <label className="flex items-center gap-2.5 text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="deleteScope"
                checked={deleteSeries}
                onChange={() => setDeleteSeries(true)}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span>Vymazať <b>celú sériu</b> (iba budúce termíny, odohrané zostanú)</span>
            </label>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-3">
          <button
            type="button"
            autoFocus
            disabled={loading}
            onClick={onCancel}
            className="rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-50 sm:px-4 sm:py-3 sm:text-sm cursor-pointer"
          >
            Ponechať
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onConfirm(deleteSeries)}
            className="rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs font-bold text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:opacity-50 sm:px-4 sm:py-3 sm:text-sm cursor-pointer"
          >
            {loading ? "Mazanie..." : (deleteSeries ? "Vymazať sériu" : "Vymazať")}
          </button>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={onCancel}
          className="mt-2.5 inline-flex w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 sm:px-4 sm:py-2.5 sm:text-sm cursor-pointer"
        >
          Zavrieť
        </button>
      </div>
    </div>
  );
}

function DialogHeader({ title, subtitle, onClose }: { title: string; subtitle: string; onClose: () => void }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3 sm:mb-6 sm:gap-4">
      <div>
        <h2 className="text-xl font-bold text-slate-950 sm:text-2xl">{title}</h2>
        <p className="mt-0.5 text-xs text-slate-500 sm:mt-1 sm:text-sm">{subtitle}</p>
      </div>
      <button onClick={onClose} className="shrink-0 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 sm:p-2" aria-label="Zavrieť">
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-[11px] font-medium text-slate-500 sm:text-xs">{label}</span>
      <strong className="mt-0.5 block text-xs text-slate-950 sm:mt-1 sm:text-sm">{value}</strong>
    </div>
  );
}

function Detail({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-3.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-2xs">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium text-slate-500 sm:text-xs">{label}</span>
        <strong className="mt-0.5 block truncate text-xs text-slate-950 sm:mt-1 sm:text-sm">{value}</strong>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, value, onChange, type = "text", placeholder }: { icon: typeof Phone; label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-700 sm:mb-2 sm:text-sm">{label}</span>
      <div className="relative">
        <Icon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 sm:left-4" />
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-xs text-slate-950 outline-none transition placeholder:text-slate-400 hover:bg-white focus:border-emerald-400 focus:bg-emerald-50/40 focus:ring-4 focus:ring-emerald-500/15 sm:py-3 sm:pl-11 sm:pr-4 sm:text-sm"
        />
      </div>
    </label>
  );
}

export function SeriesOverviewDialog({
  recurringGroupId,
  courtName,
  courts,
  canManageSeries = true,
  onClose,
  onSelectDate,
  onCancelSingleBooking,
  onCancelEntireSeries,
}: {
  recurringGroupId: string;
  courtName?: string;
  courts?: Court[];
  canManageSeries?: boolean;
  onClose: () => void;
  onSelectDate: (date: Date) => void;
  onCancelSingleBooking: (bookingId: string) => Promise<void>;
  onCancelEntireSeries: (recurringGroupId: string, selectedTargetItem?: DetailCalendarItem | null) => Promise<void>;
}) {
  useModalBackDismiss(true, onClose);
  const [seriesItems, setSeriesItems] = useState<DetailCalendarItem[]>([]);
  const seriesBookings = useMemo(() => seriesItems.map((i) => i.booking), [seriesItems]);
  const [fetching, setFetching] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [confirmDeleteSeries, setConfirmDeleteSeries] = useState(false);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [selectedSlot, setSelectedSlot] = useState<(OwnBookingDto | Booking) | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const loadSeries = async () => {
    setFetching(true);
    const res = await fetchSeriesBookingsAction(recurringGroupId);
    if (res.success) {
      const extracted = res.items.map((item) => item.booking);
      setSeriesItems(res.items);
      if (extracted.length > 0) {
        const first = new Date(extracted[0].start);
        setCalendarMonth(new Date(first.getFullYear(), first.getMonth(), 1));
        setSelectedSlot(extracted[0]);
      }
    }
    setFetching(false);
  };

  useEffect(() => {
    loadSeries();
  }, [recurringGroupId]);

  const effectiveCourtName =
    courtName ||
    (seriesBookings.length > 0 && seriesBookings[0].courtId && courts
      ? formatCourtDisplayName(courts.find((c) => c.id === seriesBookings[0].courtId))
      : "Kurt");

  const activeBookings = seriesBookings.filter((b) => b.status !== "cancelled");
  const upcomingActiveBookings = activeBookings.filter((b) => new Date(b.end).getTime() > Date.now());
  const cancelledBookings = seriesBookings.filter((b) => b.status === "cancelled");
  const firstBooking = seriesBookings[0];
  const lastBooking = seriesBookings[seriesBookings.length - 1];

  const formatDate = (val: string | Date) =>
    new Intl.DateTimeFormat("sk-SK", { weekday: "short", day: "numeric", month: "numeric", year: "numeric" }).format(new Date(val));
  const formatTime = (val: string | Date) =>
    new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bratislava" }).format(new Date(val));
  const toDateKey = (val: Date) =>
    `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, "0")}-${String(val.getDate()).padStart(2, "0")}`;

  const handleCancelOne = async (bookingId: string) => {
    if (!confirm("Naozaj chcete uvoľniť tento konkrétny termín? Kurt sa uvoľní pre verejnosť, ostatné termíny série zostanú zachované.")) return;
    setActionLoadingId(bookingId);
    await onCancelSingleBooking(bookingId);
    await loadSeries();
    setActionLoadingId(null);
  };

  const handleDeleteAll = async () => {
    setActionLoadingId("all");
    const activeItems = seriesItems.filter((i) => i.booking.status !== "cancelled");
    const selectedItem = selectedSlot && selectedSlot.status !== "cancelled" ? seriesItems.find((i) => i.booking.id === selectedSlot.id) ?? activeItems[0] ?? null : activeItems[0] ?? null;
    await onCancelEntireSeries(recurringGroupId, selectedItem);
    setActionLoadingId(null);
    onClose();
  };

  // Monthly calendar calculations
  const monthCalendarDays = useMemo(() => {
    const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const offset = (firstDay.getDay() + 6) % 7; // Mon=0
    const startGrid = new Date(firstDay);
    startGrid.setDate(startGrid.getDate() - offset);

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(startGrid);
      d.setDate(d.getDate() + i);
      d.setHours(12, 0, 0, 0);
      return d;
    });
  }, [calendarMonth]);

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[94vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6 flex flex-col">
        {/* Header */}
        <div className="mb-3.5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 sm:h-12 sm:w-12">
              <Repeat className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-950 sm:text-xl">
                  Prehľad opakovanej série
                </h2>
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
                  {activeBookings.length} termínov
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {firstBooking?.customerName ? `Hráč: ${firstBooking.customerName} • ` : ""}
                {effectiveCourtName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* View Switcher Tabs & Quick stats */}
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${viewMode === "calendar"
                ? "bg-white text-indigo-950 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
                }`}
            >
              <Calendar className="h-3.5 w-3.5 text-indigo-600" />
              <span>Mesačný kalendár</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${viewMode === "list"
                ? "bg-white text-indigo-950 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
                }`}
            >
              <List className="h-3.5 w-3.5 text-indigo-600" />
              <span>Zoznam termínov ({seriesBookings.length})</span>
            </button>
          </div>

          {firstBooking && lastBooking && (
            <span className="text-[11px] text-slate-500">
              Trvanie: <b>{formatDate(firstBooking.start)}</b> až <b>{formatDate(lastBooking.start)}</b>
            </span>
          )}
        </div>

        {/* View Mode 1: Graphical Monthly Calendar */}
        {viewMode === "calendar" && (
          <div className="space-y-3">
            {/* Month Navigator Header */}
            <div className="flex items-center justify-between rounded-2xl bg-indigo-50/70 border border-indigo-100 px-3 py-2">
              <button
                type="button"
                onClick={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                className="rounded-xl border border-indigo-200 bg-white p-1.5 text-indigo-900 shadow-2xs hover:bg-indigo-50 transition cursor-pointer"
                title="Predchádzajúci mesiac"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="text-center">
                <span className="block text-sm font-extrabold capitalize text-indigo-950">
                  {new Intl.DateTimeFormat("sk-SK", { month: "long", year: "numeric" }).format(calendarMonth)}
                </span>
                <span className="block text-[10px] text-indigo-600 font-medium">
                  Kliknutím na termín zobrazíte detail dňa
                </span>
              </div>

              <button
                type="button"
                onClick={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                className="rounded-xl border border-indigo-200 bg-white p-1.5 text-indigo-900 shadow-2xs hover:bg-indigo-50 transition cursor-pointer"
                title="Nasledujúci mesiac"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* 7-column Calendar Grid */}
            <div className="rounded-2xl border border-slate-200 bg-white p-2 sm:p-3 shadow-2xs">
              <div className="grid grid-cols-7 mb-1.5 text-center text-[11px] font-bold text-slate-400">
                {["Po", "Ut", "St", "Št", "Pi", "So", "Ne"].map((d) => (
                  <div key={d} className="py-1">{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthCalendarDays.map((cellDate) => {
                  const isCurrentMonth = cellDate.getMonth() === calendarMonth.getMonth();
                  const key = toDateKey(cellDate);
                  const matchingSlots = seriesBookings.filter((b) => toDateKey(new Date(b.start)) === key);
                  const hasSlot = matchingSlots.length > 0;
                  const firstSlot = matchingSlots[0];
                  const isCancelled = firstSlot?.status === "cancelled";
                  const isPast = firstSlot && new Date(firstSlot.start).getTime() < Date.now();
                  const isSelected = selectedSlot && toDateKey(new Date(selectedSlot.start)) === key;

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!hasSlot}
                      onClick={() => hasSlot && setSelectedSlot(firstSlot)}
                      className={`relative min-h-[52px] sm:min-h-[58px] p-1 rounded-xl flex flex-col justify-between transition border text-left ${!isCurrentMonth
                        ? "opacity-30 bg-slate-50 border-slate-100"
                        : hasSlot
                          ? isCancelled
                            ? "bg-red-50/70 border-red-200 cursor-pointer"
                            : isSelected
                              ? "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500 shadow-xs cursor-pointer"
                              : "bg-emerald-50/60 border-emerald-300 hover:border-emerald-500 hover:bg-emerald-100/50 cursor-pointer shadow-2xs"
                          : "border-slate-100 bg-white cursor-default"
                        }`}
                    >
                      <span className={`text-[11px] font-bold leading-none ${hasSlot
                        ? isCancelled
                          ? "text-red-700"
                          : "text-emerald-950 font-extrabold"
                        : "text-slate-500"
                        }`}>
                        {cellDate.getDate()}
                      </span>

                      {hasSlot && (
                        <div className="w-full mt-0.5">
                          {isCancelled ? (
                            <span className="block truncate rounded bg-red-100 px-1 py-0.5 text-[9px] font-bold text-red-700 text-center">
                              Uvoľnené
                            </span>
                          ) : (
                            <div className="rounded bg-emerald-600 px-1 py-0.5 text-[9px] font-extrabold text-white text-center shadow-2xs flex items-center justify-center gap-0.5">
                              <Clock3 className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{formatTime(firstSlot.start)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Slot Detailed Action Box */}
            {selectedSlot ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 sm:p-3.5 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-slate-950">
                        {formatDate(selectedSlot.start)}
                      </span>
                      <span className="text-xs font-bold text-emerald-800">
                        {formatTime(selectedSlot.start)} – {formatTime(selectedSlot.end)}
                      </span>
                      {selectedSlot.status === "cancelled" ? (
                        <span className="rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                          Uvoľnené pre verejnosť
                        </span>
                      ) : (
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Aktívny termín
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      Športovisko: <b>{effectiveCourtName}</b> {selectedSlot.customerName ? `• ${selectedSlot.customerName}` : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDate(new Date(selectedSlot.start));
                        onClose();
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer shadow-2xs"
                    >
                      Prejsť v kalendári ↗
                    </button>

                    {canManageSeries && selectedSlot.status !== "cancelled" && new Date(selectedSlot.start).getTime() > Date.now() && (
                      <button
                        type="button"
                        disabled={actionLoadingId === selectedSlot.id}
                        onClick={() => handleCancelOne(selectedSlot.id)}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 transition cursor-pointer shadow-2xs disabled:opacity-50"
                      >
                        {actionLoadingId === selectedSlot.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Uvoľniť termín"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-center text-xs text-slate-400 py-1">
                Vyberte kliknutím zelený termín v kalendári vyššie pre akcie s daným dňom.
              </p>
            )}
          </div>
        )}

        {/* View Mode 2: List of all slots */}
        {viewMode === "list" && (
          <div className="flex-1 overflow-y-auto max-h-[360px] rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {fetching ? (
              <div className="flex items-center justify-center p-8 text-xs text-slate-400 gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Načítavam termíny série...</span>
              </div>
            ) : seriesBookings.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                V tejto sérii sa nenašli žiadne termíny.
              </div>
            ) : (
              seriesBookings.map((b, idx) => {
                const bStart = new Date(b.start);
                const isPast = bStart.getTime() < Date.now();
                const isCancelled = b.status === "cancelled";
                const isLoading = actionLoadingId === b.id;

                return (
                  <div
                    key={b.id || idx}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 gap-2.5 transition ${isCancelled
                      ? "bg-slate-50/80 opacity-60"
                      : isPast
                        ? "bg-slate-50/40"
                        : "hover:bg-indigo-50/30"
                      }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">
                        {idx + 1}.
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            {formatDate(b.start)}
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            {formatTime(b.start)} – {formatTime(b.end)}
                          </span>
                          {courts && (
                            <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {formatCourtDisplayName(courts.find((c) => c.id === b.courtId))}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {isCancelled ? (
                            <span className="rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                              Uvoľnené pre verejnosť
                            </span>
                          ) : isPast ? (
                            <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Uplynulý termín
                            </span>
                          ) : (
                            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Aktívny termín
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDate(new Date(b.start));
                          onClose();
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 transition cursor-pointer shadow-2xs"
                        title="Prejsť na tento deň v kalendári"
                      >
                        Prejsť v kalendári ↗
                      </button>

                      {canManageSeries && !isCancelled && !isPast && (
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => handleCancelOne(b.id)}
                          className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition cursor-pointer shadow-2xs disabled:opacity-50"
                          title="Uvoľniť kurt na tento termín (napr. pri turnaji hráča)"
                        >
                          {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : "Uvoľniť termín"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          {!canManageSeries || upcomingActiveBookings.length === 0 ? (
            <div />
          ) : confirmDeleteSeries ? (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-red-700 font-bold">Zrušiť všetky budúce termíny série?</span>
              <button
                type="button"
                disabled={actionLoadingId === "all"}
                onClick={handleDeleteAll}
                className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer shadow-xs"
              >
                {actionLoadingId === "all" ? "Ruším budúce termíny..." : "Áno, zrušiť budúce"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteSeries(false)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                Nie
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteSeries(true)}
              className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline cursor-pointer py-1"
            >
              Zrušiť budúce termíny série ({upcomingActiveBookings.length})
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl border border-slate-200 px-5 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Zavrieť
          </button>
        </div>
      </div>
    </div>
  );
}

const FULL_DAY_SPORT_OPTIONS: Array<{ id: SportType; label: string; courtsInfo: string; fullRow?: boolean }> = [
  { id: "badminton", label: "Bedminton", courtsInfo: "10 kurtov (07:00 – 22:00)" },
  { id: "squash", label: "Squash", courtsInfo: "4 kurty (07:00 – 22:00)" },
  {
    id: "tennis",
    label: "Tenis indoor (iba Center 1 – 3)",
    courtsInfo: "3 kurty: Center1, Center2, Center3 (07:00 – 22:00) • Kurt 1–3 zostávajú voľné",
    fullRow: true,
  },
];

export function FullDayBlockDialog({
  initialDateKey,
  categories,
  onClose,
  onSuccess,
}: {
  initialDateKey: string;
  categories?: AdminReservationCategory[];
  onClose: () => void;
  onSuccess: (result: Extract<CreateFullDayBlockResult, { success: true }>) => void;
}) {
  const [loading, setLoading] = useState(false);
  useModalBackDismiss(true, () => {
    if (!loading) onClose();
  });

  const availableCategories = useMemo(() => {
    return categories && categories.length > 0 ? categories : DEFAULT_ADMIN_CATEGORIES;
  }, [categories]);

  const defaultCategory = useMemo(() => {
    return (
      availableCategories.find((c) => /podujat|turnaj|akci/i.test(c.name)) ||
      availableCategories.find((c) => c.name.toLowerCase() === "rezervácia admin") ||
      availableCategories[0]
    );
  }, [availableCategories]);

  const [isMultiDay, setIsMultiDay] = useState(false);
  const [startDate, setStartDate] = useState(initialDateKey);
  const [endDate, setEndDate] = useState(initialDateKey);
  const [selectedSports, setSelectedSports] = useState<SportType[]>([
    "badminton",
    "squash",
    "tennis",
  ]);
  const [blockType, setBlockType] = useState<string>(defaultCategory?.name || "Rezervácia Admin");
  const [categoryOpen, setCategoryOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement | null>(null);
  const [eventTitle, setEventTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<FullDayBlockConflictItem[] | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (!categoryOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target as Node)
      ) {
        setCategoryOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCategoryOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [categoryOpen]);

  const selectedCategoryObj = useMemo(() => {
    const lower = blockType.toLowerCase();
    return (
      availableCategories.find((c) => c.name.toLowerCase() === lower || c.id.toLowerCase() === lower) ||
      availableCategories[0]
    );
  }, [availableCategories, blockType]);

  const allSportsSelected = selectedSports.length === FULL_DAY_SPORT_OPTIONS.length;

  const toggleSport = (sportId: SportType) => {
    setConflicts(null);
    setError(null);
    setSelectedSports((prev) =>
      prev.includes(sportId) ? prev.filter((s) => s !== sportId) : [...prev, sportId]
    );
  };

  const selectAllSports = () => {
    setConflicts(null);
    setError(null);
    setSelectedSports(FULL_DAY_SPORT_OPTIONS.map((s) => s.id));
  };

  const formatConflictTime = (startIso: string, endIso: string) => {
    const dFmt = new Intl.DateTimeFormat("sk-SK", {
      timeZone: "Europe/Bratislava",
      day: "numeric",
      month: "numeric",
    }).format(new Date(startIso));
    const tFmt = (iso: string) =>
      new Intl.DateTimeFormat("sk-SK", {
        timeZone: "Europe/Bratislava",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    return `${dFmt} ${tFmt(startIso)} – ${tFmt(endIso)}`;
  };

  const executeBlock = async (resolution: "auto" | "block_around" | "cancel_and_refund") => {
    if (selectedSports.length === 0) {
      setError("Vyberte aspoň jeden šport / priestor na zablokovanie.");
      return;
    }
    const effectiveEnd = isMultiDay ? endDate : startDate;
    if (effectiveEnd < startDate) {
      setError("Dátum ukončenia nemôže byť pred dátumom začiatku.");
      return;
    }

    setLoading(true);
    setError(null);

    const res = await createFullDayBlockAction({
      startDate,
      endDate: effectiveEnd,
      sports: selectedSports,
      eventTitle: eventTitle.trim() || blockType,
      adminBlockType: blockType,
      conflictResolution: resolution,
    });

    setLoading(false);

    if (res.success) {
      onSuccess(res);
      return;
    }

    if (res.code === "CONFLICTS_FOUND" && res.conflicts) {
      setConflicts(res.conflicts);
      return;
    }

    setError(res.error || "Celodennú blokáciu sa nepodarilo vytvoriť.");
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4">
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-xs"
        onClick={() => {
          if (!loading) onClose();
        }}
      />
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs">
              <Lock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-950 leading-snug">
                Celodenná blokácia priestorov
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-snug">
                Hromadné uzavretie kurtov pre podujatie alebo akciu v NTC.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="shrink-0 rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700 transition active:scale-95 cursor-pointer"
            aria-label="Zavrieť"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4">
          {/* 1. Dátum akcie */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-bold text-slate-700">Termín akcie</span>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setIsMultiDay(false);
                    setEndDate(startDate);
                    setConflicts(null);
                    setError(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${!isMultiDay ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                  1 deň
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMultiDay(true);
                    setConflicts(null);
                    setError(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${isMultiDay ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                  Viac dní
                </button>
              </div>
            </div>

            {!isMultiDay ? (
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setEndDate(e.target.value);
                  setConflicts(null);
                  setError(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
              />
            ) : (
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2.5">
                <div>
                  <span className="block text-[11px] font-semibold text-slate-500 mb-1">Od</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setStartDate(nextStart);
                      if (endDate < nextStart) setEndDate(nextStart);
                      setConflicts(null);
                      setError(null);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-semibold text-slate-500 mb-1">Do (max. 14 dní)</span>
                  <input
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setConflicts(null);
                      setError(null);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. Kategória (farba) a Názov akcie — umiestnené v hornej časti modalu, aby rozbalený dropdown mal vždy dostatok miesta a nikdy sa neorezal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            <div ref={categoryDropdownRef} className="relative">
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Kategória (farba)</span>
              <button
                type="button"
                aria-expanded={categoryOpen}
                aria-haspopup="listbox"
                onClick={() => setCategoryOpen((p) => !p)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold text-slate-900 transition cursor-pointer ${
                  categoryOpen
                    ? "border-slate-400 bg-white ring-2 ring-slate-900/5"
                    : "border-slate-200 bg-slate-50 hover:bg-white"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3.5 w-3.5 rounded border shrink-0"
                    style={{
                      backgroundColor: selectedCategoryObj?.color || "#BAE6FD",
                      borderColor: selectedCategoryObj?.border || "#7DD3FC",
                    }}
                  />
                  <span className="truncate">{selectedCategoryObj?.name || blockType}</span>
                </span>
                <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-150 ${categoryOpen ? "rotate-180 text-slate-700" : ""}`} />
              </button>

              {categoryOpen && (
                <div
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-48 sm:max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl ring-1 ring-slate-950/5"
                >
                  {availableCategories.map((cat) => {
                    const isSelected = cat.name.toLowerCase() === blockType.toLowerCase();
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setBlockType(cat.name);
                          setCategoryOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs text-left transition cursor-pointer ${
                          isSelected
                            ? "bg-slate-100 text-slate-950 font-bold"
                            : "text-slate-700 font-semibold hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3.5 w-3.5 rounded border shrink-0"
                            style={{ backgroundColor: cat.color, borderColor: cat.border }}
                          />
                          <span className="truncate">{cat.name}</span>
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-slate-900" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Názov akcie</span>
              <input
                type="text"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Napr. Firemné podujatie / Turnaj"
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
              />
            </div>
          </div>

          {/* 3. Výber priestorov */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-bold text-slate-700">Priestory na zablokovanie</span>
              {!allSportsSelected && (
                <button
                  type="button"
                  onClick={selectAllSports}
                  className="text-[11px] font-bold text-slate-700 underline hover:text-slate-950 cursor-pointer"
                >
                  Vybrať všetky priestory (17 kurtov)
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
              {FULL_DAY_SPORT_OPTIONS.map((opt) => {
                const checked = selectedSports.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-2 sm:gap-2.5 rounded-2xl border p-2.5 cursor-pointer transition select-none ${
                      opt.fullRow ? "min-[420px]:col-span-2" : ""
                    } ${
                      checked
                        ? "border-slate-900 bg-slate-900/[0.04] text-slate-950 shadow-2xs"
                        : "border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-slate-100/70"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSport(opt.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-slate-900 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold leading-tight">{opt.label}</span>
                      <span className="block text-[10.5px] leading-snug text-slate-500 mt-0.5">{opt.courtsInfo}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 4. Varovanie pri existujúcich rezerváciách */}
          {conflicts && conflicts.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950">
                  <strong className="block font-bold">
                    Na vybraný termín už existujú rezervácie ({conflicts.length}):
                  </strong>
                  <span className="text-[11px] text-amber-800">
                    Zvoľte, či chcete zablokovať voľné hodiny okolo nich, alebo ich zrušiť s vrátením kreditu.
                  </span>
                </div>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-xl border border-amber-200/90 bg-white divide-y divide-slate-100 text-[11px]">
                {conflicts.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <strong className="font-bold text-slate-900">{c.courtLabel}</strong>
                      <span className="text-slate-500"> • {formatConflictTime(c.start, c.end)}</span>
                      <span className="block truncate text-slate-600">{c.customerName}</span>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                      {c.isInternalBlock ? "Blokácia" : `${c.priceEur.toFixed(2)} €`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void executeBlock("block_around")}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Zablokovať voľné časy okolo existujúcich rezervácií</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void executeBlock("cancel_and_refund")}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Zrušiť existujúce (automaticky vrátiť kredit) a zablokovať celý deň</span>
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        {!conflicts && (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-2.5 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6 sm:py-3.5">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition active:scale-[0.98] cursor-pointer"
            >
              Zrušiť
            </button>
            <button
              type="button"
              disabled={loading || selectedSports.length === 0}
              onClick={() => void executeBlock("auto")}
              className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
              <span>{loading ? "Blokujem priestory..." : "Zablokovať vybrané priestory"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
