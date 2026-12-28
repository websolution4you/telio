"use server";

import { getCoreDb, getCoreServiceDb } from "@/lib/server/supabase";
import {
    createCalendarEvent,
    deleteCalendarEvent,
    listCalendarEvents
} from "@/lib/server/calendarAdapter";
import { revalidatePath } from "next/cache";
import { getSession, type BookingRole } from "@/lib/auth/bookingAuth";
import { isUserHashUnverified } from "@/lib/auth/passwordHash";
import { walletEnabledForUser } from "@/lib/server/wallet";
import { calculateNtcBookingPrice } from "@/lib/bookings/pricing";
import { getActivePricelist } from "@/app/actions/pricelists";
import { createBratislavaIso, getBratislavaDateKey, getBratislavaDateParts, getCourtOperatingLimitMinutes, getMinBookingDurationMinutes, isAllowedBookingDuration, formatBratislavaDateTime, type RoleBookingPolicy } from "@/lib/bookings/rolePolicy";
import { courts as ntcCourts, openingHours as ntcOpeningHours, type SportType, type BookingSubSlot, type Booking, type BookingStatus } from "@/lib/bookings/mockBookings";
import { logActivity } from "@/lib/server/auditLog";
import {
    type PublicAvailabilityResult,
    type AuthorizedCalendarItemsResult,
    type SeriesBookingsResult,
    type CalendarAccessMode,
    type StaffUserMeta,
    type OwnBookingCalendarItem,
    type StaffBookingCalendarItem,
    validatePublicAvailabilityRange,
    validateCalendarRangeByAccessMode,
    resolveServerAccessMode,
    mapPublicAvailabilityRows,
    mapRestrictedOccupancyRowsToPublicItems,
    mapOwnBookingRowToCalendarItem,
    mapStaffBookingRowToCalendarItem,
    mapNtcTeamEditableAdminRowToCalendarItem,
    isNtcTeamReservationBlockRow,
    isAdminReservationBlockRow,
    mergeRestrictedCalendarItems,
    isValidRecurringGroupId,
    extractValidRecurringGroupIdFromNotes,
} from "@/lib/bookings/publicAvailability";



const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID || "595cbb6c-1019-41ae-b1c2-a60c13c8dcdf";

type VerifiedBookingCaller = {
    userId: string;
    role: BookingRole;
    accessMode: CalendarAccessMode;
    name: string;
};

/**
 * Server-only helper: načíta session a čerstvý riadok z `booking_users` podľa `session.userId`.
 * Nepoužíva `session.role` na autorizačné rozhodnutie. Neznáme roly alebo neexistujúci DB riadok odmietne fail-closed.
 */
async function getVerifiedBookingCaller(): Promise<
    | { ok: true; caller: VerifiedBookingCaller }
    | { ok: false; code: "UNAUTHORIZED" | "FORBIDDEN"; error: string }
> {
    const session = await getSession();
    if (!session || !session.userId) {
        return {
            ok: false,
            code: "UNAUTHORIZED",
            error: "Pre načítanie detailov rezervácií sa musíte prihlásiť.",
        };
    }

    const serviceDb = getCoreServiceDb();
    const { data: userRow, error: userError } = await serviceDb
        .from("booking_users")
        .select("id, role, name, password_hash")
        .eq("id", session.userId)
        .maybeSingle();

    if (userError || !userRow || !userRow.id || isUserHashUnverified(userRow.password_hash)) {
        return {
            ok: false,
            code: "UNAUTHORIZED",
            error: "Používateľský účet sa nepodarilo overiť alebo e-mailová adresa ešte nebola potvrdená.",
        };
    }

    const accessMode = resolveServerAccessMode(userRow.role);
    if (!accessMode) {
        return {
            ok: false,
            code: "FORBIDDEN",
            error: "Vaša rola nemá povolený prístup ku kalendáru.",
        };
    }

    return {
        ok: true,
        caller: {
            userId: userRow.id,
            role: userRow.role as BookingRole,
            accessMode,
            name: typeof userRow.name === "string" ? userRow.name : "",
        },
    };
}

// Helper to parse court ID and metadata from Google Calendar event description/summary
function parseGCalEvent(event: any) {
    const summary = event.summary || "";
    const description = event.description || "";

    // Default values
    let courtId = "";
    let customerName = "";
    let phone = "";
    let source: "web" | "admin" | "voice-assistant" | "google-calendar" = "google-calendar";
    let notes = "";
    let userId = "";

    // Parse structured description lines if they exist
    const cleanDesc = description.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
    const lines = cleanDesc.split(/\r?\n/);
    let hasStructuredLines = false;

    for (const line of lines) {
        const parts = line.split(":");
        if (parts.length >= 2) {
            const key = parts[0].trim().toLowerCase();
            const val = parts.slice(1).join(":").trim();

            if (key === "kurt id" || key === "court id" || key === "courtid" || key === "court") {
                courtId = val;
                hasStructuredLines = true;
            } else if (key === "zákazník" || key === "zakaznik" || key === "customer") {
                customerName = val;
                hasStructuredLines = true;
            } else if (key === "telefón" || key === "telefon" || key === "phone") {
                phone = val;
                hasStructuredLines = true;
            } else if (key === "kanál" || key === "kanal" || key === "source") {
                hasStructuredLines = true;
                if (val.includes("Web")) source = "web";
                else if (val.includes("Recepcia") || val.includes("admin")) source = "admin";
                else if (val.includes("Hlas") || val.includes("assistant") || val.includes("voice")) source = "voice-assistant";
            } else if (key === "poznámka" || key === "poznamka" || key === "notes") {
                notes = val;
                hasStructuredLines = true;
            } else if (key === "vlastník id" || key === "vlastnik id" || key === "user id" || key === "userid") {
                userId = val;
                hasStructuredLines = true;
            }
        }
    }

    // Fallbacks if not structured
    if (!courtId) {
        // Find court ID from description or summary using regex
        const courtPattern = /(badminton|squash|tennis|tennis-clay)-\d+/i;
        const descMatch = description.match(courtPattern);
        if (descMatch) {
            courtId = descMatch[0].toLowerCase();
        } else {
            const summaryMatch = summary.match(courtPattern);
            if (summaryMatch) {
                courtId = summaryMatch[0].toLowerCase();
            }
        }
    }

    if (!customerName) {
        // Fallback customer name from summary (e.g. "Rezervácia: Martin Novák" -> "Martin Novák")
        customerName = summary.replace(/^(Rezervácia|Booking|Taxi):\s*/i, "").trim() || "Zákazník";
    }

    // Determine status (blocked if it represents maintenance/admin blocks)
    let status: "confirmed" | "blocked" = "confirmed";
    if (summary.toLowerCase().includes("údržba") || summary.toLowerCase().includes("maintenance") || summary.toLowerCase().includes("blokovanie")) {
        status = "blocked";
    }

    return {
        id: event.id,
        courtId: courtId || "badminton-1", // Fallback court if not resolved
        title: notes || summary || "Rezervácia",
        customerName,
        phone: phone || undefined,
        start: event.start?.dateTime || event.start?.date || "",
        end: event.end?.dateTime || event.end?.date || "",
        status,
        source,
        user_id: userId || undefined
    };
}

async function loadStaffBookingItemsInRange(
    startIso: string,
    endIso: string
): Promise<StaffBookingCalendarItem[]> {
    const db = getCoreServiceDb();

    const { data, error } = await db
        .from("bookings")
        .select("id, court_id, start_at, end_at, status, customer_name, customer_phone, user_id, price_eur, notes")
        .eq("tenant_id", TENANT_ID)
        .neq("status", "cancelled")
        .gt("end_at", startIso)
        .lt("start_at", endIso)
        .order("start_at", { ascending: true });

    if (error) {
        throw new Error(`Database error: ${error.message}`);
    }

    const userIds = Array.from(new Set((data || []).map((r) => r.user_id).filter(Boolean))) as string[];
    const userMap = new Map<string, StaffUserMeta>();
    if (userIds.length > 0) {
        const { data: usersData } = await db
            .from("booking_users")
            .select("id, role, card_number, name")
            .in("id", userIds);
        if (usersData) {
            for (const u of usersData) {
                userMap.set(u.id, {
                    role: u.role,
                    cardNumber: u.card_number || undefined,
                    name: u.name,
                });
            }
        }
    }

    const staffItems: StaffBookingCalendarItem[] = [];
    for (const row of data || []) {
        const mapped = mapStaffBookingRowToCalendarItem(row, userMap, false);
        if (mapped) {
            staffItems.push(mapped);
        }
    }

    return staffItems;
}

export async function fetchAuthorizedCalendarItemsAction(
    startDateIso: string,
    endDateIso: string
): Promise<AuthorizedCalendarItemsResult> {
    try {
        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok) {
            return {
                success: false,
                code: authResult.code,
                error: authResult.error,
            };
        }

        const { caller } = authResult;
        const validation = validateCalendarRangeByAccessMode(startDateIso, endDateIso, caller.accessMode);
        if (!validation.valid) {
            return {
                success: false,
                code: validation.code,
                error: validation.error,
            };
        }

        if (caller.accessMode === "staff") {
            const staffItems = await loadStaffBookingItemsInRange(validation.start, validation.end);
            return {
                success: true,
                accessMode: "staff",
                items: staffItems,
            };
        }

        // Restricted vetva (`user`, `trainer`, `ntc_team`):
        // 1. Bezpečná obsadenosť všetkých aktívnych rezervácií v intervale (s Q.1 výnimkou pre serverovú extrakciu courtId z notes)
        // 2. Vlastné rezervácie prihláseného používateľa
        // 3. Pre rolu `ntc_team` navyše VÝHRADNE bloky s dôvodom "Rezervácia Admin" (`admin_reservation`), kde môžu upravovať rozpis svojich hráčov (`subSlots`), zatiaľ čo Údržba, Tréningy a bežné klientske rezervácie zostávajú anonymné "Obsadené"
        const db = getCoreServiceDb();
        const [occupancyRes, ownRes, ntcTeamAdminRes] = await Promise.all([
            db
                .from("bookings")
                .select("court_id,start_at,end_at,status,notes")
                .eq("tenant_id", TENANT_ID)
                .in("status", ["confirmed", "pending", "blocked"])
                .gt("end_at", validation.start)
                .lt("start_at", validation.end),
            db
                .from("bookings")
                .select("id,court_id,start_at,end_at,status,customer_name,customer_phone,price_eur,notes")
                .eq("tenant_id", TENANT_ID)
                .eq("user_id", caller.userId)
                .neq("status", "cancelled")
                .gt("end_at", validation.start)
                .lt("start_at", validation.end)
                .order("start_at", { ascending: true }),
            caller.role === "ntc_team"
                ? db
                    .from("bookings")
                    .select("id,court_id,start_at,end_at,status,customer_name,user_id,notes")
                    .eq("tenant_id", TENANT_ID)
                    .eq("status", "blocked")
                    .gt("end_at", validation.start)
                    .lt("start_at", validation.end)
                    .order("start_at", { ascending: true })
                : Promise.resolve({ data: null, error: null }),
        ]);

        if (occupancyRes.error || ownRes.error || ntcTeamAdminRes.error) {
            console.error("[fetchAuthorizedCalendarItemsAction] Restricted DB query failed");
            return {
                success: false,
                code: "DB_ERROR",
                error: "Kalendár sa nepodarilo načítať. Skúste to prosím neskôr.",
            };
        }

        const { items: publicItems } = mapRestrictedOccupancyRowsToPublicItems(occupancyRes.data);
        const ownItems: OwnBookingCalendarItem[] = [];
        for (const row of ownRes.data || []) {
            const mappedOwn = mapOwnBookingRowToCalendarItem(row, caller.name, false);
            if (mappedOwn) {
                ownItems.push(mappedOwn);
            }
        }

        const editableAdminItems: StaffBookingCalendarItem[] = [];
        if (caller.role === "ntc_team" && ntcTeamAdminRes.data) {
            for (const row of ntcTeamAdminRes.data) {
                const mappedAdminBlock = mapNtcTeamEditableAdminRowToCalendarItem(row, false, caller.userId);
                if (mappedAdminBlock) {
                    editableAdminItems.push(mappedAdminBlock);
                }
            }
        }

        const mergedItems = mergeRestrictedCalendarItems(publicItems, ownItems, editableAdminItems);
        return {
            success: true,
            accessMode: "restricted",
            items: mergedItems,
        };
    } catch (error) {
        console.error("[fetchAuthorizedCalendarItemsAction] Unexpected error:", error);
        return {
            success: false,
            code: "DB_ERROR",
            error: "Kalendár sa nepodarilo načítať. Skúste to prosím neskôr.",
        };
    }
}

export async function fetchBookingsAction(startDateIso: string, endDateIso: string) {
    try {
        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok) {
            return {
                success: false,
                code: authResult.code,
                error: authResult.error,
            };
        }

        if (authResult.caller.accessMode !== "staff") {
            return {
                success: false,
                code: "FORBIDDEN",
                error: "Nemáte oprávnenie na načítanie detailných rezervácií.",
            };
        }

        const validation = validateCalendarRangeByAccessMode(startDateIso, endDateIso, "staff");
        if (!validation.valid) {
            return {
                success: false,
                code: validation.code,
                error: validation.error,
            };
        }

        const staffItems = await loadStaffBookingItemsInRange(validation.start, validation.end);
        return {
            success: true,
            bookings: staffItems.map((item) => item.booking),
        };
    } catch (error: any) {
        console.error("fetchBookingsAction failed:", error);
        return { success: false, error: error.message || "Failed to load bookings" };
    }
}

export async function fetchPublicAvailabilityAction(
    startDateIso: string,
    endDateIso: string
): Promise<PublicAvailabilityResult> {
    const validation = validatePublicAvailabilityRange(startDateIso, endDateIso);
    if (!validation.valid) {
        return {
            success: false,
            code: validation.code,
            error: validation.error,
        };
    }

    try {
        const db = getCoreServiceDb();
        const { data, error } = await db
            .from("bookings")
            .select("court_id,start_at,end_at,status,notes")
            .eq("tenant_id", TENANT_ID)
            .in("status", ["confirmed", "pending", "blocked"])
            .gt("end_at", validation.start)
            .lt("start_at", validation.end);

        if (error) {
            console.error("[fetchPublicAvailabilityAction] DB query failed");
            return {
                success: false,
                code: "DB_ERROR",
                error: "Dostupnosť sa nepodarilo načítať. Skúste to prosím neskôr.",
            };
        }

        const { slots, skippedCount } = mapPublicAvailabilityRows(data);
        if (skippedCount > 0) {
            console.warn(`[fetchPublicAvailabilityAction] Ignored ${skippedCount} rows with missing or invalid court_id/timestamps`);
        }

        return {
            success: true,
            slots,
        };
    } catch {
        console.error("[fetchPublicAvailabilityAction] Unexpected error");
        return {
            success: false,
            code: "DB_ERROR",
            error: "Dostupnosť sa nepodarilo načítať. Skúste to prosím neskôr.",
        };
    }
}

