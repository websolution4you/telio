"use client";

import { useMemo, useState, useEffect } from "react";
import { 
  Calendar, 
  Clock, 
  Plus, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  User, 
  Activity, 
  MessageSquare, 
  X, 
  Phone,
  Sparkles,
  Info,
  Maximize2,
  Minimize2
} from "lucide-react";
import type { Booking, Court, SportType } from "@/lib/bookings/mockBookings";
import { openingHours } from "@/lib/bookings/mockBookings";
import { fetchAuthorizedCalendarItemsAction, fetchPublicAvailabilityAction, createBookingAction, deleteBookingAction } from "@/app/actions/bookings";
import { supabase } from "@/lib/supabase";
import { useLang } from "@/lib/i18n";
import { useModalBackDismiss } from "@/lib/hooks/useModalBackDismiss";
import {
  type CalendarAccessMode,
  type CalendarItem,
  type OwnBookingCalendarItem,
  type OwnBookingDto,
  type StaffBookingCalendarItem,
  isPrivilegedReadRole,
  mapCreatedBookingToOwnBookingDto,
  toOwnBookingCalendarItem,
  toPublicCalendarItem,
  toStaffBookingCalendarItem,
} from "@/lib/bookings/publicAvailability";

import type { BookingUser } from "@/lib/auth/bookingAuth";

type BookingCalendarProps = {
  courts: Court[];
  initialItems: CalendarItem[];
  initialAccessMode?: CalendarAccessMode | null;
  currentUser?: BookingUser | null;
};

// sportLabels is now dynamically defined inside the component based on language

function getLocalDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

