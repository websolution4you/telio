import type { Metadata } from "next";
import NewBookingsCalendar from "@/components/newbookings/NewBookingsCalendar";
import { fetchAuthorizedCalendarItemsAction, fetchPublicAvailabilityAction } from "@/app/actions/bookings";
import { fetchPricelistsAction, getActivePricelist } from "@/app/actions/pricelists";
import { fetchReservationCategoriesAction } from "@/app/actions/reservationCategories";
import { getSession } from "@/lib/auth/bookingAuth";
import type { BookingUser } from "@/lib/auth/bookingAuth";
import type { RoleBookingPolicy } from "@/lib/bookings/rolePolicy";
import { toPublicCalendarItem, type CalendarAccessMode, type CalendarItem } from "@/lib/bookings/publicAvailability";

import { courts } from "@/lib/bookings/mockBookings";
import { getCoreDb, getCoreServiceDb } from "@/lib/server/supabase";

export const metadata: Metadata = {
  title: "Komplexný rezervačný systém Telio | NTC Bratislava",
  description: "Profesionálny rezervačný kalendár športovísk NTC s hlasovým asistentom Telio.",
};

export default async function NewBookingsPage() {
  const session = await getSession();
  let currentUser: BookingUser | null = null;
  let rolePolicy: RoleBookingPolicy | null = null;

  if (session) {
    const db = getCoreDb();
    let dbUser: any = null;
    const { data, error } = await (db.from("booking_users") as any)
      .select("id, name, email, card_number, phone, role, has_multisport, discount_tier_id")
      .eq("id", session.userId)
      .maybeSingle();

    if (error && (error.message?.includes("has_multisport") || error.message?.includes("discount_tier_id") || (error as any).code === "PGRST204")) {
      const fallback = await db
        .from("booking_users")
        .select("id, name, email, card_number, phone, role")
        .eq("id", session.userId)
        .maybeSingle();
      dbUser = fallback.data ? { ...fallback.data, has_multisport: false, discount_tier_id: "tier-base" } : null;
    } else {
      dbUser = data;
    }

    currentUser = dbUser ? {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      cardNumber: dbUser.card_number,
      phone: dbUser.phone,
      role: dbUser.role,
      hasMultisport: Boolean(dbUser.has_multisport ?? session.hasMultisport),
      discountTierId: dbUser.discount_tier_id || session.discountTierId || "tier-base",
    } : {
      id: session.userId,
      name: session.name,
      email: session.email,
      role: session.role,
      hasMultisport: Boolean(session.hasMultisport),
      discountTierId: session.discountTierId || "tier-base",
    };

    if (session) {
      const policyDb = getCoreServiceDb();
      let { data: policyUser, error: policyUserError } = await (policyDb.from("booking_users") as any)
        .select("role, discount_tier_id")
        .eq("id", session.userId)
        .maybeSingle();
      if (policyUserError && (policyUserError.message?.includes("discount_tier_id") || (policyUserError as any).code === "PGRST204")) {
        const retryPolicyUser = await policyDb
          .from("booking_users")
          .select("role")
          .eq("id", session.userId)
          .maybeSingle();
        policyUser = retryPolicyUser.data;
      }
      if (policyUser?.role) {
        currentUser.role = policyUser.role;
      }
      if (policyUser && "discount_tier_id" in policyUser) {
        currentUser.discountTierId = (policyUser as any).discount_tier_id || "tier-base";
      }
    }
  }

  if (currentUser) {
    const role = currentUser.role || "user";
    const policyDb = getCoreServiceDb();
    const { data: policy, error: policyError } = await policyDb
      .from("role_booking_policies")
      .select("role, max_booking_duration_minutes, booking_horizon_days, discount_eur_per_hour, cancellation_deadline_hours, is_active")
      .eq("role", role)
      .maybeSingle();

    if (policyError) {
      console.error("NewBookingsPage role policy lookup failed:", policyError);
    }
    if (policy) {
      rolePolicy = {
        role: policy.role,
        maxBookingDurationMinutes: Number(policy.max_booking_duration_minutes),
        bookingHorizonDays: Number(policy.booking_horizon_days),
        discountEurPerHour: Number(policy.discount_eur_per_hour),
        cancellationDeadlineHours: Number(policy.cancellation_deadline_hours),
        isActive: Boolean(policy.is_active),
        canMakeRecurring: (policy as any).can_make_recurring != null
          ? Boolean((policy as any).can_make_recurring)
          : (policy.role === "admin" || policy.role === "ntc_team"),
      };
    } else {
      rolePolicy = {
        role: role as any,
        maxBookingDurationMinutes: role === "admin" ? 900 : role === "ntc_team" ? 480 : 120,
        bookingHorizonDays: role === "admin" ? 365 : role === "ntc_team" ? 180 : 14,
        discountEurPerHour: 0,
        cancellationDeadlineHours: role === "admin" || role === "ntc_team" ? 0 : 24,
        isActive: true,
        canMakeRecurring: role === "admin" || role === "ntc_team",
      };
    }
  }

  let initialWalletBalance: number | null = null;
  if (session && currentUser && currentUser.role !== "admin" && currentUser.role !== "ntc_team") {
    const serviceDb = getCoreServiceDb();
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const [{ data: walletData }, { data: pendingPayments }] = await Promise.all([
      serviceDb
        .from("wallets")
        .select("balance_eur")
        .eq("tenant_id", "595cbb6c-1019-41ae-b1c2-a60c13c8dcdf")
        .eq("user_id", session.userId)
        .maybeSingle(),
      serviceDb
        .from("payments")
        .select("amount_eur")
        .eq("tenant_id", "595cbb6c-1019-41ae-b1c2-a60c13c8dcdf")
        .eq("user_id", session.userId)
        .eq("provider", "tatrabanka")
        .in("status", ["processing", "pending"])
        .gte("created_at", fifteenMinutesAgo),
    ]);
    const confirmed = walletData ? Number(walletData.balance_eur) : 0;
    const pending = (pendingPayments || []).reduce((sum, p) => sum + Number(p.amount_eur || 0), 0);
    initialWalletBalance = Math.round((confirmed + pending) * 100) / 100;
  }

  // Polootvorený interval [start, end) s bezpečnou dĺžkou <= 14 × 24h (DST-safe cez UTC milisekundy)
  const nowAnchor = new Date();
  const todayMidnightMs = new Date(nowAnchor.getFullYear(), nowAnchor.getMonth(), nowAnchor.getDate(), 0, 0, 0, 0).getTime();
  const start = new Date(todayMidnightMs - 2 * 24 * 60 * 60 * 1000);
  const end = new Date(todayMidnightMs + 12 * 24 * 60 * 60 * 1000);

  const [pricelistsRes, activePricelist, categoriesResult] = await Promise.all([
    fetchPricelistsAction(),
    getActivePricelist(),
    fetchReservationCategoriesAction(),
  ]);

  let initialItems: CalendarItem[] = [];
  let initialAccessMode: CalendarAccessMode | null = null;

  if (session?.userId) {
    const res = await fetchAuthorizedCalendarItemsAction(start.toISOString(), end.toISOString());
    if (res.success) {
      initialItems = res.items;
      initialAccessMode = res.accessMode;
    }
  } else {
    const res = await fetchPublicAvailabilityAction(start.toISOString(), end.toISOString());
    if (res.success && res.slots) {
      initialItems = res.slots.map(toPublicCalendarItem);
    }
  }

  const initialCategories = categoriesResult?.categories || [];
  const pricelists = pricelistsRes.success && pricelistsRes.pricelists.length > 0
    ? pricelistsRes.pricelists
    : (activePricelist ? [activePricelist] : []);

  return (
    <NewBookingsCalendar
      courts={courts}
      initialItems={initialItems}
      initialAccessMode={initialAccessMode}
      initialCategories={initialCategories}
      currentUser={currentUser}
      rolePolicy={rolePolicy}
      initialWalletBalance={initialWalletBalance}
      activePricelist={activePricelist}
      pricelists={pricelists}
    />
  );
}