export async function createBookingAction(payload: {
    courtId: string;
    title: string;
    customerName: string;
    phone?: string;
    start: string;
    end: string;
    status: "confirmed" | "blocked";
    source: "web" | "admin" | "voice-assistant" | "google-calendar";
    operationId?: string;
    multisportCardsCount?: number;
    adminBlockType?: string;
    clientPlayerName?: string;
}) {
    try {
        const session = await getSession();
        if (!session) {
            return { success: false, error: "Pre vytvorenie rezervácie sa musíte prihlásiť." };
        }

        const db = getCoreDb();
        const serviceDb = getCoreServiceDb();
        let { data: bookingUser, error: userError } = await serviceDb
            .from("booking_users")
            .select("role, card_number, discount_tier_id, password_hash")
            .eq("id", session.userId)
            .maybeSingle();
        if (userError && (userError.message?.includes("discount_tier_id") || (userError as any).code === "PGRST204")) {
            const fallback = await serviceDb
                .from("booking_users")
                .select("role, card_number, password_hash")
                .eq("id", session.userId)
                .maybeSingle();
            bookingUser = fallback.data ? { ...fallback.data, discount_tier_id: "tier-base" } : null;
            userError = fallback.error;
        }
        if (userError || !bookingUser) return { success: false, error: "Používateľský účet sa nepodarilo overiť." };
        if (isUserHashUnverified((bookingUser as any).password_hash)) {
            return { success: false, error: "Pre vytvorenie rezervácie musíte najprv potvrdiť vašu e-mailovú adresu." };
        }
        const isCallerAdmin = bookingUser.role === "admin";
        const isCallerNtcTeam = bookingUser.role === "ntc_team";
        if (payload.source === "admin" && !isCallerAdmin && !isCallerNtcTeam) {
            return { success: false, error: "Nemáte oprávnenie blokovať kurt." };
        }

        const bookingStart = new Date(payload.start);
        const bookingEnd = new Date(payload.end);
        const bookingStartMs = bookingStart.getTime();
        const bookingEndMs = bookingEnd.getTime();
        if (!Number.isFinite(bookingStartMs) || !Number.isFinite(bookingEndMs) || bookingEndMs <= bookingStartMs) {
            return { success: false, error: "Neplatný termín rezervácie." };
        }

        let roleDiscountEurPerHour = 0;
        if (!isCallerAdmin) {
            const { data: rawPolicy, error: policyError } = await serviceDb
                .from("role_booking_policies")
                .select("max_booking_duration_minutes, booking_horizon_days, discount_eur_per_hour, is_active")
                .eq("role", bookingUser.role)
                .maybeSingle();
            const policy = rawPolicy || (isCallerNtcTeam
                ? { max_booking_duration_minutes: 480, booking_horizon_days: 180, discount_eur_per_hour: 0, is_active: true }
                : { max_booking_duration_minutes: 120, booking_horizon_days: 14, discount_eur_per_hour: 0, is_active: true });
            if (policyError || !policy) return { success: false, error: "Pravidlá vašej roly sa nepodarilo načítať." };
            if (!policy.is_active) return { success: false, error: "Rezervácie sú pre vašu rolu momentálne deaktivované." };

            const durationMinutes = Math.round((bookingEndMs - bookingStartMs) / 60000);
            const minDurationMinutes = getMinBookingDurationMinutes(bookingUser.role);
            if (!isAllowedBookingDuration(durationMinutes, Number(policy.max_booking_duration_minutes), minDurationMinutes)) {
                return { success: false, error: "Vybraná dĺžka rezervácie nie je pre vašu rolu povolená." };
            }
            if (durationMinutes > getCourtOperatingLimitMinutes(payload.courtId, bookingStart)) {
                return { success: false, error: "Rezervácia presahuje údržbu alebo otváracie hodiny kurtu." };
            }

            const now = new Date();
            const todayKey = getBratislavaDateKey(now);
            const maxDate = new Date(`${todayKey}T12:00:00`);
            maxDate.setDate(maxDate.getDate() + Number(policy.booking_horizon_days));
            if (bookingStart < now) return { success: false, error: "Rezerváciu v minulosti nie je možné vytvoriť." };
            if (getBratislavaDateKey(bookingStart) > getBratislavaDateKey(maxDate)) {
                return { success: false, error: `Rezerváciu je možné vytvoriť maximálne ${policy.booking_horizon_days} dní vopred.` };
            }
            roleDiscountEurPerHour = Number(policy.discount_eur_per_hour);
        }

        console.log(`Creating booking in Supabase for NTC Tenant: ${TENANT_ID}`);

        // 1. Check for overlapping bookings in Supabase for the same court

        const searchRangeStart = new Date(bookingStartMs - 24 * 60 * 60 * 1000).toISOString();
        const searchRangeEnd = new Date(bookingEndMs + 24 * 60 * 60 * 1000).toISOString();

        const { data: existingBookings, error: checkError } = await db
            .from("bookings")
            .select("id, notes, start_at, end_at")
            .eq("tenant_id", TENANT_ID)
            .neq("status", "cancelled")
            .gte("end_at", searchRangeStart)
            .lte("start_at", searchRangeEnd);

        if (checkError) {
            console.error("Failed to check existing bookings:", checkError.message);
            throw new Error(`Database check error: ${checkError.message}`);
        }

        const hasConflict = (existingBookings || []).some(row => {
            let courtId = "";
            try {
                const parsed = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {});
                courtId = parsed.courtId || "";
            } catch (e) {
                console.error("Failed to parse notes JSON:", e);
            }
            if (courtId !== payload.courtId) return false;

            const existingStartMs = new Date(row.start_at).getTime();
            const existingEndMs = new Date(row.end_at).getTime();

            return (existingStartMs < bookingEndMs && existingEndMs > bookingStartMs);
        });

        if (hasConflict) {
            return { success: false, error: "Vybraný kurt je v tomto čase už zarezervovaný." };
        }

        const durationMin = Math.round((bookingEndMs - bookingStartMs) / 60000);
        const isRegistered = Boolean(bookingUser);
        const multisportCount = Math.min(2, Math.max(0, Math.floor(payload.multisportCardsCount || 0)));

        const activePricelist = await getActivePricelist(payload.start);
        const pricingResult = calculateNtcBookingPrice(
            payload.courtId,
            payload.start,
            durationMin,
            isRegistered,
            roleDiscountEurPerHour,
            multisportCount,
            activePricelist,
            (bookingUser as any)?.discount_tier_id
        );
        let calculatedPrice = 0.00;
        let effectiveBlockType = payload.adminBlockType;
        let effectiveStatus = payload.status;
        let effectiveSource = payload.source;
        let effectiveCustomerName = payload.customerName;

        if (isCallerAdmin) {
            calculatedPrice = 0.00;
            effectiveStatus = "blocked";
            effectiveSource = "admin";
            effectiveCustomerName = (payload.customerName && payload.customerName !== "Admin User")
                ? payload.customerName
                : (effectiveBlockType || "Rezervácia Admin");
        } else if (isCallerNtcTeam) {
            // Člen NTC tímu vytvára bezkreditovú rezerváciu VÝHRADNE ako "NTC Tím", 0.00 €
            calculatedPrice = 0.00;
            effectiveBlockType = "NTC Tím";
            effectiveStatus = "blocked";
            effectiveSource = "admin";
            effectiveCustomerName = payload.clientPlayerName?.trim() || "NTC Tím";
        } else {
            calculatedPrice = pricingResult.totalPriceEur;
            effectiveBlockType = undefined;
        }

        const notesObj = {
            courtId: payload.courtId,
            source: effectiveSource,
            notes: payload.title,
            multisportCardsCount: isCallerAdmin || isCallerNtcTeam ? 0 : multisportCount,
            priceEur: calculatedPrice,
            adminBlockType: effectiveBlockType,
            clientPlayerName: payload.clientPlayerName?.trim() || undefined
        };
        const useWallet = !isCallerAdmin && !isCallerNtcTeam && payload.source !== "admin" && walletEnabledForUser(session.userId);

        let bookingId: string;
        let wallet: { chargedEur: number; balanceEur: number; created: boolean } | undefined;

        if (useWallet) {
            if (!payload.operationId) {
                return { success: false, error: "Chýba identifikátor rezervácie. Skúste to znova." };
            }
            const walletDb = getCoreServiceDb();

            if (calculatedPrice === 0.00) {
                // Bezplatná rezervácia: nestrháva žiadny kredit
                const { data: dbBooking, error: dbError } = await walletDb
                    .from("bookings")
                    .insert({
                        tenant_id: TENANT_ID,
                        court_id: payload.courtId,
                        sport: payload.courtId.replace(/-\d+$/, ""),
                        customer_name: payload.customerName,
                        customer_phone: payload.phone || null,
                        start_at: payload.start,
                        end_at: payload.end,
                        status: payload.status,
                        notes: JSON.stringify(notesObj),
                        user_id: session.userId,
                        price_eur: 0.00
                    })
                    .select()
                    .single();

                if (dbError) throw new Error(`Database error: ${dbError.message}`);
                bookingId = dbBooking.id;

                const { data: userWallet } = await walletDb
                    .from("wallets")
                    .select("id, balance_eur")
                    .eq("user_id", session.userId)
                    .maybeSingle();

                if (userWallet) {
                    await walletDb.from("wallet_transactions").insert({
                        wallet_id: userWallet.id,
                        tenant_id: TENANT_ID,
                        user_id: session.userId,
                        booking_id: bookingId,
                        type: "booking_charge",
                        amount_eur: 0.00,
                        idempotency_key: payload.operationId,
                        metadata: {
                            court_id: payload.courtId,
                            multisport_cards_count: multisportCount,
                            price_eur: 0.00
                        }
                    });
                }

                wallet = {
                    chargedEur: 0.00,
                    balanceEur: Number(userWallet?.balance_eur ?? 0),
                    created: true
                };
            } else {
                // Platená rezervácia: overenie a odčítanie z peňaženky
                let { data: userWallet } = await walletDb
                    .from("wallets")
                    .select("id, balance_eur")
                    .eq("user_id", session.userId)
                    .maybeSingle();

                let currentBalCents = Math.round(Number(userWallet?.balance_eur ?? 0) * 100);
                const requiredPriceCents = Math.round(calculatedPrice * 100);

                if (currentBalCents < requiredPriceCents) {
                    try {
                        const { reconcileWalletCardPayAction } = await import("./wallet");
                        const recRes = await reconcileWalletCardPayAction();
                        if (recRes.success && recRes.successful > 0) {
                            const { data: freshWallet } = await walletDb
                                .from("wallets")
                                .select("id, balance_eur")
                                .eq("user_id", session.userId)
                                .maybeSingle();
                            if (freshWallet) {
                                userWallet = freshWallet;
                                currentBalCents = Math.round(Number(freshWallet.balance_eur) * 100);
                            }
                        }
                    } catch (cardPayErr) {
                        console.error("CardPay booking reconciliation check failed:", cardPayErr);
                    }

                    if (currentBalCents < requiredPriceCents) {
                        return {
                            success: false,
                            error: `Nedostatočný zostatok v peňaženke. Potrebná suma: ${calculatedPrice.toFixed(2)} €, aktuálny zostatok: ${(currentBalCents / 100).toFixed(2)} €.`,
                        };
                    }
                }

                const newBal = Math.round(currentBalCents - requiredPriceCents) / 100;
                if (userWallet) {
                    await walletDb
                        .from("wallets")
                        .update({ balance_eur: newBal, updated_at: new Date().toISOString() })
                        .eq("id", userWallet.id);
                }

                const { data: dbBooking, error: dbError } = await walletDb
                    .from("bookings")
                    .insert({
                        tenant_id: TENANT_ID,
                        court_id: payload.courtId,
                        sport: payload.courtId.replace(/-\d+$/, ""),
                        customer_name: payload.customerName,
                        customer_phone: payload.phone || null,
                        start_at: payload.start,
                        end_at: payload.end,
                        status: payload.status,
                        notes: JSON.stringify(notesObj),
                        user_id: session.userId,
                        price_eur: calculatedPrice
                    })
                    .select()
                    .single();

                if (dbError) throw new Error(`Database error: ${dbError.message}`);
                bookingId = dbBooking.id;

                if (userWallet) {
                    await walletDb.from("wallet_transactions").insert({
                        wallet_id: userWallet.id,
                        tenant_id: TENANT_ID,
                        user_id: session.userId,
                        booking_id: bookingId,
                        type: "booking_charge",
                        amount_eur: -calculatedPrice,
                        idempotency_key: payload.operationId,
                        metadata: {
                            court_id: payload.courtId,
                            multisport_cards_count: multisportCount,
                            price_eur: calculatedPrice
                        }
                    });
                }

                wallet = {
                    chargedEur: calculatedPrice,
                    balanceEur: newBal,
                    created: true
                };
            }
        } else {
            const { data: dbBooking, error: dbError } = await db
                .from("bookings")
                .insert({
                    tenant_id: TENANT_ID,
                    court_id: payload.courtId,
                    sport: payload.courtId.replace(/-\d+$/, ""),
                    customer_name: effectiveCustomerName,
                    customer_phone: payload.phone || null,
                    start_at: payload.start,
                    end_at: payload.end,
                    status: effectiveStatus,
                    notes: JSON.stringify(notesObj),
                    user_id: session.userId,
                    price_eur: calculatedPrice
                })
                .select()
                .single();

            if (dbError) throw new Error(`Database error: ${dbError.message}`);
            bookingId = dbBooking.id;
        }

        const localStartStr = formatBratislavaDateTime(payload.start);
        const localEndStr = formatBratislavaDateTime(payload.end);

        await logActivity({
            action: "booking.create",
            category: "bookings",
            entityType: "booking",
            entityId: bookingId,
            entityName: `${payload.courtId} (${localStartStr || payload.start.slice(0, 16).replace("T", " ")}) - ${payload.customerName}`,
            description: `Vytvorená nová rezervácia pre ${payload.customerName} na ${payload.courtId} (${calculatedPrice.toFixed(2)} €)`,
            changes: {
                before: null,
                after: {
                    courtId: payload.courtId,
                    startTime: localStartStr || payload.start,
                    endTime: localEndStr || payload.end,
                    customerName: payload.customerName,
                    priceEur: calculatedPrice,
                    source: payload.source,
                }
            },
            metadata: {
                courtId: payload.courtId,
                source: payload.source,
                multisportCardsCount: payload.multisportCardsCount || 0,
                chargedEur: wallet?.chargedEur ?? 0,
            }
        });

        revalidatePath("/bookings");
        revalidatePath("/newbookings");
        return {
            success: true,
            booking: {
                id: bookingId,
                user_id: session.userId,
                ...payload,
                customerName: effectiveCustomerName,
                status: effectiveStatus,
                source: effectiveSource,
                adminBlockType: effectiveBlockType,
                priceEur: calculatedPrice,
            },
            wallet,
        };
    } catch (error: any) {
        console.error("createBookingAction failed:", error);
        return { success: false, error: error.message || "Failed to create booking" };
    }
}

export type CreateRecurringBookingPayload = {
    courtId: string;
    title?: string;
    customerName?: string;
    phone?: string;
    start: string;
    end: string;
    repeatFrequency?: "daily" | "weekly" | "monthly" | "yearly";
    frequencyWeeks?: number; // 1 = každý týždeň, 2 = každý 2. týždeň
    daysOfWeek?: number[];   // [1, 2, 3, 4, 5, 6, 0] (1=Po .. 0=Ne)
    untilDate?: string;      // "YYYY-MM-DD"
    repeatWeeks?: number;
    adminBlockType?: string;
    clientPlayerName?: string;
};