let lastOldSoundPlayTime = 0;
function playTennisHitSound() {
  if (typeof window === "undefined") return;
  const nowMs = Date.now();
  if (nowMs - lastOldSoundPlayTime < 3000) return;
  lastOldSoundPlayTime = nowMs;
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
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.08);

    const snapSize = Math.floor(ctx.sampleRate * 0.04);
    const snapBuf = ctx.createBuffer(1, snapSize, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapSize; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapSize * 0.2));
    }
    const snap = ctx.createBufferSource();
    snap.buffer = snapBuf;
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = "bandpass";
    snapFilter.frequency.setValueAtTime(1500, now);
    snapFilter.Q.setValueAtTime(2, now);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.6, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    snap.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.05);

    // 2. Short Applause / Clapping Effect
    const applauseDuration = 1.3;
    const startApplause = now + 0.1;
    const applauseMasterGain = ctx.createGain();
    applauseMasterGain.gain.setValueAtTime(0.001, startApplause);
    applauseMasterGain.gain.linearRampToValueAtTime(0.35, startApplause + 0.18);
    applauseMasterGain.gain.exponentialRampToValueAtTime(0.001, startApplause + applauseDuration);
    applauseMasterGain.connect(ctx.destination);

    const clapCount = 35;
    for (let i = 0; i < clapCount; i++) {
      const clapTime = startApplause + Math.pow(Math.random(), 0.85) * 0.95;
      const clapLen = Math.floor(ctx.sampleRate * 0.03);
      const clapBuf = ctx.createBuffer(1, clapLen, ctx.sampleRate);
      const cData = clapBuf.getChannelData(0);
      for (let j = 0; j < clapLen; j++) {
        cData[j] = (Math.random() * 2 - 1) * Math.exp(-j / (clapLen * 0.25));
      }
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

export default function BookingCalendar({ courts, initialItems, initialAccessMode = null, currentUser }: BookingCalendarProps) {
  const { lang } = useLang();

  const sportLabels: Record<SportType, string> = useMemo(() => ({
    badminton: lang === "sk" ? "Bedminton" : "Badminton",
    squash: "Squash",
    tennis: lang === "sk" ? "Tenis" : "Tennis",
    "tennis-clay": lang === "sk" ? "Tenis antuka" : "Tennis Clay",
  }), [lang]);

  const [selectedSport, setSelectedSport] = useState<SportType>("badminton");
  const [baseDate, setBaseDate] = useState(() => new Date());
  const viewDaysCount = 1;
  
  // Interactive Local state for items (CalendarItem[])
  const [localItems, setLocalItems] = useState<CalendarItem[]>(() => initialItems);

  const [accessMode, setAccessMode] = useState<CalendarAccessMode | null>(() => initialAccessMode ?? null);
  const [reloadTrigger, setReloadTrigger] = useState(0);
  const [isCompact, setIsCompact] = useState(false);
  
  // Modal / Drawer state for creation
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<{
    courtId: string;
    date: Date;
    hour: number;
    minute: number;
  } | null>(null);

  // Form State
  const [formCustomerName, setFormCustomerName] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formSource, setFormSource] = useState<Booking["source"]>("web");
  const [formDurationMinutes, setFormDurationMinutes] = useState<number>(60);
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialAccessMode !== undefined) {
      setAccessMode(initialAccessMode);
    }
  }, [initialAccessMode]);

  // Bezpečný prechod z prihláseného do anonymného stavu alebo zo staff do restricted:
  useEffect(() => {
    if (!currentUser) {
      setAccessMode(null);
      setLocalItems((prev) => {
        const hasPrivate = prev.some((i) => i.kind !== "public-occupied");
        if (!hasPrivate) return prev;
        return prev.filter((i) => i.kind === "public-occupied");
      });
      setIsModalOpen(false);
      setSelectedSlot(null);
      setInfoModalItem(null);
      setConfirmModal({ isOpen: false });
      return;
    }

    if (!isPrivilegedReadRole(currentUser.role)) {
      setAccessMode("restricted");
      setLocalItems((prev) => {
        const hasStaff = prev.some((i) => i.kind === "staff-booking");
        if (!hasStaff) return prev;
        return prev.filter((i) => i.kind !== "staff-booking");
      });
      setInfoModalItem((prev) => (prev?.kind === "staff-booking" ? null : prev));
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    async function loadLiveData() {
      setIsLoading(true);
      const anchorMidnightMs = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 0, 0, 0, 0).getTime();
      const start = new Date(anchorMidnightMs);
      const end = new Date(anchorMidnightMs + viewDaysCount * 24 * 60 * 60 * 1000);

      if (!currentUser) {
        // Pre anonymného návštevníka voláme výhradne fetchPublicAvailabilityAction
        const res = await fetchPublicAvailabilityAction(start.toISOString(), end.toISOString());
        if (active && res.success && res.slots) {
          setLocalItems(res.slots.map(toPublicCalendarItem));
        }
      } else {
        // Pre prihláseného používateľa voláme role-aware fetchAuthorizedCalendarItemsAction
        const res = await fetchAuthorizedCalendarItemsAction(start.toISOString(), end.toISOString());
        if (active && res.success) {
          setAccessMode(res.accessMode);
          if (res.accessMode === "restricted") {
            setInfoModalItem((prev) => (prev?.kind === "staff-booking" ? null : prev));
            setLocalItems(res.items.filter((i) => i.kind !== "staff-booking"));
          } else {
            setLocalItems(res.items);
          }
        }
      }

      if (active) {
        setIsLoading(false);
      }
    }
    loadLiveData();
    return () => {
      active = false;
    };
  }, [baseDate, viewDaysCount, reloadTrigger, currentUser]);

  useEffect(() => {
    // Striktný guard: pre anonymného používateľa aj pre restricted roly (user/trainer) sa Realtime channel vôbec nevytvára
    if (!currentUser || accessMode !== "staff" || (currentUser.role !== "admin" && currentUser.role !== "ntc_team")) {
      return;
    }

    console.log("Realtime (bookings): Initializing subscription to table 'bookings'...");
    const channel = supabase
      .channel("bookings-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
        },
        (payload) => {
          console.log("Realtime (bookings): Change detected!", payload);
          if (payload.eventType === "INSERT") {
            playTennisHitSound();
          }
          setReloadTrigger((prev) => prev + 1);
        }
      )
      .subscribe((status) => {
        console.log("Realtime (bookings) status:", status);
      });

    return () => {
      console.log("Realtime (bookings): Cleaning up subscription...");
      supabase.removeChannel(channel);
    };
  }, [currentUser, accessMode]);

  // Bezpečný polling pre anonymného návštevníka každých 30 sekúnd (iba na viditeľnej karte)
  useEffect(() => {
    if (currentUser) return;

    let active = true;
    let isFetching = false;
    let lastRefreshAt = Date.now();

    const runPublicPoll = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (isFetching) return;
      isFetching = true;

      try {
        const anchorMidnightMs = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 0, 0, 0, 0).getTime();
        const start = new Date(anchorMidnightMs);
        const end = new Date(anchorMidnightMs + viewDaysCount * 24 * 60 * 60 * 1000);

        const res = await fetchPublicAvailabilityAction(start.toISOString(), end.toISOString());
        if (active && res.success && res.slots) {
          lastRefreshAt = Date.now();
          setLocalItems(res.slots.map(toPublicCalendarItem));
        }
      } catch (err) {
        console.error("Polling error:", err);
      } finally {
        isFetching = false;
      }
    };

    const pollInterval = window.setInterval(runPublicPoll, 30_000);

    const handleVisibilityResume = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefreshAt >= 15_000) {
        void runPublicPoll();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityResume);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", handleVisibilityResume);
    };
  }, [currentUser, baseDate, viewDaysCount]);

  const todayStr = useMemo(() => getLocalDateString(new Date()), []);
  const viewMaxDateObj = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setFullYear(d.getFullYear() + 3);
    d.setHours(23, 59, 59, 999);
    return d;
  }, []);
  const viewMaxDateStr = useMemo(() => getLocalDateString(viewMaxDateObj), [viewMaxDateObj]);

  const maxAllowedDateObj = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (currentUser?.role === "admin") {
      d.setFullYear(d.getFullYear() + 3);
    } else {
      d.setDate(d.getDate() + 14);
    }
    d.setHours(23, 59, 59, 999);
    return d;
  }, [currentUser?.role]);

  // Adjust base date helper (prezeranie obsadenosti je povolené až do viewMaxDateObj)
  const adjustDate = (days: number) => {
    const next = new Date(baseDate);
    next.setDate(next.getDate() + days);
    if (days > 0 && next > viewMaxDateObj) {
      return;
    }
    setBaseDate(next);
  };

  // Generate list of dates to show based on selected view (1, 3, or 7 days)
  const visibleDates = useMemo(() => {
    const list: Date[] = [];
    for (let i = 0; i < viewDaysCount; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i);
      list.push(d);
    }
    return list;
  }, [baseDate, viewDaysCount]);

  const formattedDate = useMemo(() => {
    const str = new Intl.DateTimeFormat("sk-SK", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(baseDate);
    return str.charAt(0).toUpperCase() + str.slice(1);
  }, [baseDate]);

  // Filter courts for current sport
  const visibleCourts = useMemo(() => {
    let list = courts.filter((court) => court.sport === selectedSport);
    if (selectedSport === "tennis-clay") {
      const day = baseDate.getDay();
      const isWeekend = day === 0 || day === 6;
      if (isWeekend) {
        // Only Dvorec 01 and Dvorec 02
        list = list.filter(c => c.id === "tennis-clay-1" || c.id === "tennis-clay-2");
      }
    }
    return list;
  }, [courts, selectedSport, baseDate]);

  // Interval settings per sport (all sports now use 1-hour intervals)
  const isHalfHourInterval = false;
  const intervalMinutes = 60;

  // Generate list of time slots
  const timeSlots = useMemo(() => {
    const slots: { hour: number; minute: number; label: string }[] = [];
    const { startHour, endHour } = openingHours;
    
    for (let h = startHour; h < endHour; h++) {
      slots.push({
        hour: h,
        minute: 0,
        label: `${h}:00`
      });
      if (isHalfHourInterval) {
        slots.push({
          hour: h,
          minute: 30,
          label: `${h}:30`
        });
      }
    }
    // Add end hour boundary label
    slots.push({
      hour: endHour,
      minute: 0,
      label: `${endHour}:00`
    });
    return slots;
  }, [isHalfHourInterval]);

  // Total columns for the grid (excluding the header/boundary column)
  const totalSlotsCount = timeSlots.length - 1;

  const handleCellClick = (courtId: string, date: Date, slot: { hour: number; minute: number }) => {
    if (!currentUser) {
      setConfirmModal({ isOpen: true, isError: true, message: "Pre vytvorenie rezervácie sa musíte prihlásiť." });
      return;
    }

    const slotTime = new Date(date);
    slotTime.setHours(slot.hour, slot.minute, 0, 0);
    
    if (slotTime < new Date()) {
      setConfirmModal({ isOpen: true, isError: true, message: "Nemožno vytvoriť rezerváciu v minulosti." });
      return;
    }

    if (slotTime > maxAllowedDateObj) {
      setConfirmModal({ isOpen: true, isError: true, message: "Rezerváciu je možné vytvoriť maximálne 14 dní vopred." });
      return;
    }
    
    setSelectedSlot({
      courtId,
      date,
      hour: slot.hour,
      minute: slot.minute,
    });
    setFormDurationMinutes(isHalfHourInterval ? 60 : 60); // Default to 60 mins for simplicity
    setFormCustomerName(currentUser?.name || "");
    setFormPhone("");
    setFormTitle("");
    setFormSource("web");
    setErrorMsg("");
    setIsModalOpen(true);
  };

  const checkConflict = (courtId: string, startIso: string, endIso: string, excludeId?: string) => {
    const targetStart = new Date(startIso).getTime();
    const targetEnd = new Date(endIso).getTime();
    
    return localItems.some((item) => {
      if (item.kind === "public-occupied") {
        if (item.courtId !== courtId) return false;
        const bStart = new Date(item.start).getTime();
        const bEnd = new Date(item.end).getTime();
        return targetStart < bEnd && targetEnd > bStart;
      } else {
        const booking = item.booking;
        if (booking.id === excludeId) return false;
        if (booking.courtId !== courtId) return false;
        if (booking.status === "cancelled") return false;
        const bStart = new Date(booking.start).getTime();
        const bEnd = new Date(booking.end).getTime();
        return targetStart < bEnd && targetEnd > bStart;
      }
    });
  };

  const handleCreateBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;

    setErrorMsg("");
    const { courtId, date, hour, minute } = selectedSlot;

    // Check block/maintenance times for clay courts
    if (selectedSport === "tennis-clay") {
      if (courtId === "tennis-clay-10" || courtId === "tennis-clay-11") {
        if (hour === 7) {
          setErrorMsg("Dvorec 10 a 11 sú mimo prevádzky pred 8:00.");
          return;
        }
        if (hour > 16 || (hour === 16 && minute >= 30) || (hour + minute / 60 + formDurationMinutes / 60 > 16.5)) {
          setErrorMsg("Dvorec 10 a 11 sú v prevádzke len do 16:30.");
          return;
        }
      }
    }

    const startDateTime = new Date(date);
    startDateTime.setHours(hour, minute, 0, 0);

    if (startDateTime > maxAllowedDateObj) {
      setErrorMsg("Rezerváciu je možné vytvoriť maximálne 14 dní vopred.");
      return;
    }

    const endDateTime = new Date(startDateTime.getTime() + formDurationMinutes * 60000);

    // Conflict Check
    if (checkConflict(courtId, startDateTime.toISOString(), endDateTime.toISOString())) {
      setErrorMsg("Tento čas je už pre vybraný kurt obsadený!");
      return;
    }

    setIsLoading(true);
    const res = await createBookingAction({
      courtId,
      title: formTitle.trim() || (selectedSport.startsWith("tennis") ? "Tenis" : "Bedminton"),
      customerName: formCustomerName.trim() || currentUser?.name || "Zákazník",
      phone: formPhone.trim() || undefined,
      start: startDateTime.toISOString(),
      end: endDateTime.toISOString(),
      status: "confirmed",
      source: formSource,
    });

    setIsLoading(false);

    if (res.success && res.booking) {
      playTennisHitSound();
      const b = res.booking;
      const newItem: OwnBookingCalendarItem | StaffBookingCalendarItem =
        accessMode === "staff"
          ? toStaffBookingCalendarItem(b)
          : toOwnBookingCalendarItem(mapCreatedBookingToOwnBookingDto(b));
      setLocalItems((prev) => [...prev, newItem]);
      setIsModalOpen(false);
      setSelectedSlot(null);
    } else {
      setErrorMsg(res.error || "Nepodarilo sa vytvoriť rezerváciu. Skontrolujte pripojenie.");
    }
  };

  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; bookingId?: string; message?: string; isError?: boolean }>({ isOpen: false });
  const [infoModalItem, setInfoModalItem] = useState<OwnBookingCalendarItem | StaffBookingCalendarItem | null>(null);
  useModalBackDismiss(isModalOpen, () => setIsModalOpen(false));
  useModalBackDismiss(Boolean(infoModalItem), () => setInfoModalItem(null));
  useModalBackDismiss(confirmModal.isOpen, () => setConfirmModal((prev) => ({ ...prev, isOpen: false })));

  const handleDeleteBookingClick = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmModal({ isOpen: true, bookingId: id, message: "Naozaj chcete zrušiť túto rezerváciu?", isError: false });
  };

  const executeDeleteBooking = async () => {
    const id = confirmModal.bookingId;
    if (!id) return;
    
    setConfirmModal(prev => ({ ...prev, isOpen: false }));
    setIsLoading(true);
    const res = await deleteBookingAction(id);
    setIsLoading(false);
    
    if (res.success) {
      setLocalItems((prev) => prev.filter((item) => item.kind === "public-occupied" || item.booking.id !== id));
    } else {
      setConfirmModal({ isOpen: true, isError: true, message: res.error || "Nepodarilo sa zrušiť rezerváciu v Google kalendári." });
    }
  };

