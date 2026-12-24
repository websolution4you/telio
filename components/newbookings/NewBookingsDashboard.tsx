"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownLeft, ArrowLeft, ArrowUpRight, CalendarDays, ChevronRight, Clock3, Coins, LayoutDashboard, Loader2, RefreshCw, Trash2, Trophy } from "lucide-react";
import { deleteBookingAction, fetchUserDashboardDataAction, restoreBookingAction } from "@/app/actions/bookings";
import { createWalletCardPayAction, getWalletHistoryAction, reconcileWalletCheckoutAction } from "@/app/actions/wallet";

import type { SessionPayload } from "@/lib/auth/bookingAuth";
import { courts as mockCourts } from "@/lib/bookings/mockBookings";
import { toOwnBookingCalendarItem } from "@/lib/bookings/publicAvailability";
import { getBratislavaDateKey } from "@/lib/bookings/rolePolicy";
import { useModalBackDismiss } from "@/lib/hooks/useModalBackDismiss";
import { BookingDetailDialog, DeleteDialog, SeriesOverviewDialog, formatCourtDisplayName, type DetailCalendarItem } from "./NewBookingDialogs";
import NewBookingsAdminDashboard from "./NewBookingsAdminDashboard";

type BookingItem = {
  id: string;
  courtId: string;
  title?: string;
  customerName?: string;
  phone?: string;
  start: string;
  end: string;
  status: "confirmed" | "blocked" | "cancelled";
  isRescheduled?: boolean;
  priceEur?: number;
  multisportCardsCount?: number;
  recurringGroupId?: string;
  clientPlayerName?: string;
};

type Stats = {
  pastHoursThisMonth?: number;
  futureHoursThisMonth?: number;
  totalBookings?: number;
};

type PendingAction = { type: "delete" | "restore"; booking: BookingItem } | null;

type WalletTransaction = {
  id: string;
  type: "payment" | "booking_charge" | "refund" | "manual_adjustment" | "bonus";
  amountEur: number;
  balanceAfterEur: number;
  createdAt: string;
  booking: { startAt: string; courtId: string | null } | null;
  reason: string | null;
};


const formatDate = (value: string) => new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
const formatWeekdayShort = (value: string) => new Intl.DateTimeFormat("sk-SK", { weekday: "short" }).format(new Date(value));
const formatDayNum = (value: string) => new Intl.DateTimeFormat("sk-SK", { day: "2-digit" }).format(new Date(value));
const formatMonthShort = (value: string) => new Intl.DateTimeFormat("sk-SK", { month: "short" }).format(new Date(value)).replace(".", "");
const formatTime = (value: string) => new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const formatHours = (value = 0) => value.toFixed(1).replace(".0", "");
const formatEur = (value: number) => new Intl.NumberFormat("sk-SK", { style: "currency", currency: "EUR" }).format(value);

const courtName = (value: string) => {
  const m = value.match(/^(tennis-clay|badminton|tennis|squash)-(\d+)$/i);
  if (m) {
    const sportMap: Record<string, string> = {
      "tennis-clay": "Tenis antuka",
      badminton: "Bedminton",
      tennis: "Tenis indoor",
      squash: "Squash",
    };
    const sportLabel = sportMap[m[1].toLowerCase()] || m[1];
    return `${sportLabel} · Kurt ${m[2].padStart(2, "0")}`;
  }
  return value
    .replace("tennis-clay", "Tenis antuka")
    .replace("badminton", "Bedminton")
    .replace("tennis", "Tenis")
    .replace("squash", "Squash")
    .replace("-", " ");
};

const statTones = {
  emerald: {
    iconWrap: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
    badge: "bg-emerald-50/80 text-emerald-700",
  },
  sky: {
    iconWrap: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80",
    badge: "bg-sky-50/80 text-sky-700",
  },
  indigo: {
    iconWrap: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80",
    badge: "bg-indigo-50/80 text-indigo-700",
  },
  amber: {
    iconWrap: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",
    badge: "bg-amber-50/80 text-amber-700",
  },
} as const;