export async function createRecurringBookingAction(payload: CreateRecurringBookingPayload) {
    try {
        const session = await getSession();
        if (!session) {
            return { success: false, error: "Pre vytvorenie rezervácie sa musíte prihlásiť." };
        }

        const serviceDb = getCoreServiceDb();
        const { data: bookingUser, error: userError } = await serviceDb
            .from("booking_users")
            .select("role, card_number, password_hash")
            .eq("id", session.userId)
            .maybeSingle();

        if (userError || !bookingUser) {
            return { success: false, error: "Používateľský účet sa nepodarilo overiť." };
        }

        if (isUserHashUnverified((bookingUser as any).password_hash)) {
            return { success: false, error: "Pre vytvorenie rezervácie musíte najprv potvrdiť vašu e-mailovú adresu." };
        }

        const userRole = bookingUser.role as BookingRole;
        let canMakeRecurring = userRole === "admin" || userRole === "ntc_team";
        if (!canMakeRecurring) {
            const { data: policy } = await serviceDb
                .from("role_booking_policies")
                .select("can_make_recurring")
                .eq("role", userRole)
                .maybeSingle();
            if (policy && (policy as any).can_make_recurring) {
                canMakeRecurring = true;
            }
        }

        if (!canMakeRecurring) {
            return { success: false, error: "Vaša rola nemá oprávnenie na vytváranie opakovaných rezervácií." };
        }

        const firstStart = new Date(payload.start);
        const firstEnd = new Date(payload.end);
        const durationMs = firstEnd.getTime() - firstStart.getTime();

        if (isNaN(firstStart.getTime()) || isNaN(firstEnd.getTime()) || durationMs <= 0) {
            return { success: false, error: "Neplatný čas rezervácie." };
        }

        const repeatFrequency = payload.repeatFrequency || "weekly";

        let endDate: Date;
        if (payload.untilDate) {
            endDate = new Date(payload.untilDate + "T23:59:59");
        } else if (payload.repeatWeeks) {
            endDate = new Date(firstStart.getTime() + (payload.repeatWeeks - 1) * 7 * 24 * 60 * 60 * 1000 + 24 * 60 * 60 * 1000);
        } else {
            endDate = new Date(firstStart);
            endDate.setMonth(endDate.getMonth() + 3);
        }

        // No 12-month cap for recurring bookings
        const safetyCap = new Date(firstStart);
        safetyCap.setFullYear(safetyCap.getFullYear() + 10);
        if (endDate > safetyCap) {
            endDate = safetyCap;
        }

        type SlotOccur = { start: Date; end: Date; dateStr: string };
        const candidateSlots: SlotOccur[] = [];

        const firstBratislava = getBratislavaDateParts(firstStart);
        const bHour = firstBratislava.hour;
        const bMinute = firstBratislava.minute;

        if (repeatFrequency === "daily") {
            let current = new Date(firstStart);
            while (current <= endDate && candidateSlots.length < 1500) {
                const slotIso = createBratislavaIso(current, bHour, bMinute);
                const slotStart = new Date(slotIso);
                const slotEnd = new Date(slotStart.getTime() + durationMs);
                const dateStr = new Intl.DateTimeFormat("sk-SK", {
                    timeZone: "Europe/Bratislava",
                    day: "numeric", month: "numeric", year: "numeric"
                }).format(slotStart);
                candidateSlots.push({ start: slotStart, end: slotEnd, dateStr });
                current.setDate(current.getDate() + 1);
            }
        } else if (repeatFrequency === "monthly") {
            let current = new Date(firstStart);
            const originalDay = firstStart.getDate();
            while (current <= endDate && candidateSlots.length < 1500) {
                const slotIso = createBratislavaIso(current, bHour, bMinute);
                const slotStart = new Date(slotIso);
                const slotEnd = new Date(slotStart.getTime() + durationMs);
                const dateStr = new Intl.DateTimeFormat("sk-SK", {
                    timeZone: "Europe/Bratislava",
                    day: "numeric", month: "numeric", year: "numeric"
                }).format(slotStart);
                candidateSlots.push({ start: slotStart, end: slotEnd, dateStr });

                current = new Date(current.getFullYear(), current.getMonth() + 1, originalDay, 12, 0, 0, 0);
            }
        } else if (repeatFrequency === "yearly") {
            let current = new Date(firstStart);
            while (current <= endDate && candidateSlots.length < 1500) {
                const slotIso = createBratislavaIso(current, bHour, bMinute);
                const slotStart = new Date(slotIso);
                const slotEnd = new Date(slotStart.getTime() + durationMs);
                const dateStr = new Intl.DateTimeFormat("sk-SK", {
                    timeZone: "Europe/Bratislava",
                    day: "numeric", month: "numeric", year: "numeric"
                }).format(slotStart);
                candidateSlots.push({ start: slotStart, end: slotEnd, dateStr });

                current = new Date(current.getFullYear() + 1, current.getMonth(), current.getDate(), 12, 0, 0, 0);
            }
        } else {
            // "weekly"
            const frequencyWeeks = payload.frequencyWeeks === 2 ? 2 : 1;
            const selectedDays = (payload.daysOfWeek && payload.daysOfWeek.length > 0)
                ? payload.daysOfWeek
                : [firstStart.getDay()];

            // Loop week by week starting from Monday of firstStart's week
            let currentWeekBase = new Date(firstStart);
            const dayOfWeekIndex = (currentWeekBase.getDay() + 6) % 7; // 0 for Mon, 6 for Sun
            currentWeekBase.setDate(currentWeekBase.getDate() - dayOfWeekIndex);
            currentWeekBase.setHours(0, 0, 0, 0);

            while (currentWeekBase <= endDate && candidateSlots.length < 1500) {
                for (const dow of selectedDays) {
                    const dayOffset = (dow === 0 ? 7 : dow) - 1; // 0 for Mon, 6 for Sun
                    const dayCandidate = new Date(currentWeekBase);
                    dayCandidate.setDate(dayCandidate.getDate() + dayOffset);

                    const slotIso = createBratislavaIso(dayCandidate, bHour, bMinute);
                    const slotDate = new Date(slotIso);
                    const slotEnd = new Date(slotDate.getTime() + durationMs);

                    if (slotDate.getTime() >= firstStart.getTime() && slotDate.getTime() <= endDate.getTime()) {
                        const dateStr = new Intl.DateTimeFormat("sk-SK", {
                            timeZone: "Europe/Bratislava",
                            day: "numeric",
                            month: "numeric",
                            year: "numeric"
                        }).format(slotDate);
                        candidateSlots.push({ start: slotDate, end: slotEnd, dateStr });
                    }
                }

                currentWeekBase.setDate(currentWeekBase.getDate() + 7 * frequencyWeeks);
            }
        }

        candidateSlots.sort((a, b) => a.start.getTime() - b.start.getTime());

        if (candidateSlots.length === 0) {
            return {
                success: false,
                error: "Podľa zvolených kritérií a dátumu ukončenia nevznikli žiadne termíny."
            };
        }

        const rangeStartIso = new Date(candidateSlots[0].start.getTime() - 24 * 60 * 60 * 1000).toISOString();
        const rangeEndIso = new Date(candidateSlots[candidateSlots.length - 1].end.getTime() + 24 * 60 * 60 * 1000).toISOString();

        const db = getCoreDb();
        const { data: existingBookings, error: checkError } = await db
            .from("bookings")
            .select("id, notes, start_at, end_at")
            .eq("tenant_id", TENANT_ID)
            .neq("status", "cancelled")
            .gte("end_at", rangeStartIso)
            .lte("start_at", rangeEndIso);

        if (checkError) {
            console.error("Failed to check existing bookings for recurrence:", checkError.message);
            throw new Error(`Database check error: ${checkError.message}`);
        }

        const validSlots: SlotOccur[] = [];
        const skippedDates: string[] = [];

        for (const slot of candidateSlots) {
            const slotStartMs = slot.start.getTime();
            const slotEndMs = slot.end.getTime();

            const isConflict = (existingBookings || []).some(row => {
                let rowCourtId = "";
                try {
                    const parsed = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {});
                    rowCourtId = parsed.courtId || "";
                } catch (e) {
                    // ignore
                }
                if (rowCourtId !== payload.courtId) return false;

                const exStart = new Date(row.start_at).getTime();
                const exEnd = new Date(row.end_at).getTime();
                return (exStart < slotEndMs && exEnd > slotStartMs);
            });

            if (isConflict) {
                skippedDates.push(slot.dateStr);
            } else {
                validSlots.push(slot);
            }
        }

        if (validSlots.length === 0) {
            return {
                success: false,
                error: "Všetky vybrané termíny sú už obsadené inými rezerváciami.",
                skippedDates
            };
        }

        const recurringGroupId = `rec_${crypto.randomUUID()}`;
        const isCallerAdmin = userRole === "admin";
        const isCallerNtcTeam = userRole === "ntc_team";

        let effectiveBlockType: string | undefined = undefined;
        let effectiveStatus: BookingStatus = "confirmed";
        let effectiveSource = "web";
        let finalCustomerName = payload.customerName || session.name;
        let baseTitle = payload.title?.trim() || "Rezervácia";

        if (isCallerAdmin) {
            effectiveBlockType = payload.adminBlockType || "Rezervácia Admin";
            effectiveStatus = "blocked";
            effectiveSource = "admin";
            finalCustomerName = payload.clientPlayerName || (payload.customerName && payload.customerName !== "Admin User" ? payload.customerName : effectiveBlockType);
            baseTitle = payload.title?.trim() || effectiveBlockType;
        } else if (isCallerNtcTeam) {
            effectiveBlockType = "NTC Tím";
            effectiveStatus = "blocked";
            effectiveSource = "admin";
            finalCustomerName = payload.clientPlayerName?.trim() || "NTC Tím";
            baseTitle = payload.title?.trim() || "NTC Tím";
        }

        const rowsToInsert = validSlots.map(slot => ({
            tenant_id: TENANT_ID,
            court_id: payload.courtId,
            sport: payload.courtId.replace(/-\d+$/, ""),
            customer_name: finalCustomerName,
            customer_phone: payload.phone || null,
            start_at: slot.start.toISOString(),
            end_at: slot.end.toISOString(),
            status: effectiveStatus,
            notes: JSON.stringify({
                courtId: payload.courtId,
                source: effectiveSource,
                notes: baseTitle,
                recurringGroupId,
                clientPlayerName: payload.clientPlayerName || undefined,
                adminBlockType: effectiveBlockType,
                repeatWeeks: candidateSlots.length,
            }),
            user_id: session.userId,
            price_eur: 0.00
        }));

        const { data: inserted, error: insertError } = await db
            .from("bookings")
            .insert(rowsToInsert)
            .select();

        if (insertError) {
            console.error("createRecurringBookingAction insert failed:", insertError);
            throw new Error(`Chyba databázy: ${insertError.message}`);
        }

        await logActivity({
            action: "booking.create_recurring",
            category: "bookings",
            entityType: "booking_series",
            entityId: recurringGroupId,
            entityName: `${payload.courtId} - séria (${validSlots.length} termínov) - ${finalCustomerName}`,
            description: `Vytvorená séria ${validSlots.length} opakovaných rezervácií pre ${finalCustomerName} na ${payload.courtId}`,
            changes: {
                before: null,
                after: {
                    courtId: payload.courtId,
                    recurringGroupId,
                    createdCount: validSlots.length,
                    totalRequested: candidateSlots.length,
                    customerName: finalCustomerName,
                }
            },
            metadata: {
                courtId: payload.courtId,
                recurringGroupId,
                createdCount: validSlots.length,
                totalRequested: candidateSlots.length,
                skippedDates,
            }
        });

        revalidatePath("/bookings");
        revalidatePath("/newbookings");
        revalidatePath("/dashboard/newbookings");

        return {
            success: true,
            recurringGroupId,
            createdCount: validSlots.length,
            totalRequested: candidateSlots.length,
            skippedDates,
            bookings: (inserted || []).map(b => ({
                id: b.id,
                courtId: payload.courtId,
                title: baseTitle,
                customerName: finalCustomerName,
                phone: payload.phone || undefined,
                start: b.start_at,
                end: b.end_at,
                status: b.status,
                source: (effectiveSource === "admin" ? "admin" : "web") as Booking["source"],
                user_id: session.userId,
                recurringGroupId,
                clientPlayerName: payload.clientPlayerName || undefined,
                adminBlockType: effectiveBlockType,
            }))
        };
    } catch (error: any) {
        console.error("createRecurringBookingAction failed:", error);
        return { success: false, error: error.message || "Nepodarilo sa vytvoriť opakovanú rezerváciu." };
    }
}

export async function fetchSeriesBookingsAction(recurringGroupId: string): Promise<SeriesBookingsResult> {
    try {
        if (!isValidRecurringGroupId(recurringGroupId)) {
            return {
                success: false,
                code: "INVALID_INPUT",
                error: "Neplatný identifikátor opakovanej série.",
            };
        }

        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok) {
            return {
                success: false,
                code: authResult.code,
                error: authResult.error,
            };
        }

        const { caller } = authResult;
        const db = getCoreServiceDb();

        if (caller.accessMode === "restricted") {
            const { data, error } = await db
                .from("bookings")
                .select("id, court_id, start_at, end_at, status, customer_name, customer_phone, price_eur, notes")
                .eq("tenant_id", TENANT_ID)
                .eq("user_id", caller.userId)
                .ilike("notes", `%${recurringGroupId}%`)
                .order("start_at", { ascending: true });

            if (error) throw error;

            const ownItems: Array<OwnBookingCalendarItem | StaffBookingCalendarItem> = [];
            for (const row of data || []) {
                const rowGroupId = extractValidRecurringGroupIdFromNotes(row.notes);
                if (rowGroupId !== recurringGroupId) continue;
                const mapped = mapOwnBookingRowToCalendarItem(row, caller.name, true);
                if (mapped) {
                    ownItems.push(mapped);
                }
            }

            // Ak ide o člena NTC tímu a séria nepatrí priamo jemu, overíme, či nejde o sériu typu "Rezervácia Admin"
            if (ownItems.length === 0 && caller.role === "ntc_team") {
                const { data: adminBlockRows, error: adminBlockErr } = await db
                    .from("bookings")
                    .select("id, court_id, start_at, end_at, status, customer_name, notes")
                    .eq("tenant_id", TENANT_ID)
                    .eq("status", "blocked")
                    .ilike("notes", `%${recurringGroupId}%`)
                    .order("start_at", { ascending: true });

                if (adminBlockErr) throw adminBlockErr;

                for (const row of adminBlockRows || []) {
                    const rowGroupId = extractValidRecurringGroupIdFromNotes(row.notes);
                    if (rowGroupId !== recurringGroupId) continue;
                    const mappedAdmin = mapNtcTeamEditableAdminRowToCalendarItem(row, true);
                    if (mappedAdmin) {
                        ownItems.push(mappedAdmin);
                    }
                }
            }

            return {
                success: true,
                accessMode: "restricted",
                items: ownItems,
            };
        }

        // Privileged read vetva (výhradne `admin`):
        const { data, error } = await db
            .from("bookings")
            .select("id, court_id, start_at, end_at, status, customer_name, customer_phone, user_id, price_eur, notes")
            .eq("tenant_id", TENANT_ID)
            .ilike("notes", `%${recurringGroupId}%`)
            .order("start_at", { ascending: true });

        if (error) throw error;

        const matchingRows = (data || []).filter((row) => {
            const rowGroupId = extractValidRecurringGroupIdFromNotes(row.notes);
            return rowGroupId === recurringGroupId;
        });

        const userIds = Array.from(new Set(matchingRows.map((r) => r.user_id).filter(Boolean))) as string[];
        const userMap = new Map<string, StaffUserMeta>();
        if (userIds.length > 0) {
            const { data: usersData } = await db
                .from("booking_users")
                .select("id, role, card_number, name")
                .in("id", userIds);
            if (usersData) {
                for (const u of usersData) {
                    userMap.set(u.id, {
                        role: u.role,
                        cardNumber: u.card_number || undefined,
                        name: u.name,
                    });
                }
            }
        }

        const staffItems: StaffBookingCalendarItem[] = [];
        for (const row of matchingRows) {
            const mapped = mapStaffBookingRowToCalendarItem(row, userMap, true);
            if (mapped) {
                staffItems.push(mapped);
            }
        }

        return {
            success: true,
            accessMode: "staff",
            items: staffItems,
        };
    } catch (error: any) {
        console.error("fetchSeriesBookingsAction failed:", error);
        return {
            success: false,
            code: "DB_ERROR",
            error: error.message || "Nepodarilo sa načítať termíny série.",
        };
    }
}