const getSlovakiaTimeParts = (dateInput: string | Date) => {
  const date = new Date(dateInput);
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Bratislava",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: false
    });
    const parts = formatter.formatToParts(date);
    const getValue = (type: Intl.DateTimeFormatPartTypes) => {
      const part = parts.find(p => p.type === type);
      return part ? parseInt(part.value, 10) : 0;
    };
    return {
      year: getValue("year"),
      month: getValue("month"),
      day: getValue("day"),
      hour: getValue("hour"),
      minute: getValue("minute")
    };
  } catch (e) {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes()
    };
  }
};

  // Get position style for booking on the horizontal timeline
  const getBookingStyle = (item: { start: string; end: string }, dateStr: string) => {
    const startParts = getSlovakiaTimeParts(item.start);
    const start = new Date(item.start);
    const end = new Date(item.end);

    const totalMinutes = (openingHours.endHour - openingHours.startHour) * 60;
    
    // Calculate start offset in minutes from openingHours.startHour using Slovakia timezone
    const startMinutes = (startParts.hour - openingHours.startHour) * 60 + startParts.minute;
    const durationMinutes = (end.getTime() - start.getTime()) / 60000;

    const leftPercent = (startMinutes / totalMinutes) * 100;
    const widthPercent = (durationMinutes / totalMinutes) * 100;

    return {
      left: `${Math.max(0, Math.min(100, leftPercent))}%`,
      width: `${Math.max(2, Math.min(100 - leftPercent, widthPercent))}%`,
    };
  };

  // Get color and layout based on calendar item (own-booking vs staff-booking)
  const getBookingColor = (item: OwnBookingCalendarItem | StaffBookingCalendarItem) => {
    const baseStyle = "backdrop-blur-md shadow-lg border-t border-r border-b";

    if (item.kind === "own-booking") {
      return {
        bg: "linear-gradient(135deg, rgba(234, 179, 8, 0.2) 0%, rgba(234, 179, 8, 0.05) 100%)",
        border: `${baseStyle} border-yellow-500/20 border-l-4 border-l-yellow-400`,
        text: "text-yellow-400 drop-shadow-md",
        badgeBg: "bg-yellow-500/20 text-yellow-300",
        label: "Vaša rezervácia",
      };
    }

    const booking = item.booking;
    if (currentUser && currentUser.id === booking.user_id) {
      return {
        bg: "linear-gradient(135deg, rgba(234, 179, 8, 0.2) 0%, rgba(234, 179, 8, 0.05) 100%)",
        border: `${baseStyle} border-yellow-500/20 border-l-4 border-l-yellow-400`,
        text: "text-yellow-400 drop-shadow-md",
        badgeBg: "bg-yellow-500/20 text-yellow-300",
        label: "Vaša rezervácia"
      };
    }

    if (booking.status === "blocked") {
      return {
        bg: "linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(245, 158, 11, 0.05) 100%)",
        border: `${baseStyle} border-amber-500/20 border-l-4 border-l-amber-500`,
        text: "text-amber-300 drop-shadow-md",
        badgeBg: "bg-amber-500/20 text-amber-300",
        label: "Údržba"
      };
    }
    
    switch (booking.source) {
      case "voice-assistant":
        return {
          bg: "linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(6, 182, 212, 0.05) 100%)",
          border: `${baseStyle} border-cyan-500/20 border-l-4 border-l-cyan-400`,
          text: "text-cyan-200 drop-shadow-md",
          badgeBg: "bg-cyan-500/20 text-cyan-300",
          label: "Telio Hlas"
        };
      case "google-calendar":
        return {
          bg: "linear-gradient(135deg, rgba(167, 139, 250, 0.2) 0%, rgba(167, 139, 250, 0.05) 100%)",
          border: `${baseStyle} border-purple-500/20 border-l-4 border-l-purple-400`,
          text: "text-purple-200 drop-shadow-md",
          badgeBg: "bg-purple-500/20 text-purple-300",
          label: "GCal"
        };
      case "admin":
        return {
          bg: "linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(239, 68, 68, 0.05) 100%)",
          border: `${baseStyle} border-red-500/20 border-l-4 border-l-red-500`,
          text: "text-red-200 drop-shadow-md",
          badgeBg: "bg-red-500/20 text-red-300",
          label: "Recepcia"
        };
      default:
        return {
          bg: "linear-gradient(135deg, rgba(34, 197, 94, 0.2) 0%, rgba(34, 197, 94, 0.05) 100%)",
          border: `${baseStyle} border-green-500/20 border-l-4 border-l-green-400`,
          text: "text-green-200 drop-shadow-md",
          badgeBg: "bg-green-500/20 text-green-300",
          label: "Web"
        };
    }
  };

  const scrollContainerRef = (node: HTMLDivElement | null) => {
    if (!node) return;
    if ((node as any)._scrollLockInit) return;
    (node as any)._scrollLockInit = true;

    let isAxisDetermined = false;
    let lockedAxis: 'x' | 'y' | null = null;
    let wheelTimeout: ReturnType<typeof setTimeout>;

    node.addEventListener('wheel', (e) => {
      if (e.ctrlKey) return; 

      if (!isAxisDetermined) {
        if (Math.abs(e.deltaX) === 0 && Math.abs(e.deltaY) === 0) return;
        isAxisDetermined = true;
        lockedAxis = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'x' : 'y';
      }

      if (isAxisDetermined) {
        if (lockedAxis === 'x' && Math.abs(e.deltaY) > 0) {
          e.preventDefault();
          node.scrollLeft += e.deltaX;
        } else if (lockedAxis === 'y' && Math.abs(e.deltaX) > 0) {
          e.preventDefault();
          node.scrollTop += e.deltaY;
        }
      }

      clearTimeout(wheelTimeout);
      wheelTimeout = setTimeout(() => {
        isAxisDetermined = false;
        lockedAxis = null;
      }, 150);
    }, { passive: false });

    let touchAxisDetermined = false;
    let touchLockedAxis: 'x' | 'y' | null = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;

    node.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        touchAxisDetermined = false;
        touchLockedAxis = null;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        lastX = startX;
        lastY = startY;
      }
    }, { passive: true });

    node.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1) {
        const x = e.touches[0].clientX;
        const y = e.touches[0].clientY;

        if (!touchAxisDetermined) {
          const dx = Math.abs(x - startX);
          const dy = Math.abs(y - startY);
          if (dx > 5 || dy > 5) {
            touchAxisDetermined = true;
            touchLockedAxis = dx > dy ? 'x' : 'y';
          }
        }

        if (touchAxisDetermined) {
          if (touchLockedAxis === 'x') {
            e.preventDefault();
            node.scrollLeft -= (x - lastX);
          } else if (touchLockedAxis === 'y') {
            e.preventDefault();
            node.scrollTop -= (y - lastY);
          }
        }

        lastX = x;
        lastY = y;
      }
    }, { passive: false });
  };

  return (
    <section className="relative w-full flex flex-col items-center px-2 md:px-8" style={{ maxWidth: "84rem", width: "100%", margin: "1rem auto 0", paddingBottom: "6rem" }}>
      
      {/* Small stats info bar */}
      {false && (
        <div className="w-full flex flex-wrap justify-center items-center gap-6 text-xs font-bold text-slate-400 mb-8">
          <span className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/5 bg-[#0c0c16]/50 backdrop-blur-md shadow-lg">
            <span className="text-[#00D4FF] font-black text-sm">8</span> indoor tenisových kurtov
          </span>
          <span className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/5 bg-[#0c0c16]/50 backdrop-blur-md shadow-lg">
            <span className="text-[#7B61FF] font-black text-sm">10</span> bedmintonových kurtov
          </span>
          <span className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/5 bg-[#0c0c16]/50 backdrop-blur-md shadow-lg">
            <span className="text-cyan-400 font-black text-sm">24/7</span> hlasové rezervácie cez Telio
          </span>
        </div>
      )}

      {/* Top Banner / Simulator Notice */}
      {false && (
        <div className="w-full rounded-3xl border p-6 flex flex-col md:flex-row items-center justify-between gap-6" style={{ background: "linear-gradient(135deg, rgba(12,12,20,0.85) 0%, rgba(20,20,35,0.7) 100%)", borderColor: "var(--border)", marginBottom: "3rem" }}>
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <Info className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-white font-bold text-lg">Simulátor rezervácií NTC</h3>
              <p className="text-sm text-slate-400 mt-1 max-w-xl">
                Tento systém simuluje reálne správanie kalendárov. Kliknutím na voľné políčko v grafe môžete okamžite vytvoriť simulovanú rezerváciu kurtu.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-6 py-2.5 rounded-full border border-cyan-500/20 bg-cyan-500/5 text-cyan-300 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-ping"></span>
              Telio Hlasový asistent ready
            </span>
          </div>
        </div>
      )}

      {/* Main Container */}
      <div className="w-full flex flex-col space-y-4 md:space-y-6">
        
        {/* NTC-style Sport tabs selection */}
        <div className="ntc-sport-tabs-container">
          {(["badminton", "squash", "tennis", "tennis-clay"] as const).map((sport) => (
            <button
              key={sport}
              onClick={() => setSelectedSport(sport)}
              className={`ntc-sport-tab-btn ${selectedSport === sport ? "ntc-sport-tab-btn-active" : ""}`}
            >
              {sportLabels[sport]}
            </button>
          ))}
        </div>

        {/* Toolbar Header (NTC Style layout) */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 rounded-3xl border px-4 md:px-8 py-4 mb-4 md:mb-8 min-h-[90px]" style={{ background: "rgba(12,12,20,0.72)", borderColor: "var(--border)" }}>
          
          {/* Left: Today's fixed date button */}
          <div className="flex items-center gap-3 flex-shrink-0 flex-wrap">
            <button
              onClick={() => setBaseDate(new Date())}
              className="px-6 py-2.5 rounded-full border border-white/10 hover:bg-white/5 text-xs font-black text-slate-300 transition-colors cursor-pointer hover:border-cyan-500/40 flex items-center gap-2"
              title="Prejsť na dnešný deň"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400"></span>
              Dnes: {new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "numeric", year: "numeric" }).format(new Date())}
            </button>
            <span className="px-3 py-1.5 rounded-full border border-cyan-500/20 bg-cyan-500/10 text-[11px] font-semibold text-cyan-300 flex items-center gap-1.5">
              <Clock className="h-3 w-3 text-cyan-400" />
              Max. 14 dní vopred
            </span>
          </div>

          {/* Center: Navigation arrows directly around the date */}
          <div className="flex items-center justify-center gap-4 flex-1 mx-4 min-w-[280px]">
            <button
              onClick={() => adjustDate(-1)}
              className="p-3 rounded-xl border border-white/10 hover:bg-white/5 text-white transition-colors cursor-pointer hover:border-cyan-500/40 flex-shrink-0"
              title="Predchádzajúci deň"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="relative flex items-center justify-center min-w-[180px]">
              <h2 className="text-white font-extrabold text-base tracking-wide text-center select-none cursor-pointer hover:text-cyan-400 transition-colors">
                {formattedDate}
              </h2>
              <input 
                type="date"
                value={getLocalDateString(baseDate)}
                min={todayStr}
                max={viewMaxDateStr}
                onChange={(e) => {
                  if (e.target.value) {
                    const selected = new Date(e.target.value);
                    if (selected > viewMaxDateObj) {
                      setBaseDate(viewMaxDateObj);
                    } else {
                      setBaseDate(selected);
                    }
                  }
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                style={{ colorScheme: "light" }}
              />
            </div>

            <button
              onClick={() => adjustDate(1)}
              disabled={getLocalDateString(baseDate) >= viewMaxDateStr}
              className={`p-3 rounded-xl border transition-colors flex-shrink-0 ${
                getLocalDateString(baseDate) >= viewMaxDateStr
                  ? "border-white/5 text-slate-600 cursor-not-allowed opacity-40"
                  : "border-white/10 hover:bg-white/5 text-white cursor-pointer hover:border-cyan-500/40"
              }`}
              title="Nasledujúci deň"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Right: Zoom Toggle */}
          <div className="flex items-center justify-end gap-3 flex-shrink-0">
            <button
              onClick={() => setIsCompact(!isCompact)}
              className={`p-3 rounded-xl border transition-colors cursor-pointer flex items-center gap-2 ${isCompact ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-400" : "border-white/10 hover:bg-white/5 text-slate-300 hover:border-cyan-500/40"}`}
              title={lang === "en" ? "Toggle compact view" : "Prepnúť kompaktné zobrazenie"}
            >
              {isCompact ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
            </button>
          </div>

        </div>

        {/* Stacked Days Grid list */}
        <div className="space-y-8">
          {visibleDates.map((date) => {
            const dateString = getLocalDateString(date);
            const isToday = getLocalDateString(new Date()) === dateString;
            
            // Filter items for this date and sport
            const dateItems = localItems.filter((item) => {
              const startStr = item.kind === "public-occupied" ? item.start : item.booking.start;
              const courtId = item.kind === "public-occupied" ? item.courtId : item.booking.courtId;
              const isCancelled = item.kind !== "public-occupied" && item.booking.status === "cancelled";
              const bookingDateStr = getLocalDateString(new Date(startStr));
              const courtObj = courts.find((c) => c.id === courtId);
              return bookingDateStr === dateString && courtObj?.sport === selectedSport && !isCancelled;
            });

            return (
              <div 
                key={dateString}
                className="rounded-3xl border overflow-hidden relative transition-all backdrop-blur-2xl"
                style={{ 
                  background: isToday ? "rgba(22, 30, 46, 0.65)" : "rgba(24, 24, 32, 0.65)", 
                  borderColor: isToday ? "rgba(0, 255, 209, 0.3)" : "rgba(255, 255, 255, 0.12)",
                  boxShadow: isToday ? "0 0 50px rgba(0, 255, 209, 0.08), 0 25px 50px -12px rgba(0,0,0,0.5)" : "0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255,255,255,0.02) inset"
                }}
              >
                
                {/* Removed redundant Day Header as date is prominently shown in the toolbar */}

                {/* Grid Layout Container */}
                <div 
                  ref={scrollContainerRef}
                  className="overflow-auto w-full custom-scrollbar" 
                  style={{ maxHeight: "65vh" }}
                >
                  {/* Timeline table */}
                  <div className="relative" style={{ minWidth: isCompact ? "auto" : "900px" }}>
                    
                    {/* Current Time Indicator (Global) */}
                    {isToday && (() => {
                      const now = new Date();
                      const totalMinutes = (openingHours.endHour - openingHours.startHour) * 60;
                      const startMinutes = (now.getHours() - openingHours.startHour) * 60 + now.getMinutes();
                      const nowPercent = (startMinutes / totalMinutes) * 100;
                      
                      if (nowPercent >= 0 && nowPercent <= 100) {
                        return (
                          <div 
                            className="absolute top-0 bottom-0 pointer-events-none z-[35]"
                            style={{ left: `calc(100px + (100% - 100px) * ${nowPercent / 100})` }}
                          >
                            {/* Faint dashed line over the whole height */}
                            <div className="absolute top-0 bottom-0 w-[1px] border-l border-dashed border-cyan-400/40 -translate-x-1/2"></div>
                            {/* A subtle indicator at the top header */}
                            <div className="absolute top-[38px] w-[5px] h-[5px] rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(0,255,209,0.8)] -translate-x-1/2"></div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                    
                    {/* Time Column Headers */}
                    <div 
                      className="grid border-b border-white/5 text-2xs font-extrabold tracking-wider text-slate-400 sticky top-0 z-40 shadow-xl"
                      style={{ gridTemplateColumns: `${isCompact ? "60px" : "100px"} 1fr`, background: "rgba(12, 12, 20, 0.98)" }}
                    >
                      {/* Left Corner */}
                      <div className="sticky left-0 z-50 p-2 md:p-3 border-r border-white/5 text-center flex items-center justify-center font-bold text-slate-500 text-[10px] md:text-xs" style={{ background: "rgba(12, 12, 20, 0.98)" }}>
                        {selectedSport === "tennis-clay" ? "Dvorec" : "Kurt"}
                      </div>
                      
                      {/* Hour markings */}
                      <div className="grid w-full h-10" style={{ gridTemplateColumns: `repeat(${totalSlotsCount}, 1fr)` }}>
                        {timeSlots.slice(0, totalSlotsCount).map((slot, idx) => {
                          return (
                            <div 
                              key={idx}
                              className="h-full border-r border-white/10 flex items-center justify-center text-slate-300 font-mono text-[10px] select-none"
                            >
                              {isCompact ? slot.hour : slot.label}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Court Rows */}
                    <div className="divide-y divide-white/[0.03]">
                      {visibleCourts.map((court) => {
                        // Filter items for this specific court on this date
                        const courtItems = dateItems.filter((item) => (item.kind === "public-occupied" ? item.courtId : item.booking.courtId) === court.id);

                        return (
                          <div 
                            key={court.id}
                            className="grid hover:bg-white/[0.01] transition-colors relative"
                            style={{ gridTemplateColumns: `${isCompact ? "60px" : "100px"} 1fr` }}
                          >
                            {/* Court Title on Left */}
                            <div className="sticky left-0 z-20 p-1 md:p-3 border-r border-white/5 flex flex-col justify-center items-center text-center" style={{ background: "rgba(12, 12, 20, 0.95)" }}>
                              <span className={`font-black text-white ${isCompact ? "text-[9px]" : "text-xs"}`}>{isCompact ? court.name.replace("Dvorec ", "D").replace("Kurt ", "K") : court.name}</span>
                              {!isCompact && <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">{court.surface}</span>}
                            </div>

                            {/* Timeline Cells and bookings overlay */}
                            <div className={`relative ${isCompact ? "h-12" : "h-20"} w-full flex items-center group/row`}>
                              
                              {/* Background slot grid lines & click areas */}
                              <div className="absolute inset-0 grid w-full h-full" style={{ gridTemplateColumns: `repeat(${totalSlotsCount}, 1fr)` }}>
                                {Array.from({ length: totalSlotsCount }).map((_, slotIdx) => {
                                  const targetSlot = timeSlots[slotIdx];
                                  
                                  // Check block/maintenance times
                                  const blockStatus = (() => {
                                    if (selectedSport === "tennis-clay") {
                                      if (court.id === "tennis-clay-10" || court.id === "tennis-clay-11") {
                                        if (targetSlot.hour === 7) {
                                          return { type: "closed", label: "Mimo prevádzky" };
                                        }
                                        if (targetSlot.hour > 16 || (targetSlot.hour === 16 && targetSlot.minute >= 30)) {
                                          return { type: "closed", label: "Mimo prevádzky" };
                                        }
                                      }
                                    }
                                    return null;
                                  })();

                                  const slotTime = new Date(date);
                                  slotTime.setHours(targetSlot.hour, targetSlot.minute, 0, 0);
                                  const isPast = slotTime < new Date();
                                  const isTooFarInFuture = slotTime > maxAllowedDateObj;

                                  if (blockStatus) {
                                    if (blockStatus.type === "maintenance") {
                                      return (
                                        <div
                                          key={slotIdx}
                                          className="h-full border-r border-white/10 bg-amber-500/10 flex flex-col items-center justify-center text-center px-1 text-[9px] font-black text-amber-400 select-none border-y border-amber-500/20"
                                          title="Údržba kurtov"
                                        >
                                          <span className="leading-tight text-amber-500/80">{isCompact ? "Ú" : "Údržba kurtov"}</span>
                                        </div>
                                      );
                                    } else {
                                      return (
                                        <div
                                          key={slotIdx}
                                          className="h-full border-r border-white/10 bg-slate-950/70 flex items-center justify-center text-center text-[9px] font-bold text-slate-600 uppercase select-none"
                                          title="Mimo prevádzky"
                                        >
                                          <span className="block w-full h-full bg-slate-900/40"></span>
                                        </div>
                                      );
                                    }
                                  }

                                  if (isPast) {
                                    return (
                                      <div
                                        key={slotIdx}
                                        className="h-full border-r border-white/10 bg-slate-950/70 flex items-center justify-center text-center select-none cursor-not-allowed"
                                        title="Minulosť"
                                      >
                                        <span className="block w-full h-full bg-slate-900/40"></span>
                                      </div>
                                    );
                                  }

                                  if (isTooFarInFuture) {
                                    return (
                                      <div
                                        key={slotIdx}
                                        className="h-full border-r border-white/10 bg-slate-950/70 flex items-center justify-center text-center select-none cursor-not-allowed"
                                        title="Rezervácie sú možné maximálne 14 dní vopred"
                                      >
                                        <span className="block w-full h-full bg-slate-900/40"></span>
                                      </div>
                                    );
                                  }

                                  return (
                                    <button
                                      key={slotIdx}
                                      onClick={() => handleCellClick(court.id, date, targetSlot)}
                                      className="h-full border-r border-white/5 hover:bg-white/[0.04] focus:bg-white/[0.06] focus:outline-none transition-all flex items-center justify-center text-white/0 hover:text-cyan-400 group/cell cursor-pointer"
                                      title={`Kliknutím rezervujete od ${targetSlot.label}`}
                                    >
                                      <Plus className="h-4 w-4 opacity-0 group-hover/cell:opacity-100 transition-all scale-75 group-hover/cell:scale-100" />
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Bookings cards overlay */}
                              <div className={`absolute inset-x-0 ${isCompact ? "inset-y-1" : "inset-y-2"} pointer-events-none`}>
                                <div className="relative w-full h-full">
                                  {courtItems.map((item) => {
                                    if (item.kind === "public-occupied") {
                                      const style = getBookingStyle(item, dateString);
                                      const startParts = getSlovakiaTimeParts(item.start);
                                      const endParts = getSlovakiaTimeParts(item.end);
                                      const startTimeStr = `${String(startParts.hour).padStart(2, "0")}:${String(startParts.minute).padStart(2, "0")}`;
                                      const endTimeStr = `${String(endParts.hour).padStart(2, "0")}:${String(endParts.minute).padStart(2, "0")}`;
                                      const timeLabel = `${startTimeStr} - ${endTimeStr}`;

                                      return (
                                        <div
                                          key={item.key}
                                          onClick={() => {
                                            // Explicitný návrat: žiadny detail ani management pre public slot
                                            return;
                                          }}
                                          className={`absolute h-full rounded-xl pointer-events-auto flex items-center overflow-hidden transition-all ${isCompact ? 'px-0 justify-center' : 'px-2'} border border-slate-700/60 bg-slate-800/80 text-slate-300 shadow-md cursor-default`}
                                          style={{
                                            ...style,
                                            left: `calc(${style.left} + 2px)`,
                                            width: `calc(${style.width} - 4px)`
                                          }}
                                          title={`Obsadené: ${timeLabel}`}
                                        >
                                          <div className={`flex flex-col ${isCompact ? 'items-center justify-center w-full' : 'items-start'} leading-[1.2]`}>
                                            <span className="text-[10px] font-bold font-mono select-none">
                                              {startTimeStr}
                                            </span>
                                            <span className="text-[10px] font-bold font-mono select-none opacity-80">
                                              {endTimeStr}
                                            </span>
                                            {!isCompact && (
                                              <span className="text-[9px] uppercase font-bold text-slate-400 mt-0.5 select-none">
                                                Obsadené
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    }

                                    const booking = item.booking;
                                    const style = getBookingStyle(booking, dateString);
                                    const meta = getBookingColor(item);
                                    
                                    const startParts = getSlovakiaTimeParts(booking.start);
                                    const endParts = getSlovakiaTimeParts(booking.end);
                                    const startTimeStr = `${String(startParts.hour).padStart(2, "0")}:${String(startParts.minute).padStart(2, "0")}`;
                                    const endTimeStr = `${String(endParts.hour).padStart(2, "0")}:${String(endParts.minute).padStart(2, "0")}`;
                                    const timeLabel = `${startTimeStr} - ${endTimeStr}`;
                                    const canDelete =
                                      Boolean(currentUser) &&
                                      (item.kind === "own-booking" ||
                                        currentUser?.role === "admin" ||
                                        currentUser?.id === item.booking.user_id);

                                    let finalBg = meta.bg;
                                    let finalTextColor = meta.text;
                                    let finalBorder = meta.border;

                                    if (isCompact) {
                                        if (meta.border.includes('yellow')) { finalBg = 'rgba(234, 179, 8, 0.85)'; finalTextColor = 'text-white drop-shadow-md'; }
                                        else if (meta.border.includes('amber')) { finalBg = 'rgba(245, 158, 11, 0.85)'; finalTextColor = 'text-white drop-shadow-md'; }
                                        else if (meta.border.includes('cyan')) { finalBg = 'rgba(6, 182, 212, 0.85)'; finalTextColor = 'text-white drop-shadow-md'; }
                                        else if (meta.border.includes('purple')) { finalBg = 'rgba(167, 139, 250, 0.85)'; finalTextColor = 'text-white drop-shadow-md'; }
                                        else if (meta.border.includes('red')) { finalBg = 'rgba(239, 68, 68, 0.85)'; finalTextColor = 'text-white drop-shadow-md'; }
                                        else if (meta.border.includes('green')) { finalBg = 'rgba(34, 197, 94, 0.85)'; finalTextColor = 'text-white drop-shadow-md'; }
                                        
                                        finalBorder = finalBorder.replace('border-l-4', '');
                                    }

                                    return (
                                      <div
                                        key={booking.id}
                                        onClick={() => {
                                          if (canDelete) {
                                            setInfoModalItem(item);
                                          }
                                        }}
                                        className={`absolute h-full rounded-xl pointer-events-auto flex items-center overflow-hidden transition-all ${isCompact ? 'px-0 justify-center' : 'px-2'} group/booking hover:z-20 hover:-translate-y-0.5 hover:shadow-xl ${finalBorder} ${canDelete ? 'cursor-pointer' : ''}`}
                                        style={{
                                          ...style,
                                          background: finalBg,
                                          left: `calc(${style.left} + 2px)`,
                                          width: `calc(${style.width} - 4px)`
                                        }}
                                        title={canDelete ? "Kliknite pre detaily" : `${meta.label}: ${timeLabel}`}
                                      >
                                        <div className={`flex flex-col ${isCompact ? 'items-center justify-center w-full' : 'items-start'} leading-[1.2] ${finalTextColor}`}>
                                          {isCompact ? (
                                            <>
                                              <span className="text-[10px] font-black font-mono select-none">
                                                {startParts.hour}
                                              </span>
                                              <span className="text-[10px] font-black font-mono select-none opacity-80 mt-1">
                                                {endParts.hour}
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <span className="text-[10px] font-bold font-mono select-none">
                                                {startTimeStr}
                                              </span>
                                              <span className="text-[10px] font-bold font-mono select-none opacity-80">
                                                {endTimeStr}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>

                            </div>
                          </div>
                        );
                      })}
                    </div>

                  </div>
                </div>

              </div>
            );
          })}
        </div>

      </div>

      {/* Booking Form Dialog (Sleek Modal) */}
      {isModalOpen && selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xl"
            onClick={() => setIsModalOpen(false)}
          />

          {/* Modal Content */}
          <div 
            className="relative w-full max-w-md rounded-3xl border border-white/10 overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] animate-in fade-in zoom-in duration-300"
            style={{ background: "linear-gradient(145deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.98))" }}
          >
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent"></div>
            
            <div className="p-8">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <span className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-400 bg-cyan-400/10 px-2.5 py-1 rounded-full">NTC Rezervácia</span>
                  <h3 className="text-xl font-bold text-white mt-3">Nová rezervácia</h3>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="bg-slate-900/50 border border-white/5 rounded-2xl p-4 mb-8 space-y-2 text-sm text-slate-300">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Kurt</span>
                  <span className="font-bold text-white flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-cyan-400"></div>
                    {courts.find((c) => c.id === selectedSlot.courtId)?.name || ""} <span className="text-slate-500 text-xs font-normal">({sportLabels[selectedSport]})</span>
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Dátum</span>
                  <span className="font-bold text-white">
                    {new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(selectedSlot.date)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Začiatok</span>
                  <span className="font-bold text-white">
                    {String(selectedSlot.hour).padStart(2, "0")}:{String(selectedSlot.minute).padStart(2, "0")}
                  </span>
                </div>
              </div>

            <form onSubmit={handleCreateBookingSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 pl-1">Poznámka / Názov hry</label>
                  <div className="relative flex items-center group">
                    <MessageSquare className="absolute left-4 h-4 w-4 text-slate-500 group-focus-within:text-cyan-400 transition-colors z-10 pointer-events-none" />
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      className="w-full h-14 pl-12 pr-4 text-sm text-white bg-white/5 border border-white/5 rounded-xl outline-none focus:bg-cyan-500/5 focus:border-cyan-500/30 focus:ring-1 focus:ring-cyan-500/30 transition-all placeholder:text-slate-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 pl-1">Dĺžka rezervácie</label>
                  <div className="relative flex items-center group">
                    <Clock className="absolute left-4 h-4 w-4 text-slate-500 group-focus-within:text-cyan-400 transition-colors z-10 pointer-events-none" />
                    <select
                      value={formDurationMinutes}
                      onChange={(e) => setFormDurationMinutes(parseInt(e.target.value))}
                      className="w-full h-14 pl-12 pr-10 text-sm text-white bg-white/5 border border-white/5 rounded-xl outline-none focus:bg-cyan-500/5 focus:border-cyan-500/30 focus:ring-1 focus:ring-cyan-500/30 transition-all appearance-none"
                    >
                      <option value={30} className="bg-slate-900 text-white">30 minút</option>
                      <option value={60} className="bg-slate-900 text-white">1 hodina</option>
                      <option value={90} className="bg-slate-900 text-white">1,5 hodiny</option>
                      <option value={120} className="bg-slate-900 text-white">2 hodiny</option>
                    </select>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="text-xs font-bold text-red-400 bg-red-950/20 border border-red-500/20 rounded-xl p-3">
                  ⚠ {errorMsg}
                </div>
              )}

              <button
                type="submit"
                className="ntc-booking-submit-btn"
              >
                Vytvoriť rezerváciu
              </button>
            </form>
          </div>
        </div>
        </div>
      )}

      {/* Confirmation/Error Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
            onClick={() => confirmModal.isError ? setConfirmModal({ isOpen: false }) : null}
          />
          <div 
            className="relative w-full max-w-sm rounded-3xl border overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200"
            style={{ 
              background: "rgba(15, 23, 42, 0.95)", 
              borderColor: confirmModal.isError ? "rgba(239, 68, 68, 0.3)" : "var(--border)" 
            }}
          >
            <div className="p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className={`p-3 rounded-2xl ${confirmModal.isError ? 'bg-red-500/10 text-red-400' : 'bg-amber-500/10 text-amber-400'}`}>
                  {confirmModal.isError ? <X className="h-6 w-6" /> : <Trash2 className="h-6 w-6" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {confirmModal.isError ? "Chyba" : "Zrušiť rezerváciu"}
                  </h3>
                </div>
              </div>
              <p className="text-sm text-slate-300 mb-6">
                {confirmModal.message}
              </p>
              
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setConfirmModal({ isOpen: false })}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-300 bg-white/5 hover:bg-white/10 transition-colors"
                >
                  {confirmModal.isError ? "Zavrieť" : "Nie, ponechať"}
                </button>
                {!confirmModal.isError && (
                  <button
                    onClick={executeDeleteBooking}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-red-500 hover:bg-red-600 transition-colors shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                  >
                    Áno, zrušiť
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Booking Info Modal */}
      {infoModalItem && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xl"
            onClick={() => setInfoModalItem(null)}
          />
          <div 
            className="relative w-full max-w-sm rounded-3xl border border-white/10 overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] animate-in fade-in zoom-in duration-200"
            style={{ background: "linear-gradient(145deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.98))" }}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white">Detail rezervácie</h3>
                <button 
                  onClick={() => setInfoModalItem(null)}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 text-sm text-slate-300 mb-6">
                {/* Time */}
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Čas</div>
                    <div className="font-bold text-white">
                      {new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(new Date(infoModalItem.booking.start))}
                      <br/>
                      {new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(new Date(infoModalItem.booking.start))} - {new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(new Date(infoModalItem.booking.end))}
                    </div>
                  </div>
                </div>

                {/* Name */}
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Meno</div>
                    <div className="font-bold text-white">
                      {infoModalItem.booking.customerName || "Neznáme"}
                    </div>
                  </div>
                </div>

                {/* Phone */}
                {infoModalItem.booking.phone && (
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-green-500/10 text-green-400">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Telefón</div>
                      <div className="font-bold text-white">
                        {infoModalItem.booking.phone}
                      </div>
                    </div>
                  </div>
                )}

                {/* Note */}
                {infoModalItem.booking.title && (
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Poznámka</div>
                      <div className="font-bold text-white">
                        {infoModalItem.booking.title}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Delete Button */}
              {currentUser && (infoModalItem.kind === "own-booking" || currentUser.role === 'admin' || currentUser.id === infoModalItem.booking.user_id) && (
                <button
                  onClick={(e) => {
                    const targetId = infoModalItem.booking.id;
                    setInfoModalItem(null);
                    handleDeleteBookingClick(targetId, e);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  Zrušiť rezerváciu
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Styled overrides */}
      <style>{`
        select {
          appearance: none !important;
          background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%2394a3b8' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3E%3C/svg%3E") !important;
          background-position: right 0.75rem center !important;
          background-repeat: no-repeat !important;
          background-size: 1.25rem !important;
          padding-right: 2.5rem !important;
        }
        input[type="date"]::-webkit-calendar-picker-indicator {
          background: transparent !important;
          bottom: 0 !important;
          color: transparent !important;
          cursor: pointer !important;
          height: auto !important;
          left: 0 !important;
          position: absolute !important;
          right: 0 !important;
          top: 0 !important;
          width: auto !important;
        }
        .custom-scrollbar::-webkit-scrollbar {
          height: 6px;
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.02);
          border-radius: 99px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.12);
          border-radius: 99px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.25);
        }
      `}</style>
    </section>
  );
}