type StatTone = keyof typeof statTones;

function StatCard({
  icon: Icon,
  label,
  period,
  value,
  tone = "emerald",
}: {
  icon: typeof Clock3;
  label: string;
  period: string;
  value: string;
  tone?: StatTone;
}) {
  const palette = statTones[tone];
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-5 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.08)] transition hover:border-slate-300/90 hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className={`grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl ${palette.iconWrap}`}>
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-tight ${palette.badge}`}>
          {period}
        </span>
      </div>
      <div className="mt-3 sm:mt-4">
        <strong className="block text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight">
          {value}
        </strong>
        <p className="mt-0.5 text-[11px] sm:text-xs font-semibold text-slate-500 leading-snug">
          {label}
        </p>
      </div>
    </div>
  );
}

function BookingRow({
  booking,
  future,
  now,
  cancellationDeadlineHours,
  onAction,
  onOpenDetail,
}: {
  booking: BookingItem;
  future: boolean;
  now: number;
  cancellationDeadlineHours: number;
  onAction: (value: PendingAction) => void;
  onOpenDetail?: (booking: BookingItem) => void;
}) {
  const cancelled = booking.status === "cancelled";
  const isRescheduled = Boolean(booking.isRescheduled);
  const canCancel = future && !cancelled && !isRescheduled && new Date(booking.start).getTime() > now + cancellationDeadlineHours * 3_600_000;
  const clickable = Boolean(future && onOpenDetail);

  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? () => onOpenDetail?.(booking) : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenDetail?.(booking);
              }
            }
          : undefined
      }
      className={`group flex items-center justify-between gap-3 rounded-2xl border p-3 sm:p-4 transition ${
        clickable ? "cursor-pointer active:scale-[0.995]" : ""
      } ${
        cancelled
          ? "border-red-100 bg-red-50/45"
          : future
            ? "border-slate-200/90 bg-slate-50/70 hover:border-emerald-300/90 hover:bg-white hover:shadow-xs"
            : "border-slate-200/70 bg-slate-50/50"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border text-center leading-none ${
            cancelled
              ? "border-red-200/80 bg-white text-red-500"
              : future
                ? "border-emerald-200/90 bg-emerald-50/80 text-emerald-900"
                : "border-slate-200/90 bg-white text-slate-700"
          }`}
        >
          <span className="text-[15px] font-extrabold tracking-tight">{formatDayNum(booking.start)}</span>
          <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider opacity-75">
            {formatMonthShort(booking.start)}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <b className={`truncate text-xs sm:text-sm font-extrabold ${cancelled ? "text-slate-400 line-through" : "text-slate-900"}`}>
              {courtName(booking.courtId)}
            </b>
            {cancelled && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-red-600">
                Zrušené
              </span>
            )}
            {isRescheduled && !cancelled && (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-700">
                Presunuté
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs font-semibold text-slate-600">
            <span className="capitalize">{formatWeekdayShort(booking.start)}</span> {formatDate(booking.start)} ·{" "}
            <span className="font-bold text-slate-800">
              {formatTime(booking.start)} – {formatTime(booking.end)}
            </span>
          </p>
          {future && !cancelled && isRescheduled && (
            <p className="mt-0.5 text-[10px] font-medium text-blue-700">Presunutú rezerváciu nie je možné zrušiť</p>
          )}
          {future && !cancelled && !isRescheduled && !canCancel && (
            <p className="mt-0.5 text-[10px] font-medium text-amber-700">
              Zrušenie už nie je možné (menej ako {cancellationDeadlineHours} h do začiatku)
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {canCancel && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAction({ type: "delete", booking });
            }}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-red-200/80 bg-white text-red-500 shadow-2xs transition hover:bg-red-50 active:scale-95"
            title="Zrušiť rezerváciu"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        {future && cancelled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAction({ type: "restore", booking });
            }}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-cyan-200/80 bg-white text-cyan-600 shadow-2xs transition hover:bg-cyan-50 active:scale-95"
            title="Obnoviť rezerváciu"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        )}
        {clickable && (
          <span className="grid h-8 w-8 place-items-center rounded-xl text-slate-400 transition group-hover:bg-slate-100 group-hover:text-slate-700">
            <ChevronRight className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );
}

function BookingSection({
  title,
  empty,
  bookings,
  future = false,
  now,
  cancellationDeadlineHours,
  onAction,
  onOpenDetail,
}: {
  title: string;
  empty: string;
  bookings: BookingItem[];
  future?: boolean;
  now: number;
  cancellationDeadlineHours: number;
  onAction: (value: PendingAction) => void;
  onOpenDetail?: (booking: BookingItem) => void;
}) {
  return (
    <section className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">{title}</h2>
          {future && bookings.length > 0 && (
            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
              Kliknutím na termín otvoríte detail, presun alebo zrušenie
            </p>
          )}
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
          {bookings.length}
        </span>
      </div>
      {bookings.length ? (
        <div className="space-y-2.5">
          {bookings.map((booking) => (
            <BookingRow
              key={booking.id}
              booking={booking}
              future={future}
              now={now}
              cancellationDeadlineHours={cancellationDeadlineHours}
              onAction={onAction}
              onOpenDetail={onOpenDetail}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/80 p-6 text-center text-xs sm:text-sm font-medium text-slate-500">
          {empty}
        </div>
      )}
    </section>
  );
}

function WalletHistory({ balanceEur, transactions }: { balanceEur: number; transactions: WalletTransaction[] }) {
  const [loadingAmount, setLoadingAmount] = useState<number | null>(null);
  const [checkoutError, setCheckoutError] = useState("");

  const startCheckout = async (amountEur: number) => {
    setLoadingAmount(amountEur);
    setCheckoutError("");
    const result = await createWalletCardPayAction(amountEur, crypto.randomUUID());
    if (!result.success) {
      setCheckoutError(result.error || "Kredit sa nepodarilo navýšiť.");
      setLoadingAmount(null);
      return;
    }
    setLoadingAmount(null);
    window.location.reload();
  };
  const labels: Record<WalletTransaction["type"], string> = {
    payment: "Dobitie kartou",
    booking_charge: "Platba za rezerváciu",
    refund: "Vrátenie za rezerváciu",
    manual_adjustment: "Testovacie dobitie",
    bonus: "Bonusový kredit",
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-[0_15px_45px_rgba(15,23,42,0.06)]">
      <div className="flex flex-col gap-4 bg-gradient-to-r from-emerald-600 to-teal-600 p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-100">Peňaženka</p><h2 className="mt-1 text-xl font-bold">Kredit a transakcie</h2></div>
        <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur"><Coins className="h-5 w-5" /><div><small className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-100">Aktuálny kredit</small><strong className="text-xl">{formatEur(balanceEur)}</strong></div></div>
      </div>
      <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
        <div className="mb-2 flex items-center justify-between gap-3"><p className="text-sm font-bold text-slate-800">Dobiť kredit</p><span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Okamžité dobitie</span></div>
        <div className="flex flex-wrap items-center gap-2">{[10, 20, 50].map((amount) => <button key={amount} type="button" disabled={loadingAmount !== null} onClick={() => startCheckout(amount)} className="min-w-[76px] rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-xs font-extrabold text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-50">{loadingAmount === amount ? "Dobíjam..." : `${amount} €`}</button>)}</div>
        {checkoutError && <p className="mt-2 text-xs font-semibold text-red-600">{checkoutError}</p>}
      </div>
      {transactions.length ? (
        <div className="divide-y divide-slate-100">
          {transactions.map((transaction) => {
            const positive = transaction.amountEur > 0;
            const detail = transaction.booking
              ? `${transaction.booking.courtId ? courtName(transaction.booking.courtId) : "Rezervácia"} · ${formatDate(transaction.booking.startAt)} o ${formatTime(transaction.booking.startAt)}`
              : transaction.reason;
            return (
              <div key={transaction.id} className="flex items-center gap-3 px-5 py-4 sm:px-6">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${positive ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}`}>{positive ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}</span>
                <div className="min-w-0 flex-1"><b className="block text-sm text-slate-900">{labels[transaction.type]}</b><p className="truncate text-xs text-slate-500">{detail || `${formatDate(transaction.createdAt)} o ${formatTime(transaction.createdAt)}`}</p><p className="mt-1 text-[10px] text-slate-400">{formatDate(transaction.createdAt)}, {formatTime(transaction.createdAt)}</p></div>
                <div className="text-right"><strong className={`block whitespace-nowrap text-sm ${positive ? "text-emerald-600" : "text-red-600"}`}>{positive ? "+" : ""}{formatEur(transaction.amountEur)}</strong><small className="whitespace-nowrap text-[10px] text-slate-400">Zostatok {formatEur(transaction.balanceAfterEur)}</small></div>
              </div>
            );
          })}
        </div>
      ) : <div className="p-8 text-center text-sm text-slate-500">Zatiaľ nemáš žiadne pohyby kreditu.</div>}
    </section>
  );
}