export async function deleteBookingAction(id: string, deleteEntireSeries = false) {
    try {
        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok) {
            return { success: false, error: "Nedostatočné oprávnenia." };
        }

        const { caller } = authResult;
        const isCallerAdmin = caller.role === "admin";

        const db = getCoreServiceDb();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let query = db
            .from("bookings")
            .select("id, user_id, start_at, end_at, tenant_id, notes, customer_name, court_id, price_eur, status")
            .eq("tenant_id", TENANT_ID);
        query = isUuid ? query.eq("id", id) : query.eq("calendar_event_id", id);
        const { data: booking, error: selectError } = await query.maybeSingle();

        if (selectError) throw new Error(`Database lookup error: ${selectError.message}`);
        if (!booking || booking.tenant_id !== TENANT_ID) {
            return { success: false, error: "Rezervácia sa nenašla." };
        }

        // Vlastníctvo určuje výhradne `booking.user_id === caller.userId`; cudziu rezerváciu smie zrušiť iba čerstvo overený admin.
        // Rola `ntc_team` týmto nezískava právo rušiť cudzie rezervácie ani cudzie série.
        const isOwner = booking.user_id === caller.userId;
        if (!isCallerAdmin && !isOwner) {
            return { success: false, error: "Nemáte oprávnenie zrušiť túto rezerváciu." };
        }

        let notesObj: Record<string, unknown> = {};
        try {
            const parsed = typeof booking.notes === "string" ? JSON.parse(booking.notes) : (booking.notes || {});
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                notesObj = parsed as Record<string, unknown>;
            }
        } catch {
            notesObj = {};
        }

        let deadlineHours = 24;
        if (!isCallerAdmin) {
            if (caller.role === "ntc_team") {
                deadlineHours = 0;
            } else {
                const policyDb = getCoreServiceDb();
                const { data: userPolicy, error: policyError } = await policyDb
                    .from("booking_users")
                    .select("role, role_booking_policies(cancellation_deadline_hours)")
                    .eq("id", caller.userId)
                    .maybeSingle();
                if (policyError || !userPolicy) {
                    return { success: false, error: "Storno pravidlá sa nepodarilo overiť." };
                }
                const joinedPolicy = Array.isArray(userPolicy.role_booking_policies)
                    ? userPolicy.role_booking_policies[0]
                    : userPolicy.role_booking_policies;
                deadlineHours = Number(joinedPolicy?.cancellation_deadline_hours ?? 24);
            }
        }

        const checkNonAdminCancellationAllowed = (targetStartAt: string, targetNotesObj: Record<string, unknown>): string | null => {
            if (Boolean(targetNotesObj.rescheduled) || Boolean(targetNotesObj.isRescheduled)) {
                return "Presunutú rezerváciu už nie je možné zrušiť. Máte však možnosť ju opätovne presunúť na iný termín.";
            }
            const startMs = Date.parse(targetStartAt);
            if (!Number.isFinite(startMs)) {
                return "Neplatný termín rezervácie.";
            }
            const cancellationDeadline = startMs - deadlineHours * 60 * 60 * 1000;
            if (Date.now() >= cancellationDeadline) {
                return `Rezerváciu je možné zrušiť iba viac ako ${deadlineHours} hodín pred jej začiatkom.`;
            }
            return null;
        };

        if (deleteEntireSeries) {
            const targetRecurringGroupId = extractValidRecurringGroupIdFromNotes(booking.notes);
            if (!targetRecurringGroupId) {
                return { success: false, error: "Rezervácia nie je súčasťou platnej opakovanej série." };
            }

            const nowIso = new Date().toISOString();
            const isFullDayEventGroup = isCallerAdmin && Boolean(notesObj.isFullDayEventBlock);

            let seriesQuery = db
                .from("bookings")
                .select("id, user_id, notes, start_at, status")
                .eq("tenant_id", TENANT_ID)
                .neq("status", "cancelled")
                .ilike("notes", `%${targetRecurringGroupId}%`)
                .limit(2000);

            if (isCallerAdmin) {
                // Aj pri adminovi rušíme výhradne termíny, ktoré ešte nenastali (odohrané minulé termíny musia zostať v DB a histórii/logoch).
                // Pri celodennej blokácii akcie umožníme odblokovať aj prebiehajúci dnešný deň (end_at > nowIso).
                seriesQuery = isFullDayEventGroup
                    ? seriesQuery.gt("end_at", nowIso)
                    : seriesQuery.gt("start_at", nowIso);
            } else {
                const cancellationCutoffIso = new Date(Date.now() + deadlineHours * 60 * 60 * 1000).toISOString();
                seriesQuery = seriesQuery.gt("start_at", cancellationCutoffIso);
                seriesQuery = seriesQuery.eq("user_id", caller.userId);
            }

            const { data: seriesRows, error: seriesError } = await seriesQuery;
            if (seriesError) throw new Error(`Chyba pri hľadaní série: ${seriesError.message}`);

            const matchingRows: Array<{ id: string; user_id: string | null; start_at: string; parsedNotes: Record<string, unknown> }> = [];
            for (const row of seriesRows || []) {
                const rowGroupId = extractValidRecurringGroupIdFromNotes(row.notes);
                if (rowGroupId !== targetRecurringGroupId) continue;

                let rowNotesObj: Record<string, unknown> = {};
                try {
                    const parsed = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {});
                    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                        rowNotesObj = parsed as Record<string, unknown>;
                    }
                } catch {
                    continue;
                }

                matchingRows.push({
                    id: row.id,
                    user_id: row.user_id,
                    start_at: row.start_at,
                    parsedNotes: rowNotesObj,
                });
            }

            if (matchingRows.length === 0) {
                return { success: false, error: "V tejto sérii sa nenašli žiadne budúce termíny, ktoré by ešte nenastali." };
            }

            // Pre ne-admina overíme vlastníctvo, deadline a rescheduled pravidlo na VŠETKÝCH položkách, ktoré sa majú zrušiť.
            // Ak ktorákoľvek položka neprejde, nevykoná sa žiadna čiastočná DB modifikácia.
            if (!isCallerAdmin) {
                for (const item of matchingRows) {
                    if (item.user_id !== caller.userId) {
                        return { success: false, error: "Nemáte oprávnenie zrušiť cudziu sériu." };
                    }
                    const ruleErr = checkNonAdminCancellationAllowed(item.start_at, item.parsedNotes);
                    if (ruleErr) {
                        return { success: false, error: ruleErr };
                    }
                }
            }

            const matchingIds = matchingRows.map((row) => row.id);
            let updateSeriesQuery = db
                .from("bookings")
                .update({ status: "cancelled" })
                .eq("tenant_id", TENANT_ID)
                .in("id", matchingIds);

            if (!isCallerAdmin) {
                updateSeriesQuery = updateSeriesQuery.eq("user_id", caller.userId);
            }

            const { error: cancelSeriesError } = await updateSeriesQuery;
            if (cancelSeriesError) throw new Error(`Chyba pri rušení série: ${cancelSeriesError.message}`);

            await logActivity({
                action: "booking.delete_series",
                category: "bookings",
                entityType: "booking_series",
                entityId: targetRecurringGroupId,
                entityName: `Séria (${matchingIds.length} budúcich termínov)`,
                description: `Zrušené budúce termíny série (${matchingIds.length} rezervácií; už odohrané minulé termíny zostali zachované)`,
                changes: {
                    before: { activeFutureCount: matchingIds.length, status: "confirmed" },
                    after: { status: "cancelled", pastBookingsPreserved: true }
                },
                metadata: {
                    recurringGroupId: targetRecurringGroupId,
                    deletedCount: matchingIds.length,
                    pastBookingsPreserved: true,
                },
                level: "warning",
            });

            revalidatePath("/bookings");
            revalidatePath("/newbookings");
            revalidatePath("/dashboard/newbookings");
            return {
                success: true,
                deletedCount: matchingIds.length,
                cancelledSeries: true,
                cancelledIds: matchingIds,
            };
        }

        if (!isCallerAdmin) {
            const singleRuleError = checkNonAdminCancellationAllowed(booking.start_at, notesObj);
            if (singleRuleError) {
                return { success: false, error: singleRuleError };
            }
        }

        let wallet: { refundedEur: number; balanceEur: number; refunded: boolean; refundedUserId?: string } | undefined;
        const walletDb = getCoreServiceDb();

        const { data: refundData, error: refundError } = await walletDb.rpc("wallet_refund_ntc_booking", {
            p_booking_id: booking.id,
        });

        if (refundError) {
            console.error("wallet_refund_ntc_booking failed:", refundError);
        }

        if (!refundError && refundData?.[0] && refundData[0].refunded) {
            wallet = {
                refundedEur: Number(refundData[0].refunded_eur),
                balanceEur: Number(refundData[0].balance_eur),
                refunded: Boolean(refundData[0].refunded),
                refundedUserId: booking.user_id,
            };
        } else {
            const { error: cancelError } = await db
                .from("bookings")
                .update({ status: "cancelled" })
                .eq("id", booking.id);
            if (cancelError) throw new Error(`Database update error: ${cancelError.message}`);
        }

        const cancelStartLocal = booking.start_at ? formatBratislavaDateTime(booking.start_at) : "";
        await logActivity({
            action: "booking.delete",
            category: "bookings",
            entityType: "booking",
            entityId: booking.id,
            entityName: `${booking.court_id || "kurt"} (${cancelStartLocal || booking.start_at?.slice(0, 16).replace("T", " ")}) - ${booking.customer_name || "Zákazník"}`,
            description: `Zrušená rezervácia pre ${booking.customer_name || "zákazníka"}${wallet?.refunded ? ` (vrátených ${wallet.refundedEur.toFixed(2)} € do peňaženky)` : ""}`,
            changes: {
                before: {
                    status: "confirmed",
                    startTime: cancelStartLocal || booking.start_at,
                    endTime: booking.end_at ? formatBratislavaDateTime(booking.end_at) : booking.end_at,
                    court_id: booking.court_id
                },
                after: { status: "cancelled" }
            },
            metadata: {
                courtId: booking.court_id,
                refunded: wallet?.refunded ?? false,
                refundedEur: wallet?.refundedEur ?? 0,
            },
            level: "warning",
        });

        revalidatePath("/bookings");
        revalidatePath("/newbookings");
        revalidatePath("/dashboard/newbookings");
        return { success: true, wallet };
    } catch (error: any) {
        console.error("deleteBookingAction failed:", error);
        return { success: false, error: error.message || "Failed to delete booking" };
    }
}

export async function rescheduleBookingAction(payload: {
    bookingId: string;
    newCourtId: string;
    newStart: string;
    newEnd: string;
}) {
    try {
        const session = await getSession();
        if (!session) return { success: false, error: "Nedostatočné oprávnenia. Prihláste sa prosím." };

        const db = getCoreDb();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.bookingId);
        let query = db.from("bookings").select("*");
        query = isUuid ? query.eq("id", payload.bookingId) : query.eq("calendar_event_id", payload.bookingId);
        const { data: booking, error: selectError } = await query.maybeSingle();

        if (selectError) throw new Error(`Database lookup error: ${selectError.message}`);
        if (!booking || booking.tenant_id !== TENANT_ID) {
            return { success: false, error: "Rezervácia sa nenašla." };
        }

        const isAdmin = session.role === "admin";
        if (!isAdmin && booking.user_id !== session.userId) {
            return { success: false, error: "Nemáte oprávnenie presunúť túto rezerváciu." };
        }

        const now = new Date();
        const newStartMs = new Date(payload.newStart).getTime();
        const newEndMs = new Date(payload.newEnd).getTime();

        if (newStartMs <= now.getTime()) {
            return { success: false, error: "Rezerváciu nie je možné presunúť do minulosti." };
        }

        const oldStartMs = new Date(booking.start_at).getTime();
        const oldEndMs = new Date(booking.end_at).getTime();
        const oldDurationMin = Math.round((oldEndMs - oldStartMs) / 60000);
        const newDurationMin = Math.round((newEndMs - newStartMs) / 60000);

        if (newDurationMin !== oldDurationMin) {
            return { success: false, error: `Dĺžka nového termínu (${newDurationMin} min.) sa musí zhodovať s pôvodnou dĺžkou (${oldDurationMin} min.).` };
        }

        let notesObj: any = {};
        try {
            notesObj = typeof booking.notes === "string" ? JSON.parse(booking.notes) : (booking.notes || {});
        } catch (e) {
            notesObj = {};
        }

        if (extractValidRecurringGroupIdFromNotes(booking.notes)) {
            return {
                success: false,
                error: "Termín z opakovanej série nie je možné presúvať. Zrušte konkrétny termín a vytvorte nový.",
            };
        }

        const oldCourtId = booking.court_id || notesObj.courtId || "";
        const oldSport = oldCourtId.replace(/-\d+$/, "");
        const newSport = payload.newCourtId.replace(/-\d+$/, "");

        if (!isAdmin && oldSport && newSport && oldSport !== newSport) {
            return { success: false, error: "Rezerváciu je možné presunúť iba na rovnaký šport." };
        }

        if (!isAdmin) {
            const policyDb = getCoreServiceDb();
            let { data: policyData, error: policyDataError } = await policyDb
                .from("booking_users")
                .select("role, card_number, discount_tier_id, role_booking_policies(booking_horizon_days, discount_eur_per_hour)")
                .eq("id", session.userId)
                .maybeSingle();

            if (policyDataError && (policyDataError.message?.includes("discount_tier_id") || (policyDataError as any).code === "PGRST204")) {
                const fallback = await policyDb
                    .from("booking_users")
                    .select("role, card_number, role_booking_policies(booking_horizon_days, discount_eur_per_hour)")
                    .eq("id", session.userId)
                    .maybeSingle();
                policyData = fallback.data ? { ...fallback.data, discount_tier_id: "tier-base" } as any : null;
            }

            const joinedPolicy = Array.isArray(policyData?.role_booking_policies)
                ? policyData.role_booking_policies[0]
                : policyData?.role_booking_policies;
            const horizonDays = Number(joinedPolicy?.booking_horizon_days ?? 14);

            const todayKey = getBratislavaDateKey(now);
            const maxDate = new Date(`${todayKey}T12:00:00`);
            maxDate.setDate(maxDate.getDate() + horizonDays);

            if (getBratislavaDateKey(new Date(newStartMs)) > getBratislavaDateKey(maxDate)) {
                return { success: false, error: `Rezerváciu je možné presunúť maximálne ${horizonDays} dní vopred.` };
            }

            const isRegistered = Boolean(policyData);
            const roleDiscount = Number(joinedPolicy?.discount_eur_per_hour ?? 0);
            const multisportCount = Number(notesObj.multisportCardsCount || 0);
            const userDiscountTierId = (policyData as any)?.discount_tier_id;

            const originalPricelist = await getActivePricelist(booking.start_at);

            const originalPrice = booking.price_eur != null
                ? Number(booking.price_eur)
                : calculateNtcBookingPrice(
                    booking.court_id || notesObj.courtId,
                    booking.start_at,
                    oldDurationMin,
                    isRegistered,
                    roleDiscount,
                    multisportCount,
                    originalPricelist,
                    userDiscountTierId
                ).totalPriceEur;

            const newPricelist = await getActivePricelist(payload.newStart);
            const newPriceResult = calculateNtcBookingPrice(
                payload.newCourtId,
                payload.newStart,
                newDurationMin,
                isRegistered,
                roleDiscount,
                multisportCount,
                newPricelist,
                userDiscountTierId
            );

            const isNtcTeamUser = policyData?.role === "ntc_team";
            if (!isNtcTeamUser && Math.abs(newPriceResult.totalPriceEur - originalPrice) > 0.05) {
                return {
                    success: false,
                    error: `Termín je možné presunúť iba na čas s rovnakou cenou (${originalPrice.toFixed(2)} €). Nový termín má cenu ${newPriceResult.totalPriceEur.toFixed(2)} €.`
                };
            }
        }

        // Conflict checking on target court
        const searchRangeStart = new Date(newStartMs - 24 * 60 * 60 * 1000).toISOString();
        const searchRangeEnd = new Date(newEndMs + 24 * 60 * 60 * 1000).toISOString();

        const { data: existingBookings, error: checkError } = await db
            .from("bookings")
            .select("id, notes, start_at, end_at, status")
            .eq("tenant_id", TENANT_ID)
            .neq("id", booking.id)
            .neq("status", "cancelled")
            .gte("end_at", searchRangeStart)
            .lte("start_at", searchRangeEnd);

        if (checkError) {
            throw new Error(`Database check error: ${checkError.message}`);
        }

        const hasConflict = (existingBookings || []).some(row => {
            let rowCourtId = "";
            try {
                const parsed = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {});
                rowCourtId = parsed.courtId || "";
            } catch (e) { }
            if (rowCourtId !== payload.newCourtId) return false;

            const exStartMs = new Date(row.start_at).getTime();
            const exEndMs = new Date(row.end_at).getTime();
            return (exStartMs < newEndMs && exEndMs > newStartMs);
        });

        if (hasConflict) {
            return { success: false, error: "Vybraný kurt je v tomto novom termíne už obsadený." };
        }

        const updatedNotes = {
            ...notesObj,
            courtId: payload.newCourtId,
            rescheduled: true,
            rescheduledAt: now.toISOString(),
            rescheduledBy: isAdmin ? "admin" : "user",
            originalStartAt: notesObj.originalStartAt || booking.start_at,
            originalEndAt: notesObj.originalEndAt || booking.end_at,
            originalCourtId: notesObj.originalCourtId || booking.court_id,
        };

        const targetSport = payload.newCourtId.replace(/-\d+$/, "");

        const { data: updatedBooking, error: updateError } = await db
            .from("bookings")
            .update({
                court_id: payload.newCourtId,
                sport: targetSport,
                start_at: payload.newStart,
                end_at: payload.newEnd,
                notes: JSON.stringify(updatedNotes),
            })
            .eq("id", booking.id)
            .select()
            .single();

        if (updateError) {
            throw new Error(`Database update error: ${updateError.message}`);
        }

        const oldStartLocal = booking.start_at ? formatBratislavaDateTime(booking.start_at) : "";
        const newStartLocal = formatBratislavaDateTime(payload.newStart);
        const newEndLocal = formatBratislavaDateTime(payload.newEnd);

        await logActivity({
            action: "booking.reschedule",
            category: "bookings",
            entityType: "booking",
            entityId: booking.id,
            entityName: `${payload.newCourtId} (${newStartLocal || payload.newStart.slice(0, 16).replace("T", " ")}) - ${updatedBooking.customer_name}`,
            description: `Presunutá rezervácia z ${booking.court_id} (${oldStartLocal || booking.start_at?.slice(0, 16).replace("T", " ")}) na ${payload.newCourtId} (${newStartLocal || payload.newStart.slice(0, 16).replace("T", " ")})`,
            changes: {
                before: {
                    courtId: booking.court_id,
                    startTime: oldStartLocal || booking.start_at,
                    endTime: booking.end_at ? formatBratislavaDateTime(booking.end_at) : booking.end_at
                },
                after: {
                    courtId: payload.newCourtId,
                    startTime: newStartLocal || payload.newStart,
                    endTime: newEndLocal || payload.newEnd
                }
            },
            metadata: {
                previousCourtId: booking.court_id,
                newCourtId: payload.newCourtId,
            }
        });

        revalidatePath("/bookings");
        revalidatePath("/newbookings");
        revalidatePath("/dashboard/newbookings");

        return {
            success: true,
            booking: {
                id: updatedBooking.id,
                courtId: payload.newCourtId,
                title: updatedNotes.notes || updatedBooking.customer_name || "Rezervácia",
                customerName: updatedBooking.customer_name,
                phone: updatedBooking.customer_phone || undefined,
                start: updatedBooking.start_at,
                end: updatedBooking.end_at,
                status: updatedBooking.status,
                source: updatedNotes.source || "web",
                user_id: updatedBooking.user_id,
                priceEur: updatedBooking.price_eur != null ? Number(updatedBooking.price_eur) : undefined,
                multisportCardsCount: updatedNotes.multisportCardsCount || 0,
                isRescheduled: true,
            }
        };
    } catch (error: any) {
        console.error("rescheduleBookingAction failed:", error);
        return { success: false, error: error.message || "Nepodarilo sa presunúť rezerváciu." };
    }
}



export async function fetchUserDashboardDataAction() {
    try {
        const session = await getSession();
        if (!session) return { success: false, error: "Not logged in" };

        const db = getCoreDb();
        const { data: dbBookings, error } = await db
            .from("bookings")
            .select("*")
            .eq("tenant_id", TENANT_ID)
            .eq("user_id", session.userId)
            .order("start_at", { ascending: false });

        if (error) throw new Error(error.message);

        const bookings = (dbBookings || []).map(row => {
            let notesObj: any = {};
            try { notesObj = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {}); } catch (e) { }
            return {
                id: row.id,
                courtId: row.court_id || notesObj.courtId || "unknown",
                title: notesObj.notes || (row.status === "blocked" ? "Údržba" : "Rezervácia"),
                customerName: row.customer_name || "Neznámy zákazník",
                phone: row.customer_phone || undefined,
                start: row.start_at,
                end: row.end_at,
                status: row.status as "confirmed" | "blocked" | "cancelled",
                source: (notesObj.source || "web") as any,
                user_id: row.user_id,
                isRescheduled: Boolean(notesObj.rescheduled),
                priceEur: row.price_eur != null ? Number(row.price_eur) : (typeof notesObj.priceEur === "number" ? notesObj.priceEur : undefined),
                multisportCardsCount: typeof notesObj.multisportCardsCount === "number" ? notesObj.multisportCardsCount : undefined,
                recurringGroupId: typeof notesObj.recurringGroupId === "string" ? notesObj.recurringGroupId : undefined,
                clientPlayerName: typeof notesObj.clientPlayerName === "string" ? notesObj.clientPlayerName : undefined,
            };
        });

        const now = new Date();
        const nowIso = now.toISOString();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const currentMonthBookings = bookings.filter(b => b.start >= firstDayOfMonth && b.status !== "cancelled");

        let pastHoursThisMonth = 0;
        let futureHoursThisMonth = 0;

        currentMonthBookings.forEach(b => {
            const start = new Date(b.start).getTime();
            const end = new Date(b.end).getTime();
            const duration = (end - start) / (1000 * 60 * 60);

            if (b.start < nowIso) {
                pastHoursThisMonth += duration;
            } else {
                futureHoursThisMonth += duration;
            }
        });

        let cancellationDeadlineHours = session.role === "admin" || session.role === "ntc_team" ? 0 : 24;
        const serviceDb = getCoreServiceDb();
        const { data: userRow } = await serviceDb
            .from("booking_users")
            .select("role")
            .eq("id", session.userId)
            .maybeSingle();
        const activeRole = userRow?.role || session.role;
        const { data: policyRow } = await serviceDb
            .from("role_booking_policies")
            .select("cancellation_deadline_hours")
            .eq("role", activeRole)
            .maybeSingle();
        if (policyRow && policyRow.cancellation_deadline_hours != null) {
            cancellationDeadlineHours = Number(policyRow.cancellation_deadline_hours);
        } else if (activeRole === "admin" || activeRole === "ntc_team") {
            cancellationDeadlineHours = 0;
        }

        return {
            success: true,
            bookings,
            cancellationDeadlineHours,
            stats: {
                pastHoursThisMonth,
                futureHoursThisMonth,
                totalBookings: currentMonthBookings.length
            }
        };
    } catch (e: any) {
        console.error("fetchUserDashboardDataAction failed:", e);
        return { success: false, error: e.message };
    }
}

function calculateBookingPrice(courtId: string, startIso: string, endIso: string, hasCard: boolean): number {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const durationHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
    if (durationHours <= 0) return 0;

    const day = start.getDay(); // 0 = Sun, 6 = Sat
    const hour = start.getHours();
    const isWeekend = day === 0 || day === 6;

    let hourlyRate = 0;
    const court = courtId.toLowerCase();

    if (court.includes("badminton") || court.includes("bedminton")) {
        if (isWeekend) hourlyRate = 14;
        else hourlyRate = (hour >= 16 && hour < 22) ? 19 : 13;
    } else if (court.includes("tennis") || court.includes("tenis")) {
        if (isWeekend) hourlyRate = 28;
        else hourlyRate = (hour >= 16 && hour < 22) ? 39 : 29;
    } else if (court.includes("squash")) {
        if (isWeekend) hourlyRate = 11;
        else hourlyRate = (hour >= 16 && hour < 21) ? 15 : 11;
    }

    if (hourlyRate === 0) return 0; // Unknown or blocked

    if (!hasCard) hourlyRate += 2;

    return hourlyRate * durationHours;
}

export async function fetchAdminDashboardDataAction() {
    try {
        const session = await getSession();
        if (!session || session.role !== "admin") return { success: false, error: "Not authorized" };

        const db = getCoreDb();
        const { data: dbBookings, error } = await db
            .from("bookings")
            .select("*, booking_users(card_number)")
            .eq("tenant_id", TENANT_ID)
            .order("start_at", { ascending: false });

        if (error) throw new Error(error.message);

        const bookings = (dbBookings || []).map(row => {
            let notesObj: any = {};
            try { notesObj = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {}); } catch (e) { }

            let hasCard = false;
            if (row.booking_users?.card_number) {
                hasCard = true;
            } else {
                const notesStr = (typeof row.notes === "string" ? row.notes : JSON.stringify(row.notes || {})).toLowerCase();
                if (notesStr.includes("clenska karta") || notesStr.includes("membership card") || notesStr.includes("členská karta")) {
                    hasCard = true;
                }
            }

            const storedPrice = row.price_eur === null || row.price_eur === undefined ? null : Number(row.price_eur);
            const price = storedPrice !== null && Number.isFinite(storedPrice)
                ? storedPrice
                : calculateBookingPrice(notesObj.courtId || "unknown", row.start_at, row.end_at, hasCard);
            return {
                id: row.id,
                courtId: notesObj.courtId || "unknown",
                title: notesObj.notes || (row.status === "blocked" ? "Údržba" : "Rezervácia"),
                customerName: row.customer_name || "Neznámy zákazník",
                phone: row.customer_phone || undefined,
                start: row.start_at,
                end: row.end_at,
                status: row.status as "confirmed" | "blocked" | "cancelled",
                source: (notesObj.source || "web") as any,
                user_id: row.user_id,
                price,
                hasCard
            };
        });

        const now = new Date();
        const nowIso = now.toISOString();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const currentMonthBookings = bookings.filter(b => b.start >= firstDayOfMonth && b.status === "confirmed");

        let pastHoursThisMonth = 0;
        let futureHoursThisMonth = 0;
        let pastRevenueThisMonth = 0;
        let futureRevenueThisMonth = 0;
        const customerHours: Record<string, { name: string, hours: number, count: number, revenue: number }> = {};
        const heatmap = Array(7).fill(0).map(() => Array(24).fill(0));

        currentMonthBookings.forEach(b => {
            // Hours calculation
            const start = new Date(b.start).getTime();
            const end = new Date(b.end).getTime();
            const duration = (end - start) / (1000 * 60 * 60);

            if (b.start < nowIso) {
                pastHoursThisMonth += duration;
                pastRevenueThisMonth += b.price;
            } else {
                futureHoursThisMonth += duration;
                futureRevenueThisMonth += b.price;
            }

            // Customer grouping
            const rawName = b.customerName || "Neznámy zákazník";
            const key = rawName.trim().toLowerCase();
            if (!customerHours[key]) {
                customerHours[key] = { name: rawName.trim(), hours: 0, count: 0, revenue: 0 };
            }
            customerHours[key].hours += duration;
            customerHours[key].count += 1;
            customerHours[key].revenue += b.price;

            // Heatmap calculation (0 = Mon, 6 = Sun)
            const date = new Date(b.start);
            let day = date.getDay() - 1;
            if (day === -1) day = 6;
            const hour = date.getHours();
            heatmap[day][hour] += 1;
        });

        const topCustomers = Object.values(customerHours)
            .sort((a, b) => b.revenue - a.revenue)
            .slice(0, 5);

        const activeCustomers = Object.keys(customerHours).length;

        return {
            success: true,
            bookings,
            stats: {
                pastHoursThisMonth,
                futureHoursThisMonth,
                pastRevenueThisMonth,
                futureRevenueThisMonth,
                totalBookings: currentMonthBookings.length,
                activeCustomers,
                topCustomers,
                heatmap
            }
        };
    } catch (e: any) {
        console.error("fetchAdminDashboardDataAction failed:", e);
        return { success: false, error: e.message };
    }
}