import NewBookingsHeader from "./NewBookingsHeader";

export default function NewBookingsDashboard({ currentUser }: { currentUser: SessionPayload }) {
  return currentUser.role === "admin" ? <AdminDashboardPage currentUser={currentUser} /> : <UserDashboardPage currentUser={currentUser} />;
}

function AdminDashboardPage({ currentUser }: { currentUser: SessionPayload }) {
  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
      <NewBookingsHeader currentUser={currentUser} activeTab="stats" />
      <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:py-8">
        <div className="hidden" aria-hidden="true" />
        <NewBookingsAdminDashboard />
      </main>
    </div>
  );
}

function UserDashboardPage({ currentUser }: { currentUser: SessionPayload }) {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [stats, setStats] = useState<Stats>({});
  const [cancellationDeadlineHours, setCancellationDeadlineHours] = useState<number>(currentUser.role === "ntc_team" ? 0 : 24);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingAction>(null);
  const [detail, setDetail] = useState<DetailCalendarItem | null>(null);
  const [deletingDetail, setDeletingDetail] = useState<DetailCalendarItem | null>(null);
  const [seriesOverviewGroupId, setSeriesOverviewGroupId] = useState<string | null>(null);
  useModalBackDismiss(Boolean(pending), () => setPending(null));
  const [now] = useState(() => Date.now());

  const loadData = useCallback(async () => {
    const bookingResult = await fetchUserDashboardDataAction();
    setError("");
    if (bookingResult.success) {
      setBookings((bookingResult.bookings || []) as BookingItem[]);
      setStats((bookingResult.stats || {}) as Stats);
      if (typeof (bookingResult as any).cancellationDeadlineHours === "number") {
        setCancellationDeadlineHours((bookingResult as any).cancellationDeadlineHours);
      }
    } else {
      setError(bookingResult.error || "Dáta sa nepodarilo načítať.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const future = useMemo(() => bookings.filter((item) => new Date(item.start).getTime() > now).sort((a, b) => +new Date(a.start) - +new Date(b.start)), [bookings, now]);
  const past = useMemo(() => bookings.filter((item) => new Date(item.start).getTime() <= now).sort((a, b) => +new Date(b.start) - +new Date(a.start)), [bookings, now]);
  const totalPlayedHours = useMemo(
    () =>
      past.reduce((sum, item) => {
        if (item.status === "cancelled") return sum;
        const dur = (new Date(item.end).getTime() - new Date(item.start).getTime()) / 3_600_000;
        return sum + (dur > 0 ? dur : 0);
      }, 0),
    [past]
  );

  const confirm = async () => {
    if (!pending) return;
    setLoading(true);
    const result = pending.type === "delete" ? await deleteBookingAction(pending.booking.id) : await restoreBookingAction(pending.booking.id);
    setPending(null);
    if (!result.success) { setError(result.error || "Operáciu sa nepodarilo dokončiť."); setLoading(false); return; }
    await loadData();
  };

  const toDetailItem = useCallback(
    (b: BookingItem): DetailCalendarItem =>
      toOwnBookingCalendarItem({
        id: b.id,
        courtId: b.courtId,
        start: b.start,
        end: b.end,
        status: b.status,
        title: b.title || "Rezervácia",
        customerName: b.customerName || currentUser.name || "Hráč",
        phone: b.phone || currentUser.phone || undefined,
        priceEur: b.priceEur,
        multisportCardsCount: b.multisportCardsCount,
        isRescheduled: b.isRescheduled,
        recurringGroupId: b.recurringGroupId,
        clientPlayerName: b.clientPlayerName,
      }),
    [currentUser.name, currentUser.phone]
  );

  const confirmDeleteFromDialog = async (deleteEntireSeries = false, explicitTarget?: DetailCalendarItem | null) => {
    const targetItem = explicitTarget || deletingDetail;
    if (!targetItem) return;
    setLoading(true);
    const res = await deleteBookingAction(targetItem.booking.id, deleteEntireSeries);
    setDeletingDetail(null);
    setDetail(null);
    if (!res.success) {
      setError(res.error || "Rezerváciu sa nepodarilo zrušiť.");
      setLoading(false);
      return;
    }
    await loadData();
  };

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
      <NewBookingsHeader currentUser={currentUser} activeTab="stats" />
      <main className="mx-auto max-w-[1400px] px-3.5 py-5 sm:px-6 sm:py-7 lg:py-8 font-sans">
        <div className="mb-5 sm:mb-7 flex flex-col items-center text-center">
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-[0.13em] text-slate-600 shadow-2xs">
            <LayoutDashboard className="h-3.5 w-3.5 text-slate-800" /> Moje rezervácie a štatistika
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl lg:text-4xl">
            Vitaj, {currentUser.name}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Tvoje rezervácie a osobná športová štatistika.
          </p>
          <div className="mt-3.5 flex items-center justify-center">
            <Link
              href="/newbookings"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Späť na kalendár
            </Link>
          </div>
        </div>
        {error && <button onClick={() => setError("")} className="mb-5 w-full rounded-2xl border border-red-200 bg-red-50 p-4 text-left text-sm font-semibold text-red-700">{error}</button>}
        {loading && !bookings.length ? (
          <div className="grid min-h-[320px] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-600" /></div>
        ) : (
          <div className="space-y-5 sm:space-y-7">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
              <StatCard
                icon={Clock3}
                label="Odohrané hodiny"
                period="Tento mesiac"
                value={`${formatHours(stats.pastHoursThisMonth)} hod.`}
                tone="emerald"
              />
              <StatCard
                icon={CalendarDays}
                label="Naplánované hodiny"
                period="Tento mesiac"
                value={`${formatHours(stats.futureHoursThisMonth)} hod.`}
                tone="sky"
              />
              <StatCard
                icon={Activity}
                label="Počet rezervácií"
                period="Tento mesiac"
                value={String(stats.totalBookings || 0)}
                tone="indigo"
              />
              <StatCard
                icon={Trophy}
                label="Odohrané spolu"
                period="Celkovo"
                value={`${formatHours(totalPlayedHours)} hod.`}
                tone="amber"
              />
            </div>
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
              <BookingSection
                title="Nadchádzajúce termíny"
                empty="Nemáš žiadne aktívne rezervácie."
                bookings={future}
                future
                now={now}
                cancellationDeadlineHours={cancellationDeadlineHours}
                onAction={setPending}
                onOpenDetail={(b) => setDetail(toDetailItem(b))}
              />
              <BookingSection
                title="História rezervácií"
                empty="Zatiaľ nemáš históriu rezervácií."
                bookings={past}
                now={now}
                cancellationDeadlineHours={cancellationDeadlineHours}
                onAction={setPending}
              />
            </div>
          </div>
        )}
      </main>
      {detail && (
        <BookingDetailDialog
          detailItem={detail}
          accessMode="restricted"
          court={mockCourts.find((c) => c.id === detail.booking.courtId)}
          canManage={true}
          canCancel={
            currentUser.role === "admin" ||
            new Date(detail.booking.start).getTime() - Date.now() > cancellationDeadlineHours * 3_600_000
          }
          cancellationDeadlineHours={cancellationDeadlineHours}
          currentRole={currentUser.role}
          onClose={() => setDetail(null)}
          onDelete={(target) => {
            setDeletingDetail(target || detail);
            setDetail(null);
          }}
          onOpenSeriesOverview={(groupId) => setSeriesOverviewGroupId(groupId)}
          onNavigateToDate={(targetDate) => {
            const targetKey = getBratislavaDateKey(targetDate);
            router.push(`/newbookings?date=${encodeURIComponent(targetKey)}`);
          }}
          onStartReschedule={(target) => {
            const targetItem = target || detail;
            try {
              sessionStorage.setItem("ntc_pending_reschedule_booking", JSON.stringify(targetItem));
            } catch (e) {
              console.warn("Could not save pending reschedule booking:", e);
            }
            const targetKey = getBratislavaDateKey(new Date(targetItem.booking.start));
            router.push(
              `/newbookings?reschedule=${encodeURIComponent(targetItem.booking.id)}&date=${encodeURIComponent(targetKey)}`
            );
          }}
        />
      )}
      {deletingDetail && (
        <DeleteDialog
          loading={loading}
          error={error || undefined}
          isSeries={Boolean(deletingDetail.booking.recurringGroupId)}
          onCancel={() => {
            setDeletingDetail(null);
            setError("");
          }}
          onConfirm={(deleteSeries) => confirmDeleteFromDialog(deleteSeries, deletingDetail)}
        />
      )}
      {seriesOverviewGroupId && (
        <SeriesOverviewDialog
          recurringGroupId={seriesOverviewGroupId}
          courtName={detail ? formatCourtDisplayName(mockCourts.find((c) => c.id === detail.booking.courtId)) : undefined}
          courts={mockCourts}
          canManageSeries={true}
          onClose={() => setSeriesOverviewGroupId(null)}
          onSelectDate={(targetDate) => {
            const targetKey = getBratislavaDateKey(targetDate);
            router.push(`/newbookings?date=${encodeURIComponent(targetKey)}`);
          }}
          onCancelSingleBooking={async (bookingId) => {
            const res = await deleteBookingAction(bookingId, false);
            if (res.success) {
              await loadData();
            } else {
              setError(res.error || "Termín sa nepodarilo uvoľniť.");
            }
          }}
          onCancelEntireSeries={async (_groupId, selectedTargetItem) => {
            const targetItem = selectedTargetItem || detail || null;
            if (targetItem) {
              await confirmDeleteFromDialog(true, targetItem);
            }
            setSeriesOverviewGroupId(null);
          }}
        />
      )}
      {pending && <div className="fixed inset-0 z-[100] grid place-items-center p-4"><button className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={() => setPending(null)} aria-label="Zavrieť" /><div className="relative w-full max-w-sm rounded-3xl border border-white bg-white p-6 text-center shadow-2xl"><span className={`mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl ${pending.type === "delete" ? "bg-red-50 text-red-600" : "bg-cyan-50 text-cyan-600"}`}>{pending.type === "delete" ? <Trash2 className="h-6 w-6" /> : <RefreshCw className="h-6 w-6" />}</span><h2 className="text-xl font-bold">{pending.type === "delete" ? "Zrušiť rezerváciu?" : "Obnoviť rezerváciu?"}</h2><p className="mt-2 text-sm text-slate-500">{formatDate(pending.booking.start)}, {formatTime(pending.booking.start)} – {formatTime(pending.booking.end)}</p><div className="mt-6 grid grid-cols-2 gap-3"><button onClick={() => setPending(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold">Späť</button><button onClick={confirm} disabled={loading} className={`rounded-xl px-4 py-3 text-sm font-bold text-white ${pending.type === "delete" ? "bg-red-600" : "bg-cyan-600"}`}>{loading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Potvrdiť"}</button></div></div></div>}
    </div>
  );
}