export async function restoreBookingAction(id: string) {
    try {
        const session = await getSession();
        if (!session) {
            return { success: false, error: "Nedostatočné oprávnenia." };
        }

        const db = getCoreDb();

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

        let query = db.from("bookings").select("id, user_id, tenant_id, start_at, end_at, status");
        if (isUuid) {
            query = query.eq("id", id);
        } else {
            query = query.eq("calendar_event_id", id);
        }

        const { data: dbBooking, error: selectErr } = await query.maybeSingle();

        if (!dbBooking) {
            return { success: false, error: "Rezervácia sa nenašla." };
        }

        if (session.role !== 'admin' && dbBooking.user_id !== session.userId) {
            return { success: false, error: "Nemáte oprávnenie obnoviť túto rezerváciu." };
        }

        // We need the courtId from notes
        let courtId = "badminton-1";
        try {
            // Need to fetch notes to get courtId since it's JSON encoded in notes
            const { data: noteData } = await db.from("bookings").select("notes").eq("id", dbBooking.id).single();
            if (noteData?.notes) {
                const parsed = JSON.parse(noteData.notes);
                if (parsed.courtId) courtId = parsed.courtId;
            }
        } catch (e) { }

        // Check if the slot is still available. Since court_id is in notes, we can't do a simple SQL overlap query on court_id for JSON natively without complex queries in this simple setup. 
        // Wait, the easiest way is to fetchBookingsAction for that day and use checkConflict logic locally.
        const startDay = new Date(dbBooking.start_at);
        startDay.setHours(0, 0, 0, 0);
        const endDay = new Date(startDay);
        endDay.setDate(endDay.getDate() + 1);

        const { data: dayBookings } = await db
            .from("bookings")
            .select("id, start_at, end_at, status, notes")
            .eq("tenant_id", dbBooking.tenant_id)
            .neq("id", dbBooking.id)
            .neq("status", "cancelled")
            .gte("end_at", startDay.toISOString())
            .lte("start_at", endDay.toISOString());

        if (dayBookings) {
            const targetStart = new Date(dbBooking.start_at).getTime();
            const targetEnd = new Date(dbBooking.end_at).getTime();

            for (const b of dayBookings) {
                let bCourt = "badminton-1";
                try {
                    const parsed = JSON.parse(b.notes || "{}");
                    if (parsed.courtId) bCourt = parsed.courtId;
                } catch (e) { }

                if (bCourt === courtId) {
                    const bStart = new Date(b.start_at).getTime();
                    const bEnd = new Date(b.end_at).getTime();
                    if (targetStart < bEnd && targetEnd > bStart) {
                        return { success: false, error: "Tento termín už medzičasom niekto obsadil." };
                    }
                }
            }
        }

        const targetDbId = dbBooking.id;

        const walletDb = getCoreServiceDb();
        const { data: refund, error: refundLookupError } = await walletDb
            .from("wallet_transactions")
            .select("id")
            .eq("booking_id", targetDbId)
            .eq("type", "refund")
            .maybeSingle();
        if (refundLookupError) {
            throw new Error(`Wallet lookup error: ${refundLookupError.message}`);
        }
        if (refund) {
            return {
                success: false,
                error: "Refundovanú rezerváciu nie je možné obnoviť. Vytvorte si novú rezerváciu.",
            };
        }

        const { error: updateErr } = await db
            .from("bookings")
            .update({ status: "confirmed" })
            .eq("id", targetDbId);

        if (updateErr) {
            throw new Error(`Database update error: ${updateErr.message}`);
        }

        await logActivity({
            action: "booking.restore",
            category: "bookings",
            entityType: "booking",
            entityId: targetDbId,
            entityName: `${courtId} (${dbBooking.start_at?.slice(0, 16).replace("T", " ")})`,
            description: `Obnovená zrušená rezervácia na ${courtId} (${dbBooking.start_at?.slice(0, 16).replace("T", " ")})`,
            changes: {
                before: { status: "cancelled" },
                after: { status: "confirmed" }
            },
            metadata: {
                courtId,
            }
        });

        revalidatePath("/bookings");
        return { success: true };
    } catch (error: any) {
        console.error("restoreBookingAction failed:", error);
        return { success: false, error: error.message || "Failed to restore booking" };
    }
}

export type CourtHeatmapParams = {
    sport?: "all" | SportType;
    period?: "this_week" | "last_week" | "this_month" | "last_month";
    courtId?: string;
};

export type HeatmapCell = {
    dayIndex: number; // 0 = Pondelok, 6 = Nedeľa
    dayName: string;  // "Po", "Ut", "St", "Št", "Pi", "So", "Ne"
    hour: number;     // 7 .. 22
    occupiedCount: number; // Priemer alebo počet obsadených kurtov
    occupiedSlots: number; // Skutočný súčet obsadení v danú hodinu cez všetky týždne
    occurrences: number;   // Koľko krát sa daný deň vyskytuje v období (1x pre týždeň, 4-5x pre mesiac)
    totalCourts: number;   // Celková kapacita kurtov
    percentage: number;    // 0 .. 100 %
    isSingleCourt: boolean;// Či ide o filter 1 konkrétneho kurtu
};

export type CourtStatSummary = {
    courtId: string;
    courtName: string;
    sport: SportType;
    surface: string;
    occupiedHours: number;
    totalPossibleHours: number;
    utilizationPercent: number;
    bookingsCount: number;
};

function getBratislavaUtcDate(year: number, month: number, day: number, hour: number, minute = 0, second = 0, millisecond = 0): Date {
    const candidate = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millisecond));
    const parts = getBratislavaDateParts(candidate);
    let diff = (parts.hour - candidate.getUTCHours() + 24) % 24;
    if (diff > 12) diff -= 24;
    return new Date(Date.UTC(year, month - 1, day, hour - diff, minute, second, millisecond));
}

function resolveCourtId(row: any): string {
    let fromNotes = "";
    try {
        const obj = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {});
        fromNotes = obj.courtId || obj.court_id || "";
    } catch { }
    return fromNotes || row.court_id || row.courtId || "badminton-1";
}

export async function fetchCourtHeatmapAction(params?: CourtHeatmapParams) {
    try {
        const session = await getSession();
        if (!session || session.role !== "admin") {
            return { success: false, error: "Prístup zamietnutý. Iba administrátor môže zobraziť štatistiky." };
        }

        const now = new Date();
        const nowParts = getBratislavaDateParts(now);
        const period = params?.period || "this_week";

        // Vypočítame presný zoznam dní pre zvolené obdobie
        const dates: { dateKey: string; dayIndex: number; year: number; month: number; day: number }[] = [];

        if (period === "this_week" || period === "last_week") {
            const offsetFromMonday = nowParts.dayOfWeek; // 0 = Mon, 6 = Sun
            const weekShift = period === "last_week" ? 7 : 0;
            const monUtc = new Date(Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day - offsetFromMonday - weekShift, 12, 0, 0));
            for (let i = 0; i < 7; i++) {
                const d = new Date(Date.UTC(monUtc.getUTCFullYear(), monUtc.getUTCMonth(), monUtc.getUTCDate() + i, 12, 0, 0));
                const y = d.getUTCFullYear();
                const m = d.getUTCMonth() + 1;
                const dayNum = d.getUTCDate();
                const dateKey = `${y}-${String(m).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                dates.push({ dateKey, dayIndex: i, year: y, month: m, day: dayNum });
            }
        } else {
            // "this_month" | "last_month"
            let targetYear = nowParts.year;
            let targetMonth = nowParts.month;
            if (period === "last_month") {
                targetMonth -= 1;
                if (targetMonth === 0) {
                    targetMonth = 12;
                    targetYear -= 1;
                }
            }
            const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
            for (let d = 1; d <= daysInTargetMonth; d++) {
                const dObj = new Date(Date.UTC(targetYear, targetMonth - 1, d, 12, 0, 0));
                const rawDay = dObj.getUTCDay();
                const dayIndex = (rawDay + 6) % 7; // 0 = Mon, 6 = Sun
                const dateKey = `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                dates.push({ dateKey, dayIndex, year: targetYear, month: targetMonth, day: d });
            }
        }

        const firstDate = dates[0];
        const lastDate = dates[dates.length - 1];
        const startIso = getBratislavaUtcDate(firstDate.year, firstDate.month, firstDate.day, 0, 0, 0).toISOString();
        const endIso = getBratislavaUtcDate(lastDate.year, lastDate.month, lastDate.day, 23, 59, 59, 999).toISOString();

        // Výpočet koľkokrát sa ktorý deň v týždni vyskytuje v období
        const dayOccurrences = [0, 0, 0, 0, 0, 0, 0];
        const dateKeysByDayIndex: Record<number, string[]> = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
        for (const d of dates) {
            dayOccurrences[d.dayIndex]++;
            dateKeysByDayIndex[d.dayIndex].push(d.dateKey);
        }

        // Určenie cieľových kurtov podľa filtra
        let targetCourts = ntcCourts;
        if (params?.courtId) {
            targetCourts = ntcCourts.filter((c) => c.id === params.courtId);
        } else if (params?.sport && params.sport !== "all") {
            targetCourts = ntcCourts.filter((c) => c.sport === params.sport);
        }
        if (!targetCourts.length) targetCourts = ntcCourts;
        const targetCourtIds = new Set(targetCourts.map((c) => c.id));

        // Získame rezervácie zo Supabase výhradne pre ohraničené obdobie
        const db = getCoreServiceDb();
        const { data: dbBookings, error: dbError } = await db
            .from("bookings")
            .select("id, court_id, notes, start_at, end_at, status")
            .eq("tenant_id", TENANT_ID)
            .neq("status", "cancelled")
            .gte("end_at", startIso)
            .lte("start_at", endIso);

        if (dbError) {
            throw new Error(`Database error: ${dbError.message}`);
        }

        // Inicializácia mapy obsadených kurtov pre každý deň a každú hodinu
        const occupiedMap: Record<string, Record<number, Set<string>>> = {};
        for (const d of dates) {
            occupiedMap[d.dateKey] = {};
            for (let h = 7; h <= 22; h++) {
                occupiedMap[d.dateKey][h] = new Set<string>();
            }
        }

        const courtHoursMap: Record<string, number> = {};
        const courtBookingsCountMap: Record<string, number> = {};

        const periodStartMs = new Date(startIso).getTime();
        const periodEndMs = new Date(endIso).getTime();

        for (const b of dbBookings || []) {
            const cId = resolveCourtId(b);
            if (!targetCourtIds.has(cId)) continue;

            const bStart = new Date(b.start_at);
            const bEnd = new Date(b.end_at);
            const bStartMs = bStart.getTime();
            const bEndMs = bEnd.getTime();
            if (bEndMs <= bStartMs) continue;

            // Spočítame skutočné odohrané hodiny na danom kurte v rámci zvoleného obdobia
            const effectiveStartMs = Math.max(bStartMs, periodStartMs);
            const effectiveEndMs = Math.min(bEndMs, periodEndMs);
            if (effectiveEndMs > effectiveStartMs) {
                const durHours = (effectiveEndMs - effectiveStartMs) / (1000 * 60 * 60);
                courtHoursMap[cId] = (courtHoursMap[cId] || 0) + durHours;
                courtBookingsCountMap[cId] = (courtBookingsCountMap[cId] || 0) + 1;
            }

            // Označíme každú obsadenú hodinu na kurte v príslušnom dátume
            for (const d of dates) {
                for (let h = 7; h <= 22; h++) {
                    const slotStart = getBratislavaUtcDate(d.year, d.month, d.day, h, 0, 0).getTime();
                    const slotEnd = getBratislavaUtcDate(d.year, d.month, d.day, h + 1, 0, 0).getTime();
                    if (bStartMs < slotEnd && bEndMs > slotStart) {
                        occupiedMap[d.dateKey][h].add(cId);
                    }
                }
            }
        }

        // Zostavenie 7 × 16 matice heatmapy
        const dayNames = ["Po", "Ut", "St", "Št", "Pi", "So", "Ne"];
        const heatmap: HeatmapCell[] = [];

        for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
            const occurrences = dayOccurrences[dayIndex] || 1;
            const matchingDates = dateKeysByDayIndex[dayIndex] || [];

            for (let hour = 7; hour <= 22; hour++) {
                let sumOccupiedAcrossDates = 0;
                for (const dKey of matchingDates) {
                    sumOccupiedAcrossDates += occupiedMap[dKey]?.[hour]?.size || 0;
                }

                const averageOccupied = occurrences > 0 ? Math.round((sumOccupiedAcrossDates / occurrences) * 10) / 10 : 0;
                const totalCapacity = targetCourts.length;
                const maxPossibleSlots = totalCapacity * occurrences;
                const percentage = maxPossibleSlots > 0 ? Math.min(100, Math.round((sumOccupiedAcrossDates / maxPossibleSlots) * 100)) : 0;

                const isSingleCourt = Boolean(params?.courtId || targetCourts.length === 1);
                heatmap.push({
                    dayIndex,
                    dayName: dayNames[dayIndex],
                    hour,
                    occupiedCount: averageOccupied,
                    occupiedSlots: sumOccupiedAcrossDates,
                    occurrences,
                    totalCourts: totalCapacity,
                    percentage,
                    isSingleCourt,
                });
            }
        }

        // Zostavenie sumáru pre jednotlivé kurty
        const totalDaysInPeriod = dates.length;
        const totalPossibleCourtHours = totalDaysInPeriod * 16; // 16 hodín denne (7:00 - 23:00)

        const courtStats: CourtStatSummary[] = targetCourts.map((c) => {
            const occ = Math.round((courtHoursMap[c.id] || 0) * 10) / 10;
            const pct = totalPossibleCourtHours > 0 ? Math.min(100, Math.round((occ / totalPossibleCourtHours) * 100)) : 0;
            return {
                courtId: c.id,
                courtName: c.name,
                sport: c.sport,
                surface: c.surface,
                occupiedHours: occ,
                totalPossibleHours: totalPossibleCourtHours,
                utilizationPercent: pct,
                bookingsCount: courtBookingsCountMap[c.id] || 0,
            };
        }).sort((a, b) => b.occupiedHours - a.occupiedHours);

        return {
            success: true,
            period,
            sport: params?.sport || "all",
            courtId: params?.courtId || null,
            totalBookings: dbBookings?.length || 0,
            startDate: firstDate.dateKey,
            endDate: lastDate.dateKey,
            heatmap,
            courtStats,
        };
    } catch (e: any) {
        console.error("fetchCourtHeatmapAction failed:", e);
        return { success: false, error: e.message || "Nepodarilo sa načítať dáta vyťaženosti." };
    }
}

export async function updateBookingSubSlotsAction(
    bookingId: string,
    subSlots: BookingSubSlot[]
): Promise<{ success: boolean; error?: string }> {
    try {
        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok) {
            return { success: false, error: authResult.error };
        }

        const { caller } = authResult;
        const isCallerAdmin = caller.role === "admin";
        const isCallerNtcTeam = caller.role === "ntc_team";

        if (!isCallerAdmin && !isCallerNtcTeam) {
            return { success: false, error: "Nemáte oprávnenie upravovať rozpis hráčov tejto rezervácie." };
        }

        const db = getCoreServiceDb();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId);
        let query = db
            .from("bookings")
            .select("id, court_id, notes, tenant_id, customer_name, start_at, end_at, status")
            .eq("tenant_id", TENANT_ID);
        query = isUuid ? query.eq("id", bookingId) : query.eq("calendar_event_id", bookingId);
        const { data: booking, error: findError } = await query.single();

        if (findError || !booking || booking.tenant_id !== TENANT_ID) {
            return { success: false, error: "Rezervácia nebola nájdená." };
        }

        // Striktné obmedzenie pre rolu ntc_team: môže upravovať rozpis hráčov VÝHRADNE na rezerváciách s dôvodom "NTC Tím"
        if (isCallerNtcTeam && !isCallerAdmin) {
            if (
                booking.status !== "blocked" ||
                !isNtcTeamReservationBlockRow({ customerName: booking.customer_name, notes: booking.notes })
            ) {
                return {
                    success: false,
                    error: "Člen NTC tímu môže upravovať rozpis hráčov iba na termínoch vyhradených ako NTC Tím.",
                };
            }
        }

        let parsedNotes: Record<string, any> = {};
        try {
            parsedNotes = typeof booking.notes === "string" ? JSON.parse(booking.notes) : (booking.notes || {});
        } catch {
            parsedNotes = { notes: booking.notes || "" };
        }

        const parseTimeToMin = (tStr: string) => {
            const [h, m] = tStr.split(":").map(Number);
            return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
        };

        // Validate and sanitize sub-slots
        const sanitizedSubSlots: BookingSubSlot[] = [];
        for (const s of subSlots) {
            if (!s || typeof s.player !== "string" || !s.player.trim() || !s.from || !s.to) continue;
            const fromMin = parseTimeToMin(s.from);
            const toMin = parseTimeToMin(s.to);
            if (toMin <= fromMin) {
                return { success: false, error: `Čas ukončenia (${s.to}) musí byť neskorší ako začiatok (${s.from}) pre hráča "${s.player}".` };
            }
            sanitizedSubSlots.push({
                from: s.from.trim(),
                to: s.to.trim(),
                player: s.player.trim()
            });
        }

        parsedNotes.subSlots = sanitizedSubSlots;

        const { error: updateError } = await db
            .from("bookings")
            .update({ notes: JSON.stringify(parsedNotes) })
            .eq("id", booking.id)
            .eq("tenant_id", TENANT_ID);

        if (updateError) {
            console.error("updateBookingSubSlotsAction update error:", updateError);
            return { success: false, error: "Nepodarilo sa uložiť rozpis hráčov do databázy." };
        }

        try {
            await logActivity({
                action: "booking.sub_slots_update",
                category: "bookings",
                entityType: "booking",
                entityId: booking.id,
                entityName: `${booking.court_id || "kurt"} - ${booking.customer_name || "rezervácia"}`,
                description: `Aktualizovaný rozpis hráčov pre rezerváciu (${sanitizedSubSlots.length} položiek)`,
                changes: {
                    before: null,
                    after: {
                        subSlots: sanitizedSubSlots,
                    },
                },
                metadata: {
                    updated_by: caller.userId,
                    updated_by_role: caller.role,
                    sub_slots_count: sanitizedSubSlots.length,
                    customer_name: booking.customer_name,
                },
                tenantId: booking.tenant_id,
            });
        } catch (e) {
            console.warn("Failed to log activity for sub_slots_updated:", e);
        }

        revalidatePath("/newbookings");
        return { success: true };
    } catch (e: any) {
        console.error("updateBookingSubSlotsAction exception:", e);
        return { success: false, error: e.message || "Chyba pri ukladaní rozpisu." };
    }
}

export async function fetchMyRolePolicyAction(): Promise<{
    success: boolean;
    rolePolicy: RoleBookingPolicy | null;
}> {
    try {
        const session = await getSession();
        if (!session || !session.userId) {
            return { success: true, rolePolicy: null };
        }

        const serviceDb = getCoreServiceDb();
        const { data: userRow, error: userErr } = await serviceDb
            .from("booking_users")
            .select("role")
            .eq("id", session.userId)
            .maybeSingle();

        if (userErr || !userRow?.role) {
            return { success: false, rolePolicy: null };
        }

        const role = userRow.role as BookingRole;
        const { data: policy, error: policyError } = await serviceDb
            .from("role_booking_policies")
            .select("role, max_booking_duration_minutes, booking_horizon_days, discount_eur_per_hour, cancellation_deadline_hours, is_active")
            .eq("role", role)
            .maybeSingle();

        if (policyError) {
            console.error("[fetchMyRolePolicyAction] DB error:", policyError);
            return { success: false, rolePolicy: null };
        }

        if (policy) {
            return {
                success: true,
                rolePolicy: {
                    role: policy.role,
                    maxBookingDurationMinutes: Number(policy.max_booking_duration_minutes),
                    bookingHorizonDays: Number(policy.booking_horizon_days),
                    discountEurPerHour: Number(policy.discount_eur_per_hour),
                    cancellationDeadlineHours: Number(policy.cancellation_deadline_hours),
                    isActive: Boolean(policy.is_active),
                    canMakeRecurring: (policy as Record<string, unknown>).can_make_recurring != null
                        ? Boolean((policy as Record<string, unknown>).can_make_recurring)
                        : (policy.role === "admin" || policy.role === "ntc_team"),
                },
            };
        }

        return {
            success: true,
            rolePolicy: {
                role,
                maxBookingDurationMinutes: role === "admin" ? 900 : role === "ntc_team" ? 480 : 120,
                bookingHorizonDays: role === "admin" ? 365 : role === "ntc_team" ? 180 : 14,
                discountEurPerHour: 0,
                cancellationDeadlineHours: role === "admin" || role === "ntc_team" ? 0 : 24,
                isActive: true,
                canMakeRecurring: role === "admin" || role === "ntc_team",
            },
        };
    } catch (e) {
        console.error("[fetchMyRolePolicyAction] Unexpected error:", e);
        return { success: false, rolePolicy: null };
    }
}

export type FullDayBlockConflictItem = {
    id: string;
    courtId: string;
    courtLabel: string;
    customerName: string;
    start: string;
    end: string;
    status: string;
    priceEur: number;
    isInternalBlock: boolean;
};

export type CreateFullDayBlockPayload = {
    startDate: string; // YYYY-MM-DD (Europe/Bratislava)
    endDate?: string;  // YYYY-MM-DD (Europe/Bratislava)
    sports: SportType[];
    eventTitle: string;
    adminBlockType?: string;
    conflictResolution?: "auto" | "block_around" | "cancel_and_refund";
};

export type CreateFullDayBlockResult =
    | {
        success: true;
        recurringGroupId: string;
        createdCount: number;
        cancelledConflictsCount: number;
        totalRefundedEur: number;
        cancelledBookingIds: string[];
        bookings: Booking[];
    }
    | {
        success: false;
        code?: "UNAUTHORIZED" | "INVALID_INPUT" | "CONFLICTS_FOUND" | "NO_FREE_SLOTS" | "DB_ERROR";
        error: string;
        conflicts?: FullDayBlockConflictItem[];
    };

const ALLOWED_BLOCK_SPORTS: SportType[] = ["badminton", "squash", "tennis"];
const FULL_DAY_TENNIS_CENTER_COURT_IDS = new Set(["tennis-1", "tennis-2", "tennis-3"]);

function getCourtDayWindow(_courtId: string, dayStr: string): { startIso: string; endIso: string } {
    return {
        startIso: createBratislavaIso(dayStr, ntcOpeningHours.startHour, 0),
        endIso: createBratislavaIso(dayStr, ntcOpeningHours.endHour, 0),
    };
}

function enumerateDateKeysInclusive(startDate: string, endDate: string): string[] | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return null;
    }
    const startUtc = new Date(`${startDate}T12:00:00Z`);
    const endUtc = new Date(`${endDate}T12:00:00Z`);
    if (!Number.isFinite(startUtc.getTime()) || !Number.isFinite(endUtc.getTime()) || endUtc.getTime() < startUtc.getTime()) {
        return null;
    }
    const diffDays = Math.round((endUtc.getTime() - startUtc.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays < 0 || diffDays > 13) {
        return null;
    }
    const days: string[] = [];
    const cursor = new Date(startUtc);
    for (let i = 0; i <= diffDays; i++) {
        days.push(cursor.toISOString().slice(0, 10));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return days;
}

export async function createFullDayBlockAction(
    payload: CreateFullDayBlockPayload
): Promise<CreateFullDayBlockResult> {
    try {
        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok || authResult.caller.role !== "admin") {
            return {
                success: false,
                code: "UNAUTHORIZED",
                error: "Celodennú blokáciu priestorov môže vykonať iba administrátor.",
            };
        }

        const { caller } = authResult;
        const startDate = typeof payload.startDate === "string" ? payload.startDate.trim() : "";
        const endDate = typeof payload.endDate === "string" && payload.endDate.trim() ? payload.endDate.trim() : startDate;

        const dateKeys = enumerateDateKeysInclusive(startDate, endDate);
        if (!dateKeys || dateKeys.length === 0) {
            return {
                success: false,
                code: "INVALID_INPUT",
                error: "Neplatný rozsah dátumov. Naraz je možné zablokovať 1 až 14 dní.",
            };
        }

        const selectedSports = Array.isArray(payload.sports)
            ? Array.from(new Set(payload.sports.filter((s): s is SportType => ALLOWED_BLOCK_SPORTS.includes(s))))
            : [];
        if (selectedSports.length === 0) {
            return {
                success: false,
                code: "INVALID_INPUT",
                error: "Vyberte aspoň jeden šport / priestor na zablokovanie.",
            };
        }

        const targetCourts = ntcCourts.filter((c) => {
            if (!selectedSports.includes(c.sport)) return false;
            if (c.sport === "tennis") {
                return FULL_DAY_TENNIS_CENTER_COURT_IDS.has(c.id);
            }
            return true;
        });
        if (targetCourts.length === 0) {
            return {
                success: false,
                code: "INVALID_INPUT",
                error: "Pre vybrané športy sa nenašli žiadne kurty.",
            };
        }

        const effectiveBlockType = (payload.adminBlockType || "").trim().slice(0, 80) || "Rezervácia Admin";
        const cleanEventTitle = (payload.eventTitle || "").trim().slice(0, 120) || effectiveBlockType;
        const mode = payload.conflictResolution || "auto";
        if (!["auto", "block_around", "cancel_and_refund"].includes(mode)) {
            return {
                success: false,
                code: "INVALID_INPUT",
                error: "Neplatný režim riešenia kolízií.",
            };
        }

        const rangeStartIso = new Date(new Date(createBratislavaIso(dateKeys[0], 0, 0)).getTime() - 12 * 60 * 60 * 1000).toISOString();
        const rangeEndIso = new Date(new Date(createBratislavaIso(dateKeys[dateKeys.length - 1], 23, 59)).getTime() + 12 * 60 * 60 * 1000).toISOString();

        const serviceDb = getCoreServiceDb();
        const { data: existingRows, error: fetchErr } = await serviceDb
            .from("bookings")
            .select("id, court_id, customer_name, start_at, end_at, status, price_eur, notes")
            .eq("tenant_id", TENANT_ID)
            .neq("status", "cancelled")
            .gt("end_at", rangeStartIso)
            .lt("start_at", rangeEndIso);

        if (fetchErr) {
            console.error("[createFullDayBlockAction] DB lookup failed:", fetchErr);
            return {
                success: false,
                code: "DB_ERROR",
                error: "Nepodarilo sa skontrolovať existujúce rezervácie v zvolenom dni.",
            };
        }

        const targetCourtSet = new Set(targetCourts.map((c) => c.id));
        const courtMetaMap = new Map(targetCourts.map((c) => [c.id, c]));

        type ParsedExisting = {
            id: string;
            courtId: string;
            customerName: string;
            startIso: string;
            endIso: string;
            startMs: number;
            endMs: number;
            status: string;
            priceEur: number;
            isInternalBlock: boolean;
        };

        const parsedExisting: ParsedExisting[] = [];
        for (const row of existingRows || []) {
            let notesObj: Record<string, unknown> = {};
            try {
                const parsed = typeof row.notes === "string" ? JSON.parse(row.notes) : (row.notes || {});
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                    notesObj = parsed as Record<string, unknown>;
                }
            } catch {
                notesObj = {};
            }
            const resolvedCourtId = (typeof row.court_id === "string" && row.court_id.trim())
                ? row.court_id.trim()
                : (typeof notesObj.courtId === "string" ? notesObj.courtId.trim() : "");
            if (!resolvedCourtId || !targetCourtSet.has(resolvedCourtId)) continue;

            const sMs = Date.parse(row.start_at);
            const eMs = Date.parse(row.end_at);
            if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) continue;

            parsedExisting.push({
                id: row.id,
                courtId: resolvedCourtId,
                customerName: (typeof row.customer_name === "string" && row.customer_name.trim())
                    ? row.customer_name.trim()
                    : (typeof notesObj.adminBlockType === "string" ? notesObj.adminBlockType : "Rezervácia"),
                startIso: row.start_at,
                endIso: row.end_at,
                startMs: sMs,
                endMs: eMs,
                status: row.status || "confirmed",
                priceEur: Number(row.price_eur || 0),
                isInternalBlock: row.status === "blocked" || notesObj.source === "admin",
            });
        }

        // Nájdeme všetky kolízie s cieľovými dennými oknami
        const conflictMap = new Map<string, ParsedExisting>();
        for (const dayStr of dateKeys) {
            for (const court of targetCourts) {
                const win = getCourtDayWindow(court.id, dayStr);
                const winStartMs = Date.parse(win.startIso);
                const winEndMs = Date.parse(win.endIso);
                for (const ex of parsedExisting) {
                    if (ex.courtId !== court.id) continue;
                    if (ex.startMs < winEndMs && ex.endMs > winStartMs) {
                        conflictMap.set(ex.id, ex);
                    }
                }
            }
        }

        const conflictsList = Array.from(conflictMap.values()).sort((a, b) => a.startMs - b.startMs);

        if (conflictsList.length > 0 && mode === "auto") {
            const formattedConflicts: FullDayBlockConflictItem[] = conflictsList.map((c) => {
                const meta = courtMetaMap.get(c.courtId);
                const sportPrefix =
                    meta?.sport === "badminton"
                        ? "Bedminton"
                        : meta?.sport === "squash"
                            ? "Squash"
                            : meta?.sport === "tennis-clay"
                                ? "Antuka"
                                : "Tenis";
                const courtLabel = meta ? `${sportPrefix} ${meta.name}` : c.courtId;
                return {
                    id: c.id,
                    courtId: c.courtId,
                    courtLabel,
                    customerName: c.customerName,
                    start: c.startIso,
                    end: c.endIso,
                    status: c.status,
                    priceEur: c.priceEur,
                    isInternalBlock: c.isInternalBlock,
                };
            });

            return {
                success: false,
                code: "CONFLICTS_FOUND",
                error: `V zvolenom termíne sa našlo ${formattedConflicts.length} existujúcich rezervácií alebo blokácií. Vyberte, ako s nimi naložiť.`,
                conflicts: formattedConflicts,
            };
        }

        let totalRefundedEur = 0;
        const cancelledBookingIds: string[] = [];

        if (conflictsList.length > 0 && mode === "cancel_and_refund") {
            for (const conf of conflictsList) {
                let refundedThis = false;
                const { data: refundData, error: refundErr } = await serviceDb.rpc("wallet_refund_ntc_booking", {
                    p_booking_id: conf.id,
                });
                if (!refundErr && refundData?.[0] && refundData[0].refunded) {
                    refundedThis = true;
                    totalRefundedEur = Math.round((totalRefundedEur + Number(refundData[0].refunded_eur || 0)) * 100) / 100;
                }
                if (!refundedThis) {
                    const { error: cancelErr } = await serviceDb
                        .from("bookings")
                        .update({ status: "cancelled" })
                        .eq("id", conf.id)
                        .eq("tenant_id", TENANT_ID);
                    if (cancelErr) {
                        console.error("[createFullDayBlockAction] Cancel conflict failed:", cancelErr);
                        return {
                            success: false,
                            code: "DB_ERROR",
                            error: "Nepodarilo sa zrušiť všetky kolidujúce rezervácie.",
                        };
                    }
                }
                cancelledBookingIds.push(conf.id);
            }
        }

        const cancelledSet = new Set(cancelledBookingIds);
        const remainingConflicts = conflictsList.filter((c) => !cancelledSet.has(c.id));

        type SegmentToCreate = {
            courtId: string;
            sport: SportType;
            startIso: string;
            endIso: string;
        };

        const segmentsToCreate: SegmentToCreate[] = [];

        for (const dayStr of dateKeys) {
            for (const court of targetCourts) {
                const win = getCourtDayWindow(court.id, dayStr);
                const winStartMs = Date.parse(win.startIso);
                const winEndMs = Date.parse(win.endIso);

                let freeSegments: Array<{ startMs: number; endMs: number }> = [
                    { startMs: winStartMs, endMs: winEndMs },
                ];

                if (remainingConflicts.length > 0) {
                    const courtDayConflicts = remainingConflicts.filter(
                        (c) => c.courtId === court.id && c.startMs < winEndMs && c.endMs > winStartMs
                    );
                    for (const conf of courtDayConflicts) {
                        const nextSegs: Array<{ startMs: number; endMs: number }> = [];
                        for (const seg of freeSegments) {
                            if (conf.endMs <= seg.startMs || conf.startMs >= seg.endMs) {
                                nextSegs.push(seg);
                                continue;
                            }
                            if (conf.startMs > seg.startMs) {
                                nextSegs.push({ startMs: seg.startMs, endMs: conf.startMs });
                            }
                            if (conf.endMs < seg.endMs) {
                                nextSegs.push({ startMs: conf.endMs, endMs: seg.endMs });
                            }
                        }
                        freeSegments = nextSegs;
                    }
                }

                for (const seg of freeSegments) {
                    if (seg.endMs - seg.startMs >= 30 * 60 * 1000) {
                        segmentsToCreate.push({
                            courtId: court.id,
                            sport: court.sport,
                            startIso: new Date(seg.startMs).toISOString(),
                            endIso: new Date(seg.endMs).toISOString(),
                        });
                    }
                }
            }
        }

        if (segmentsToCreate.length === 0) {
            return {
                success: false,
                code: "NO_FREE_SLOTS",
                error: "Všetky vybrané priestory sú v zvolenom termíne už plne obsadené.",
            };
        }

        const recurringGroupId = `rec_${crypto.randomUUID()}`;

        const rowsToInsert = segmentsToCreate.map((seg) => ({
            tenant_id: TENANT_ID,
            court_id: seg.courtId,
            sport: seg.sport,
            customer_name: cleanEventTitle,
            customer_phone: null,
            start_at: seg.startIso,
            end_at: seg.endIso,
            status: "blocked" as const,
            notes: JSON.stringify({
                courtId: seg.courtId,
                source: "admin",
                notes: cleanEventTitle,
                adminBlockType: effectiveBlockType,
                recurringGroupId,
                isFullDayEventBlock: true,
            }),
            user_id: caller.userId,
            price_eur: 0.00,
        }));

        const { data: insertedRows, error: insertErr } = await serviceDb
            .from("bookings")
            .insert(rowsToInsert)
            .select("id, court_id, start_at, end_at, status");

        if (insertErr) {
            console.error("[createFullDayBlockAction] Insert failed:", insertErr);
            return {
                success: false,
                code: "DB_ERROR",
                error: "Celodennú blokáciu sa nepodarilo uložiť do databázy.",
            };
        }

        await logActivity({
            action: "booking.full_day_block",
            category: "bookings",
            entityType: "booking_series",
            entityId: recurringGroupId,
            entityName: `Celodenná blokácia: ${cleanEventTitle} (${startDate === endDate ? startDate : `${startDate} – ${endDate}`})`,
            description: `Zablokovaných ${segmentsToCreate.length} blokov kurtov pre akciu „${cleanEventTitle}“ (${startDate === endDate ? startDate : `${startDate} až ${endDate}`})${cancelledBookingIds.length > 0 ? `, zrušených kolízií: ${cancelledBookingIds.length} (vrátený kredit: ${totalRefundedEur.toFixed(2)} €)` : ""}`,
            changes: {
                before: { existingConflictsCount: conflictsList.length },
                after: {
                    recurringGroupId,
                    startDate,
                    endDate,
                    sports: selectedSports,
                    createdCount: segmentsToCreate.length,
                    cancelledConflictsCount: cancelledBookingIds.length,
                    totalRefundedEur,
                },
            },
            metadata: {
                recurringGroupId,
                startDate,
                endDate,
                sports: selectedSports,
                eventTitle: cleanEventTitle,
                adminBlockType: effectiveBlockType,
                conflictResolution: mode,
                createdCount: segmentsToCreate.length,
                cancelledConflictsCount: cancelledBookingIds.length,
                totalRefundedEur,
            },
            level: cancelledBookingIds.length > 0 ? "warning" : "info",
        });

        revalidatePath("/bookings");
        revalidatePath("/newbookings");
        revalidatePath("/dashboard/newbookings");

        const mappedBookings: Booking[] = (insertedRows || []).map((row, idx) => {
            const cId = row.court_id || segmentsToCreate[idx]?.courtId || "badminton-1";
            return {
                id: row.id,
                courtId: cId,
                title: cleanEventTitle,
                customerName: cleanEventTitle,
                start: row.start_at,
                end: row.end_at,
                status: "blocked",
                source: "admin",
                user_id: caller.userId,
                priceEur: 0,
                recurringGroupId,
                adminBlockType: effectiveBlockType,
            };
        });

        return {
            success: true,
            recurringGroupId,
            createdCount: mappedBookings.length,
            cancelledConflictsCount: cancelledBookingIds.length,
            totalRefundedEur,
            cancelledBookingIds,
            bookings: mappedBookings,
        };
    } catch (e: any) {
        console.error("[createFullDayBlockAction] Unexpected error:", e);
        return {
            success: false,
            code: "DB_ERROR",
            error: "Nastala neočakávaná chyba pri vytváraní celodennej blokácie.",
        };
    }
}

export type ReleaseBookingSubSlotPayload = {
    bookingId: string;
    releaseFrom: string; // "HH:mm" (Europe/Bratislava)
    releaseTo: string;   // "HH:mm" (Europe/Bratislava)
    remainingSubSlots: BookingSubSlot[];
};

export type ReleaseBookingSubSlotResult =
    | {
        success: true;
        originalBookingId: string;
        releasedFrom: string;
        releasedTo: string;
        resultingItems: StaffBookingCalendarItem[];
    }
    | {
        success: false;
        error: string;
    };

function parseHalfHourTimeToMinutes(raw: unknown): number | null {
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    const match = trimmed.match(/^([01]\d|2[0-3]):(00|30)$/);
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
}

export async function releaseBookingSubSlotAction(
    payload: ReleaseBookingSubSlotPayload
): Promise<ReleaseBookingSubSlotResult> {
    try {
        const authResult = await getVerifiedBookingCaller();
        if (!authResult.ok) {
            return { success: false, error: authResult.error };
        }

        const { caller } = authResult;
        const isCallerAdmin = caller.role === "admin";
        const isCallerNtcTeam = caller.role === "ntc_team";

        if (!isCallerAdmin && !isCallerNtcTeam) {
            return {
                success: false,
                error: "Nemáte oprávnenie uvoľňovať časové úseky hráčov tejto rezervácie.",
            };
        }

        const bookingId = typeof payload?.bookingId === "string" ? payload.bookingId.trim() : "";
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId)) {
            return { success: false, error: "Neplatný identifikátor rezervácie." };
        }

        const relFromMin = parseHalfHourTimeToMinutes(payload?.releaseFrom);
        const relToMin = parseHalfHourTimeToMinutes(payload?.releaseTo);
        if (relFromMin === null || relToMin === null || relToMin <= relFromMin) {
            return {
                success: false,
                error: "Neplatný uvoľňovaný časový úsek.",
            };
        }

        const serviceDb = getCoreServiceDb();
        const { data: booking, error: findError } = await serviceDb
            .from("bookings")
            .select("id, court_id, sport, notes, tenant_id, customer_name, customer_phone, start_at, end_at, status, user_id, price_eur")
            .eq("tenant_id", TENANT_ID)
            .eq("id", bookingId)
            .maybeSingle();

        if (findError || !booking || booking.tenant_id !== TENANT_ID) {
            return { success: false, error: "Rezervácia nebola nájdená." };
        }

        if (booking.status !== "blocked") {
            return {
                success: false,
                error: "Uvoľňovať pod-sloty hráčov je možné iba na interných rezerváciách (NTC Tím / Admin).",
            };
        }

        if (isCallerNtcTeam && !isCallerAdmin) {
            if (!isNtcTeamReservationBlockRow({ customerName: booking.customer_name, notes: booking.notes })) {
                return {
                    success: false,
                    error: "Člen NTC tímu môže uvoľňovať časové úseky hráčov iba na termínoch vyhradených ako NTC Tím.",
                };
            }
        }

        const origStartDate = new Date(booking.start_at);
        const origEndDate = new Date(booking.end_at);
        if (!Number.isFinite(origStartDate.getTime()) || !Number.isFinite(origEndDate.getTime()) || origEndDate <= origStartDate) {
            return { success: false, error: "Neplatný časový rozsah pôvodnej rezervácie." };
        }

        const startDayKey = getBratislavaDateKey(origStartDate);
        const endDayKey = getBratislavaDateKey(origEndDate);
        if (startDayKey !== endDayKey) {
            return {
                success: false,
                error: "Rozdelenie pod-slotov je podporované iba pre jednodňové bloky.",
            };
        }

        const startParts = getBratislavaDateParts(origStartDate);
        const endParts = getBratislavaDateParts(origEndDate);
        const bookingStartMin = startParts.hour * 60 + startParts.minute;
        const bookingEndMin = endParts.hour * 60 + endParts.minute;

        if (relFromMin < bookingStartMin || relToMin > bookingEndMin) {
            return {
                success: false,
                error: `Uvoľňovaný čas (${payload.releaseFrom}–${payload.releaseTo}) je mimo trvania rezervácie.`,
            };
        }

        let baseNotes: Record<string, unknown> = {};
        try {
            const parsed = typeof booking.notes === "string" ? JSON.parse(booking.notes) : (booking.notes || {});
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                baseNotes = { ...(parsed as Record<string, unknown>) };
            }
        } catch {
            baseNotes = { notes: typeof booking.notes === "string" ? booking.notes : "" };
        }

        const rawRemaining = Array.isArray(payload.remainingSubSlots) ? payload.remainingSubSlots : [];
        const leftSubSlots: BookingSubSlot[] = [];
        const rightSubSlots: BookingSubSlot[] = [];

        for (const s of rawRemaining) {
            if (!s || typeof s.player !== "string" || !s.player.trim()) continue;
            const sFromMin = parseHalfHourTimeToMinutes(s.from);
            const sToMin = parseHalfHourTimeToMinutes(s.to);
            const cleanPlayer = s.player.trim().slice(0, 120);
            if (sFromMin === null || sToMin === null || sToMin <= sFromMin) {
                return {
                    success: false,
                    error: `Neplatný časový úsek (${s.from}–${s.to}) pre hráča "${cleanPlayer}".`,
                };
            }
            if (sFromMin < bookingStartMin || sToMin > bookingEndMin) {
                return {
                    success: false,
                    error: `Hráč "${cleanPlayer}" (${s.from}–${s.to}) presahuje hranice pôvodnej rezervácie.`,
                };
            }
            if (sFromMin < relToMin && sToMin > relFromMin) {
                return {
                    success: false,
                    error: `Zostávajúci hráč "${cleanPlayer}" (${s.from}–${s.to}) zasahuje do uvoľňovaného času ${payload.releaseFrom}–${payload.releaseTo}. Najprv upravte jeho čas.`,
                };
            }
            const cleanSlot: BookingSubSlot = {
                from: s.from.trim(),
                to: s.to.trim(),
                player: cleanPlayer,
            };
            if (sToMin <= relFromMin) {
                leftSubSlots.push(cleanSlot);
            } else if (sFromMin >= relToMin) {
                rightSubSlots.push(cleanSlot);
            }
        }

        const releaseStartIso =
            relFromMin === bookingStartMin
                ? origStartDate.toISOString()
                : createBratislavaIso(startDayKey, Math.floor(relFromMin / 60), relFromMin % 60);
        const releaseEndIso =
            relToMin === bookingEndMin
                ? origEndDate.toISOString()
                : createBratislavaIso(startDayKey, Math.floor(relToMin / 60), relToMin % 60);

        const leftNotes = JSON.stringify({ ...baseNotes, subSlots: leftSubSlots });
        const rightNotes = JSON.stringify({ ...baseNotes, subSlots: rightSubSlots });
        const cancelledNotes = JSON.stringify({ ...baseNotes, subSlots: [] });

        const { data: rpcRows, error: rpcError } = await serviceDb.rpc("ntc_release_booking_subslot", {
            p_tenant_id: TENANT_ID,
            p_booking_id: booking.id,
            p_release_start: releaseStartIso,
            p_release_end: releaseEndIso,
            p_left_notes: leftNotes,
            p_right_notes: rightNotes,
            p_cancelled_notes: cancelledNotes,
        });

        if (rpcError) {
            console.error("[releaseBookingSubSlotAction] RPC error:", rpcError);
            const msg = rpcError.message || "";
            if (msg.includes("ntc_release_booking_subslot")) {
                return {
                    success: false,
                    error: "V databáze chýba funkcia ntc_release_booking_subslot. Spustite prosím SQL skript v Supabase.",
                };
            }
            return {
                success: false,
                error: "Nepodarilo sa bezpečne uvoľniť zvolený časový úsek.",
            };
        }

        const rowsArray = Array.isArray(rpcRows) ? rpcRows : [];
        const userMap = new Map<string, StaffUserMeta>();
        if (isCallerAdmin && booking.user_id) {
            const { data: ownerData } = await serviceDb
                .from("booking_users")
                .select("id, role, card_number, name")
                .eq("id", booking.user_id)
                .maybeSingle();
            if (ownerData) {
                userMap.set(ownerData.id, {
                    role: ownerData.role,
                    cardNumber: ownerData.card_number || undefined,
                    name: ownerData.name,
                });
            }
        }

        const resultingItems: StaffBookingCalendarItem[] = [];
        for (const r of rowsArray) {
            if (isCallerAdmin) {
                const mapped = mapStaffBookingRowToCalendarItem(r, userMap, false);
                if (mapped) resultingItems.push(mapped);
            } else {
                const mapped = mapNtcTeamEditableAdminRowToCalendarItem(r, false, caller.userId);
                if (mapped) resultingItems.push(mapped);
            }
        }

        try {
            await logActivity({
                action: "booking.sub_slot_release",
                category: "bookings",
                entityType: "booking",
                entityId: booking.id,
                entityName: `${booking.court_id || "kurt"} - ${booking.customer_name || "NTC Tím"}`,
                description: `Uvoľnený pod-slot ${payload.releaseFrom.trim()}–${payload.releaseTo.trim()} z rezervácie (${startDayKey}); zachovaných blokov: ${resultingItems.length}`,
                changes: {
                    before: {
                        startAt: booking.start_at,
                        endAt: booking.end_at,
                    },
                    after: {
                        releasedFrom: payload.releaseFrom.trim(),
                        releasedTo: payload.releaseTo.trim(),
                        resultingBlocks: resultingItems.map((i) => ({
                            id: i.booking.id,
                            start: i.booking.start,
                            end: i.booking.end,
                            subSlots: i.booking.subSlots,
                        })),
                    },
                },
                metadata: {
                    updatedBy: caller.userId,
                    updatedByRole: caller.role,
                    releasedFrom: payload.releaseFrom.trim(),
                    releasedTo: payload.releaseTo.trim(),
                    resultingCount: resultingItems.length,
                },
                tenantId: booking.tenant_id,
            });
        } catch (logErr) {
            console.warn("[releaseBookingSubSlotAction] Audit log warning:", logErr);
        }

        revalidatePath("/bookings");
        revalidatePath("/newbookings");
        revalidatePath("/dashboard/newbookings");

        return {
            success: true,
            originalBookingId: booking.id,
            releasedFrom: payload.releaseFrom.trim(),
            releasedTo: payload.releaseTo.trim(),
            resultingItems,
        };
    } catch (e: any) {
        console.error("[releaseBookingSubSlotAction] Unexpected exception:", e);
        return {
            success: false,
            error: "Nastala neočakávaná chyba pri uvoľňovaní časového úseku.",
        };
    }
}
