"use server";

import { revalidatePath } from "next/cache";
import { getSession, type BookingRole, normalizePhone } from "@/lib/auth/bookingAuth";
import {
  hashPassword,
  verifyPassword,
  isUserHashUnverified,
  stripUnverifiedPrefix,
  parseInnerCredential,
  validateNewPasswordBounds,
  computeNextPasswordVersion,
  CryptoInternalError,
} from "@/lib/auth/passwordHash";
import { getCoreServiceDb } from "@/lib/server/supabase";
import { getMinBookingDurationMinutes, isAllowedBookingDuration } from "@/lib/bookings/rolePolicy";
import {
  formatDiscountTierIdFromPercent,
  formatDiscountTierLabel,
  parseCustomDiscountPercent,
  parseDiscountPercentInput,
} from "@/lib/bookings/pricing";
import { logActivity } from "@/lib/server/auditLog";


const ALLOWED_ROLES: BookingRole[] = ["admin", "user", "trainer", "ntc_team"];
const USERS_PAGE_SIZE = 7;
const TENANT_ID = "595cbb6c-1019-41ae-b1c2-a60c13c8dcdf";

function normalizeAndValidateDiscountTierId(
  rawTierId?: string | null
): { valid: true; tierId: string } | { valid: false; error: string } {
  const clean = (rawTierId ?? "").trim();
  if (!clean || clean === "tier-base") {
    return { valid: true, tierId: "tier-base" };
  }
  if (clean.startsWith("pct:")) {
    const pct = parseCustomDiscountPercent(clean);
    if (pct === null) {
      return { valid: false, error: "Zľava musí byť platné číslo od 0 do 100 %." };
    }
    return { valid: true, tierId: formatDiscountTierIdFromPercent(pct) };
  }
  if (/^\d+(?:[.,]\d{1,2})?%?$/.test(clean)) {
    const parsed = parseDiscountPercentInput(clean);
    if (!parsed.valid) return parsed;
    return { valid: true, tierId: parsed.tierId };
  }
  if (/^tier-[a-zA-Z0-9_-]{1,64}$/.test(clean)) {
    return { valid: true, tierId: clean };
  }
  return { valid: false, error: "Zľava musí byť platné číslo od 0 do 100 %." };
}

function logAdminCryptoInternalFailure(context: string, err: CryptoInternalError): void {
  console.error(`[ADMIN_AUTH_CRYPTO_INTERNAL_ERROR] context=${context} operation=${err.operation} code=${err.errorCode || "none"}`);
}

export type RoleBookingPolicyInput = {
  role: BookingRole;
  maxBookingDurationMinutes: number;
  bookingHorizonDays: number;
  discountEurPerHour: number;
  cancellationDeadlineHours: number;
  isActive: boolean;
  canMakeRecurring?: boolean;
};

async function requireCurrentAdmin() {
  const session = await getSession();
  if (!session) return null;

  const db = getCoreServiceDb();
  const { data: actor, error } = await db
    .from("booking_users")
    .select("id, role")
    .eq("id", session.userId)
    .maybeSingle();

  if (error || actor?.role !== "admin") return null;
  return { session, db };
}

export async function fetchAdminUsersAction(page = 1, query = "") {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie spravovať používateľov." };

  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeQuery = query.trim().slice(0, 100).replace(/[,%()]/g, " ");
  const from = (safePage - 1) * USERS_PAGE_SIZE;
  const to = from + USERS_PAGE_SIZE - 1;
  const buildUsersQuery = (withTier: boolean) => {
    const selectCols = withTier
      ? "id, name, email, phone, card_number, role, created_at, discount_tier_id"
      : "id, name, email, phone, card_number, role, created_at";
    let q = (context.db.from("booking_users") as any)
      .select(selectCols, { count: "exact" })
      .not("email", "ilike", "deleted_%@deleted.local")
      .neq("name", "[Zmazaný používateľ]");
    if (safeQuery) {
      const term = `%${safeQuery}%`;
      q = q.or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term},card_number.ilike.${term},role.ilike.${term}`);
    }
    return q.order("name", { ascending: true }).range(from, to) as Promise<{
      data: any[] | null;
      error: any;
      count: number | null;
    }>;
  };

  let [{ data, error, count }, { data: policies, error: policiesError }] = await Promise.all([
    buildUsersQuery(true),
    context.db
      .from("role_booking_policies")
      .select("role, max_booking_duration_minutes, booking_horizon_days, discount_eur_per_hour, cancellation_deadline_hours, is_active")
      .order("role", { ascending: true }),
  ]);

  if (error && (error.message?.includes("discount_tier_id") || (error as any).code === "PGRST204")) {
    const retry = await buildUsersQuery(false);
    data = retry.data;
    error = retry.error;
    count = retry.count;
  }

  if (error || policiesError) {
    console.error("fetchAdminUsersAction failed:", error || policiesError);
    return { success: false as const, error: "Používateľov sa nepodarilo načítať." };
  }

  const mappedPolicies: RoleBookingPolicyInput[] = (policies || []).map((policy: any) => ({
    role: policy.role as BookingRole,
    maxBookingDurationMinutes: Number(policy.max_booking_duration_minutes),
    bookingHorizonDays: Number(policy.booking_horizon_days),
    discountEurPerHour: Number(policy.discount_eur_per_hour),
    cancellationDeadlineHours: Number(policy.cancellation_deadline_hours),
    isActive: Boolean(policy.is_active),
    canMakeRecurring: policy.can_make_recurring != null ? Boolean(policy.can_make_recurring) : (policy.role === "admin" || policy.role === "ntc_team"),
  }));

  if (!mappedPolicies.some(p => p.role === "ntc_team")) {
    mappedPolicies.push({
      role: "ntc_team",
      maxBookingDurationMinutes: 480,
      bookingHorizonDays: 180,
      discountEurPerHour: 0,
      cancellationDeadlineHours: 0,
      isActive: true,
      canMakeRecurring: true,
    });
  }

  return {
    success: true as const,
    currentUserId: context.session.userId,
    page: safePage,
    pageSize: USERS_PAGE_SIZE,
    totalUsers: count || 0,
    totalPages: Math.max(1, Math.ceil((count || 0) / USERS_PAGE_SIZE)),
    users: ((data as any[]) || []).map((user: any) => ({
      ...user,
      role: ALLOWED_ROLES.includes(user.role as BookingRole) ? user.role as BookingRole : "user" as const,
      discountTierId: (user.discount_tier_id as string) || "tier-base",
    })),
    policies: mappedPolicies,
  };
}

export async function updateBookingUserRoleAction(userId: string, role: BookingRole) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie meniť roly." };
  if (!ALLOWED_ROLES.includes(role)) return { success: false as const, error: "Neplatná rola." };
  if (userId === context.session.userId) {
    return { success: false as const, error: "Vlastnú administrátorskú rolu nie je možné zmeniť." };
  }

  const { data: user, error } = await context.db
    .from("booking_users")
    .update({ role })
    .eq("id", userId)
    .select("id, role")
    .maybeSingle();

  if (error || !user) {
    console.error("updateBookingUserRoleAction failed:", error);
    return { success: false as const, error: "Rolu používateľa sa nepodarilo uložiť." };
  }

  await logActivity({
    action: "user.role_change",
    category: "users",
    entityType: "user",
    entityId: user.id,
    description: `Zmenená rola používateľa (ID: ${user.id}) na "${role}"`,
    changes: {
      before: null,
      after: { role }
    },
    metadata: { targetUserId: user.id, newRole: role }
  });

  revalidatePath("/dashboard/newbookings");
  revalidatePath("/dashboard/users-roles");
  return { success: true as const, userId: user.id, role: user.role as BookingRole };
}

export async function updateBookingUserDiscountTierAction(userId: string, discountTierId: string) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie meniť zľavovú hladinu." };
  if (!userId || typeof userId !== "string") {
    return { success: false as const, error: "Neplatný identifikátor používateľa." };
  }

  const tierValidation = normalizeAndValidateDiscountTierId(discountTierId);
  if (!tierValidation.valid) {
    return { success: false as const, error: tierValidation.error };
  }
  const cleanTierId = tierValidation.tierId;

  const { data: user, error } = await context.db
    .from("booking_users")
    .update({ discount_tier_id: cleanTierId })
    .eq("id", userId)
    .select("id, discount_tier_id")
    .maybeSingle();

  if (error || !user) {
    console.error("updateBookingUserDiscountTierAction failed:", error);
    if (error?.message?.includes("discount_tier_id") || (error as any)?.code === "42703") {
      return {
        success: false as const,
        error: "V databáze Supabase chýba stĺpec discount_tier_id. Spustite prosím skript user_discount_tier_migration.sql v Supabase SQL Editore.",
      };
    }
    return { success: false as const, error: "Zľavovú hladinu používateľa sa nepodarilo uložiť." };
  }

  await logActivity({
    action: "user.tier_change",
    category: "users",
    entityType: "user",
    entityId: user.id,
    description: `Zmenená zľavová hladina používateľa (ID: ${user.id}) na "${cleanTierId}"`,
    changes: {
      before: null,
      after: { discountTierId: cleanTierId }
    },
    metadata: { targetUserId: user.id, discountTierId: cleanTierId }
  });

  revalidatePath("/dashboard/users-roles");
  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/newbookings");
  revalidatePath("/newbookings");
  return { success: true as const, userId: user.id, discountTierId: user.discount_tier_id };
}

export async function updateRoleBookingPolicyAction(input: RoleBookingPolicyInput) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie meniť privilégiá." };
  if (!ALLOWED_ROLES.includes(input.role)) return { success: false as const, error: "Neplatná rola." };

  const integerFields = [input.maxBookingDurationMinutes, input.bookingHorizonDays, input.cancellationDeadlineHours];
  if (!integerFields.every(Number.isInteger)) {
    return { success: false as const, error: "Dĺžka rezervácie, počet dní a storno lehota musia byť celé čísla." };
  }
  const minRoleDuration = getMinBookingDurationMinutes(input.role);
  if (
    input.maxBookingDurationMinutes < minRoleDuration ||
    input.maxBookingDurationMinutes > 1440 ||
    !isAllowedBookingDuration(input.maxBookingDurationMinutes, input.maxBookingDurationMinutes, minRoleDuration)
  ) {
    return {
      success: false as const,
      error:
        minRoleDuration >= 60
          ? "Minimálne povolené trvanie pre túto rolu je 1 hodina (60 minút)."
          : "Povolené limity sú 30, 60, 90, 120 minút a potom celé hodiny.",
    };
  }
  if (input.bookingHorizonDays < 0 || input.bookingHorizonDays > 730) {
    return { success: false as const, error: "Rezervačný horizont musí byť od 0 do 730 dní." };
  }
  if (!Number.isFinite(input.discountEurPerHour) || input.discountEurPerHour < 0 || input.discountEurPerHour > 100) {
    return { success: false as const, error: "Zľava musí byť od 0 do 100 € na rezerváciu." };
  }
  if (input.cancellationDeadlineHours < 0 || input.cancellationDeadlineHours > 8760) {
    return { success: false as const, error: "Storno lehota musí byť od 0 do 8760 hodín." };
  }

  const updatePayload: Record<string, any> = {
    role: input.role,
    max_booking_duration_minutes: input.maxBookingDurationMinutes,
    booking_horizon_days: input.bookingHorizonDays,
    discount_eur_per_hour: input.discountEurPerHour,
    cancellation_deadline_hours: input.cancellationDeadlineHours,
    is_active: input.isActive,
    updated_at: new Date().toISOString(),
  };

  if (typeof input.canMakeRecurring === "boolean") {
    updatePayload.can_make_recurring = input.canMakeRecurring;
  }

  // Attempt upsert with can_make_recurring
  let { data: policy, error } = await context.db
    .from("role_booking_policies")
    .upsert(updatePayload, { onConflict: "role" })
    .select("role")
    .maybeSingle();

  // If column can_make_recurring doesn't exist yet in the database, retry without it
  if (error && error.message?.includes("can_make_recurring")) {
    delete updatePayload.can_make_recurring;
    const retry = await context.db
      .from("role_booking_policies")
      .upsert(updatePayload, { onConflict: "role" })
      .select("role")
      .maybeSingle();
    policy = retry.data;
    error = retry.error;
  }

  if (error || !policy) {
    console.error("updateRoleBookingPolicyAction failed:", error);
    return { success: false as const, error: "Privilégiá roly sa nepodarilo uložiť." };
  }

  await logActivity({
    action: "settings.policy_update",
    category: "settings",
    entityType: "role_policy",
    entityId: input.role,
    entityName: `Pravidlá pre rolu: ${input.role}`,
    description: `Aktualizované nastavenia a privilégia pre rolu "${input.role}"`,
    changes: {
      before: null,
      after: {
        role: input.role,
        maxBookingDurationMinutes: input.maxBookingDurationMinutes,
        bookingHorizonDays: input.bookingHorizonDays,
        discountEurPerHour: input.discountEurPerHour,
        cancellationDeadlineHours: input.cancellationDeadlineHours,
        isActive: input.isActive,
        canMakeRecurring: input.canMakeRecurring,
      }
    },
    metadata: { role: input.role }
  });

  revalidatePath("/dashboard/newbookings");
  revalidatePath("/dashboard/users-roles");
  return { success: true as const };
}

export type AdminUserDirectoryItem = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  cardNumber: string | null;
  role: BookingRole;
  createdAt: string;
  walletBalanceEur: number;
  bookingsCount: number;
  hasMultisport: boolean;
  discountTierId: string;
  emailVerified: boolean;
};

export async function fetchAdminUsersDirectoryAction(
  page = 1,
  query = "",
  roleFilter: "all" | BookingRole = "all"
) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie spravovať používateľov." };

  const pageSize = 15;
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeQuery = query.trim().slice(0, 100).replace(/[,%()]/g, " ");
  const from = (safePage - 1) * pageSize;
  const to = from + pageSize - 1;

  type DbUserRow = {
    id: string;
    name: string | null;
    email: string;
    phone: string | null;
    card_number: string | null;
    role: string;
    created_at: string;
    has_multisport?: boolean | null;
    discount_tier_id?: string | null;
    password_hash?: string | null;
    email_verified?: boolean | null;
  };

  const buildQuery = (withTier: boolean, withMultisport: boolean) => {
    let selectCols = "id, name, email, phone, card_number, role, created_at, password_hash, email_verified";
    if (withMultisport) selectCols += ", has_multisport";
    if (withTier) selectCols += ", discount_tier_id";

    let q = (context.db.from("booking_users") as any)
      .select(selectCols, { count: "exact" })
      .not("email", "ilike", "deleted_%@deleted.local")
      .neq("name", "[Zmazaný používateľ]");

    if (roleFilter !== "all" && ALLOWED_ROLES.includes(roleFilter)) {
      q = q.eq("role", roleFilter);
    }

    if (safeQuery) {
      const term = `%${safeQuery}%`;
      q = q.or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term},card_number.ilike.${term}`);
    }

    return q.order("name", { ascending: true }).range(from, to) as Promise<{
      data: DbUserRow[] | null;
      error: any;
      count: number | null;
    }>;
  };

  let { data: users, error, count } = await buildQuery(true, true);
  if (error && (error.message?.includes("discount_tier_id") || (error as any).code === "PGRST204")) {
    const retry = await buildQuery(false, true);
    users = retry.data;
    error = retry.error;
    count = retry.count;
  }
  if (error && error.message?.includes("has_multisport")) {
    const retry = await buildQuery(false, false);
    users = retry.data;
    error = retry.error;
    count = retry.count;
  }

  if (error) {
    console.error("fetchAdminUsersDirectoryAction failed:", error);
    return { success: false as const, error: "Používateľov sa nepodarilo načítať." };
  }

  const userList = users || [];
  const userIds = userList.map((u) => u.id);

  let walletMap = new Map<string, number>();
  let bookingCountMap = new Map<string, number>();

  if (userIds.length > 0) {
    const [{ data: walletsData }, { data: bookingsData }] = await Promise.all([
      context.db
        .from("wallets")
        .select("user_id, balance_eur")
        .in("user_id", userIds),
      context.db
        .from("bookings")
        .select("user_id")
        .in("user_id", userIds),
    ]);

    if (walletsData) {
      for (const w of walletsData) {
        walletMap.set(w.user_id, Number(w.balance_eur || 0));
      }
    }

    if (bookingsData) {
      for (const b of bookingsData) {
        if (b.user_id) {
          bookingCountMap.set(b.user_id, (bookingCountMap.get(b.user_id) || 0) + 1);
        }
      }
    }
  }

  const items: AdminUserDirectoryItem[] = userList.map((u) => ({
    id: u.id,
    name: u.name || "Bez mena",
    email: u.email,
    phone: u.phone || null,
    cardNumber: u.card_number || null,
    role: ALLOWED_ROLES.includes(u.role as BookingRole) ? (u.role as BookingRole) : "user",
    createdAt: u.created_at,
    walletBalanceEur: walletMap.get(u.id) ?? 0,
    bookingsCount: bookingCountMap.get(u.id) ?? 0,
    hasMultisport: Boolean((u as any).has_multisport),
    discountTierId: ((u as any).discount_tier_id as string) || "tier-base",
    emailVerified: (u as any).email_verified !== false && !isUserHashUnverified((u as any).password_hash),
  }));

  return {
    success: true as const,
    currentUserId: context.session.userId,
    page: safePage,
    pageSize,
    totalCount: count || 0,
    totalPages: Math.max(1, Math.ceil((count || 0) / pageSize)),
    users: items,
  };
}

/**
 * Server action: Export zoznamu používateľov do CSV formátu pre Excel (UTF-8 BOM)
 */
export async function exportAdminUsersCsvAction(
  query = "",
  roleFilter: "all" | BookingRole = "all"
) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie exportovať používateľov." };

  const safeQuery = query.trim().slice(0, 100).replace(/[,%()]/g, " ");

  const buildQuery = (withTier: boolean, withMultisport: boolean) => {
    let selectCols = "id, name, email, phone, card_number, role, created_at";
    if (withMultisport) selectCols += ", has_multisport";
    if (withTier) selectCols += ", discount_tier_id";

    let q = (context.db.from("booking_users") as any)
      .select(selectCols)
      .not("email", "ilike", "deleted_%@deleted.local")
      .neq("name", "[Zmazaný používateľ]");

    if (roleFilter !== "all" && ALLOWED_ROLES.includes(roleFilter)) {
      q = q.eq("role", roleFilter);
    }

    if (safeQuery) {
      const term = `%${safeQuery}%`;
      q = q.or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term},card_number.ilike.${term}`);
    }

    return q.order("name", { ascending: true }) as Promise<{
      data: any[] | null;
      error: any;
    }>;
  };

  let { data: users, error } = await buildQuery(true, true);
  if (error && (error.message?.includes("discount_tier_id") || (error as any).code === "PGRST204")) {
    const retry = await buildQuery(false, true);
    users = retry.data;
    error = retry.error;
  }
  if (error && error.message?.includes("has_multisport")) {
    const retry = await buildQuery(false, false);
    users = retry.data;
    error = retry.error;
  }

  if (error) {
    console.error("exportAdminUsersCsvAction failed:", error);
    return { success: false as const, error: "Používateľov sa nepodarilo načítať na export." };
  }

  const userList = users || [];
  const userIds = userList.map((u) => u.id);

  let walletMap = new Map<string, number>();
  let bookingCountMap = new Map<string, number>();

  if (userIds.length > 0) {
    const [{ data: walletsData }, { data: bookingsData }] = await Promise.all([
      context.db
        .from("wallets")
        .select("user_id, balance_eur")
        .in("user_id", userIds),
      context.db
        .from("bookings")
        .select("user_id")
        .in("user_id", userIds),
    ]);

    if (walletsData) {
      for (const w of walletsData) {
        walletMap.set(w.user_id, Number(w.balance_eur || 0));
      }
    }

    if (bookingsData) {
      for (const b of bookingsData) {
        if (b.user_id) {
          bookingCountMap.set(b.user_id, (bookingCountMap.get(b.user_id) || 0) + 1);
        }
      }
    }
  }

  const roleNameMap: Record<string, string> = {
    admin: "Administrator",
    trainer: "Trener",
    user: "Pouzivatel",
    ntc_team: "NTC Tim",
  };

  const removeDiacritics = (str: any): string => {
    if (str === null || str === undefined) return "";
    return String(str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ł/g, "l")
      .replace(/Ł/g, "L")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/€/g, "EUR");
  };

  const escapeCsv = (val: any): string => {
    if (val === null || val === undefined) return '""';
    const str = removeDiacritics(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const escapeCsvText = (val: any): string => {
    if (val === null || val === undefined || String(val).trim() === "") return '""';
    const clean = removeDiacritics(val).replace(/"/g, '""');
    // Format as ="..." so Excel treats it strictly as text without converting to scientific notation (4.219E+11)
    return `="${clean}"`;
  };

  const headers = [
    "ID pouzivatela",
    "Meno a priezvisko",
    "Email",
    "Telefon",
    "Cislo karty",
    "Rola",
    "Kod roly",
    "Zlavova kategoria",
    "MultiSport karta",
    "Zostatok kreditu (EUR)",
    "Pocet rezervacii",
    "Datum registracie"
  ];

  const lines = [headers.map(escapeCsv).join(";")];

  for (const u of userList) {
    const d = new Date(u.created_at);
    const regDate = `${d.toLocaleDateString("sk-SK")} ${d.toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" })}`;
    const roleCode = u.role || "user";
    const roleLabel = roleNameMap[roleCode] || roleCode;
    const balance = (walletMap.get(u.id) ?? 0).toFixed(2);
    const bookingsCount = bookingCountMap.get(u.id) ?? 0;
    const hasMs = u.has_multisport ? "Ano" : "Nie";
    const tier = formatDiscountTierLabel(u.discount_tier_id || "tier-base");

    lines.push([
      escapeCsv(u.id),
      escapeCsv(u.name || "Bez mena"),
      escapeCsv(u.email),
      escapeCsvText(u.phone),
      escapeCsvText(u.card_number),
      escapeCsv(roleLabel),
      escapeCsv(roleCode),
      escapeCsv(tier),
      escapeCsv(hasMs),
      escapeCsv(balance),
      escapeCsv(bookingsCount),
      escapeCsv(regDate),
    ].join(";"));
  }

  const csvContent = lines.join("\r\n");
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `pouzivatelia_export_${dateStr}.csv`;

  await logActivity({
    action: "user.export",
    category: "users",
    entityType: "user",
    description: `Exportovaný zoznam ${userList.length} používateľov do CSV pre Excel`,
    metadata: {
      exportedCount: userList.length,
      roleFilter,
      query: safeQuery || undefined,
    }
  });

  return {
    success: true as const,
    csvContent,
    fileName,
    totalExported: userList.length,
  };
}


export type AdminUserDetailData = {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    cardNumber: string | null;
    role: BookingRole;
    createdAt: string;
    walletBalanceEur: number;
    hasMultisport: boolean;
    discountTierId: string;
    emailVerified: boolean;
  };
  bookings: Array<{
    id: string;
    courtId: string;
    sport: string;
    startAt: string;
    endAt: string;
    status: string;
    priceEur: number;
    notes: string | null;
    createdAt: string;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amountEur: number;
    createdAt: string;
    metadata: Record<string, any> | null;
  }>;
};

export async function fetchAdminUserDetailAction(userId: string) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie zobraziť detail." };

  let { data: user, error: userError } = await context.db
    .from("booking_users")
    .select("id, name, email, phone, card_number, role, created_at, has_multisport, discount_tier_id, password_hash, email_verified")
    .eq("id", userId)
    .maybeSingle();

  if (userError && (userError.message?.includes("discount_tier_id") || (userError as any).code === "PGRST204")) {
    const fallback = await context.db
      .from("booking_users")
      .select("id, name, email, phone, card_number, role, created_at, has_multisport, password_hash, email_verified")
      .eq("id", userId)
      .maybeSingle();
    user = fallback.data ? { ...fallback.data, discount_tier_id: "tier-base" } : null;
    userError = fallback.error;
  }

  if (userError && userError.message?.includes("has_multisport")) {
    const fallback = await context.db
      .from("booking_users")
      .select("id, name, email, phone, card_number, role, created_at, password_hash, email_verified")
      .eq("id", userId)
      .maybeSingle();
    user = fallback.data ? { ...fallback.data, has_multisport: false, discount_tier_id: "tier-base" } : null;
    userError = fallback.error;
  }

  const [
    { data: wallet },
    { data: bookings },
    { data: txs },
  ] = await Promise.all([
    context.db
      .from("wallets")
      .select("balance_eur")
      .eq("user_id", userId)
      .maybeSingle(),
    context.db
      .from("bookings")
      .select("id, court_id, sport, start_at, end_at, status, price_eur, notes, created_at")
      .eq("user_id", userId)
      .order("start_at", { ascending: false })
      .limit(50),
    context.db
      .from("wallet_transactions")
      .select("id, type, amount_eur, created_at, metadata")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (userError || !user) {
    return { success: false as const, error: "Používateľ sa nenašiel." };
  }

  const detail: AdminUserDetailData = {
    user: {
      id: user.id,
      name: user.name || "Bez mena",
      email: user.email,
      phone: user.phone || null,
      cardNumber: user.card_number || null,
      role: ALLOWED_ROLES.includes(user.role as BookingRole) ? (user.role as BookingRole) : "user",
      createdAt: user.created_at,
      walletBalanceEur: wallet ? Number(wallet.balance_eur || 0) : 0,
      hasMultisport: Boolean((user as any).has_multisport),
      discountTierId: ((user as any).discount_tier_id as string) || "tier-base",
      emailVerified: (user as any).email_verified !== false && !isUserHashUnverified((user as any).password_hash),
    },
    bookings: (bookings || []).map((b) => ({
      id: b.id,
      courtId: b.court_id,
      sport: b.sport,
      startAt: b.start_at,
      endAt: b.end_at,
      status: b.status,
      priceEur: Number(b.price_eur || 0),
      notes: b.notes,
      createdAt: b.created_at,
    })),
    transactions: (txs || []).map((t) => ({
      id: t.id,
      type: t.type,
      amountEur: Number(t.amount_eur || 0),
      createdAt: t.created_at,
      metadata: t.metadata || null,
    })),
  };

  return { success: true as const, detail };
}

export type CreateAdminUserInput = {
  name: string;
  email: string;
  phone?: string;
  cardNumber?: string;
  role: BookingRole;
  password?: string;
  initialCreditEur?: number;
  hasMultisport?: boolean;
  discountTierId?: string;
};

export async function createBookingUserByAdminAction(input: CreateAdminUserInput) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie vytvárať používateľov." };

  if (!input.name?.trim() || !input.email?.trim()) {
    return { success: false as const, error: "Meno a email sú povinné údaje." };
  }

  const role: BookingRole = ALLOWED_ROLES.includes(input.role) ? input.role : "user";
  const cleanEmail = input.email.toLowerCase().trim();
  const cleanPhone = input.phone?.trim() ? normalizePhone(input.phone) : null;
  const cleanCard = input.cardNumber?.trim() ? input.cardNumber.trim().slice(0, 50) : null;
  const initialPassword = input.password?.trim() || "0000";

  const passwordBounds = validateNewPasswordBounds(initialPassword, 4);
  if (!passwordBounds.valid) {
    if (passwordBounds.reason === "too_short" || passwordBounds.reason === "empty") {
      return { success: false as const, error: "Heslo musí mať aspoň 4 znaky." };
    }
    return { success: false as const, error: passwordBounds.error };
  }

  // Check email conflict
  const { data: existingUser } = await context.db
    .from("booking_users")
    .select("id")
    .eq("email", cleanEmail)
    .maybeSingle();

  if (existingUser) {
    return { success: false as const, error: "Používateľ s týmto emailom už existuje." };
  }

  let passwordHash: string;
  try {
    passwordHash = await hashPassword(initialPassword);
  } catch (hashErr) {
    if (hashErr instanceof CryptoInternalError) {
      logAdminCryptoInternalFailure("createBookingUserByAdminAction.hashPassword", hashErr);
      return { success: false as const, error: "Používateľa sa nepodarilo vytvoriť." };
    }
    throw hashErr;
  }

  let user: any = null;
  let insertError: any = null;

  const tierValidation = normalizeAndValidateDiscountTierId(input.discountTierId);
  if (!tierValidation.valid) {
    return { success: false as const, error: tierValidation.error };
  }

  const insertPayload = {
    name: input.name.trim(),
    email: cleanEmail,
    phone: cleanPhone,
    card_number: cleanCard,
    role,
    password_hash: passwordHash,
    has_multisport: Boolean(input.hasMultisport),
    discount_tier_id: tierValidation.tierId,
    email_verified: true,
  };

  const firstAttempt = await context.db
    .from("booking_users")
    .insert(insertPayload)
    .select("id, name, email, phone, card_number, role, created_at")
    .single();

  if (firstAttempt.error && (firstAttempt.error.message?.includes("discount_tier_id") || (firstAttempt.error as any).code === "PGRST204")) {
    const { discount_tier_id, ...insertPayloadWithoutTier } = insertPayload;
    const retryAttempt = await context.db
      .from("booking_users")
      .insert(insertPayloadWithoutTier)
      .select("id, name, email, phone, card_number, role, created_at")
      .single();
    if (retryAttempt.error && retryAttempt.error.message?.includes("has_multisport")) {
      const { has_multisport, ...insertPayloadMinimal } = insertPayloadWithoutTier;
      const minimalAttempt = await context.db
        .from("booking_users")
        .insert(insertPayloadMinimal)
        .select("id, name, email, phone, card_number, role, created_at")
        .single();
      user = minimalAttempt.data;
      insertError = minimalAttempt.error;
    } else {
      user = retryAttempt.data;
      insertError = retryAttempt.error;
    }
  } else if (firstAttempt.error && firstAttempt.error.message?.includes("has_multisport")) {
    const { has_multisport, ...insertPayloadWithoutMultisport } = insertPayload;
    const retryAttempt = await context.db
      .from("booking_users")
      .insert(insertPayloadWithoutMultisport)
      .select("id, name, email, phone, card_number, role, created_at")
      .single();
    user = retryAttempt.data;
    insertError = retryAttempt.error;
  } else {
    user = firstAttempt.data;
    insertError = firstAttempt.error;
  }

  if (insertError || !user) {
    console.error("createBookingUserByAdminAction failed:", insertError?.message || "insert_failed");
    return { success: false as const, error: "Používateľa sa nepodarilo vytvoriť." };
  }

  const initialCredit = (role === "admin" || role === "ntc_team")
    ? 0
    : Math.max(0, Number(input.initialCreditEur || 0));

  // Initialize wallet
  const { data: wallet } = await context.db
    .from("wallets")
    .insert({
      tenant_id: TENANT_ID,
      user_id: user.id,
      balance_eur: initialCredit,
    })
    .select("id")
    .maybeSingle();

  // If initial credit assigned, log transaction
  if (initialCredit > 0 && wallet) {
    await context.db.from("wallet_transactions").insert({
      wallet_id: wallet.id,
      user_id: user.id,
      type: "manual_adjustment",
      amount_eur: initialCredit,
      metadata: { admin_id: context.session.userId, action: "initial_credit_on_creation" },
    });
  }

  await logActivity({
    action: "user.create",
    category: "users",
    entityType: "user",
    entityId: user.id,
    entityName: user.name,
    description: `Vytvorený nový používateľ "${user.name}" (${user.email}, rola: ${user.role})`,
    changes: {
      before: null,
      after: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        cardNumber: user.card_number,
        hasMultisport: Boolean(input.hasMultisport),
        initialCredit,
      }
    },
    metadata: { userId: user.id, email: user.email, role: user.role }
  });

  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/newbookings");

  return {
    success: true as const,
    user: {
      ...user,
      walletBalanceEur: initialCredit,
      bookingsCount: 0,
      hasMultisport: Boolean(input.hasMultisport),
    },
  };
}

export async function updateBookingUserCardAction(userId: string, cardNumber: string | null) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie upravovať kartu." };

  const cleanCard = cardNumber && cardNumber.trim().length > 0 ? cardNumber.trim().slice(0, 50) : null;

  const { data: user, error } = await context.db
    .from("booking_users")
    .update({ card_number: cleanCard, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select("id, card_number")
    .maybeSingle();

  if (error || !user) {
    console.error("updateBookingUserCardAction error:", error);
    return { success: false as const, error: "Kartu sa nepodarilo aktualizovať." };
  }

  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/newbookings");
  return { success: true as const, cardNumber: user.card_number };
}

export type UpdateAdminUserProfileInput = {
  name: string;
  email: string;
  phone?: string | null;
  role?: BookingRole;
  cardNumber?: string | null;
  hasMultisport?: boolean;
  discountTierId?: string;
};

export async function updateBookingUserProfileByAdminAction(userId: string, data: UpdateAdminUserProfileInput) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie upravovať používateľa." };

  if (!data.name?.trim() || !data.email?.trim()) {
    return { success: false as const, error: "Meno a email sú povinné údaje." };
  }

  const cleanEmail = data.email.toLowerCase().trim();
  const cleanPhone = data.phone ? normalizePhone(data.phone) : null;
  const cleanCard = data.cardNumber && data.cardNumber.trim().length > 0 ? data.cardNumber.trim().slice(0, 50) : null;

  // Check email conflict with other users
  const { data: conflictEmail } = await context.db
    .from("booking_users")
    .select("id")
    .eq("email", cleanEmail)
    .neq("id", userId)
    .maybeSingle();

  if (conflictEmail) {
    return { success: false as const, error: "Iný používateľ s týmto emailom už existuje." };
  }

  // Prevent admin from removing their own admin role
  let role = data.role;
  if (userId === context.session.userId && role && role !== "admin") {
    role = "admin";
  }

  const updateData: any = {
    name: data.name.trim(),
    email: cleanEmail,
    phone: cleanPhone,
    card_number: cleanCard,
    updated_at: new Date().toISOString(),
    has_multisport: Boolean(data.hasMultisport),
  };
  if (data.discountTierId !== undefined) {
    const tierValidation = normalizeAndValidateDiscountTierId(data.discountTierId);
    if (!tierValidation.valid) {
      return { success: false as const, error: tierValidation.error };
    }
    updateData.discount_tier_id = tierValidation.tierId;
  }
  if (role && ALLOWED_ROLES.includes(role)) {
    updateData.role = role;
  }

  let updateResult = await context.db
    .from("booking_users")
    .update(updateData)
    .eq("id", userId)
    .select("id, name, email, phone, card_number, role")
    .maybeSingle();

  if (updateResult.error && (updateResult.error.message?.includes("discount_tier_id") || (updateResult.error as any).code === "PGRST204")) {
    const { discount_tier_id, ...updateWithoutTier } = updateData;
    updateResult = await context.db
      .from("booking_users")
      .update(updateWithoutTier)
      .eq("id", userId)
      .select("id, name, email, phone, card_number, role")
      .maybeSingle();
    if (updateResult.error && updateResult.error.message?.includes("has_multisport")) {
      const { has_multisport, ...updateMinimal } = updateWithoutTier;
      updateResult = await context.db
        .from("booking_users")
        .update(updateMinimal)
        .eq("id", userId)
        .select("id, name, email, phone, card_number, role")
        .maybeSingle();
    }
  } else if (updateResult.error && updateResult.error.message?.includes("has_multisport")) {
    const { has_multisport, ...updateWithoutMultisport } = updateData;
    updateResult = await context.db
      .from("booking_users")
      .update(updateWithoutMultisport)
      .eq("id", userId)
      .select("id, name, email, phone, card_number, role")
      .maybeSingle();
  }

  if (updateResult.error || !updateResult.data) {
    console.error("updateBookingUserProfileByAdminAction failed:", updateResult.error);
    return { success: false as const, error: "Profil sa nepodarilo aktualizovať." };
  }

  await logActivity({
    action: "user.update",
    category: "users",
    entityType: "user",
    entityId: userId,
    entityName: updateResult.data.name,
    description: `Upravený profil používateľa "${updateResult.data.name}" (${updateResult.data.email})`,
    changes: {
      before: null,
      after: updateResult.data,
    },
    metadata: { userId, updatedFields: Object.keys(data) }
  });

  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/newbookings");

  return { success: true as const, user: updateResult.data };
}

export async function deleteBookingUserByAdminAction(
  targetUserId: string,
  adminPassword: string
) {
  const session = await getSession();
  if (!session) {
    return { success: false as const, error: "Nemáte oprávnenie spravovať používateľov." };
  }

  const db = getCoreServiceDb();
  const { data: actor, error: actorError } = await db
    .from("booking_users")
    .select("id, role, password_hash")
    .eq("id", session.userId)
    .maybeSingle();

  if (actorError || !actor || actor.role !== "admin") {
    return { success: false as const, error: "Nemáte oprávnenie mazať používateľov." };
  }

  if (actor.id === targetUserId) {
    return { success: false as const, error: "Nemôžete zmazať vlastný administrátorský účet." };
  }

  if (!adminPassword || typeof adminPassword !== "string" || !adminPassword.trim()) {
    return { success: false as const, error: "Pre zmazanie používateľa musíte zadať vaše prihlasovacie heslo." };
  }

  const rawActorHash = stripUnverifiedPrefix(actor.password_hash);
  let isPasswordValid = false;
  try {
    isPasswordValid = await verifyPassword(adminPassword, rawActorHash);
  } catch (verifyErr) {
    if (verifyErr instanceof CryptoInternalError) {
      logAdminCryptoInternalFailure("deleteBookingUserByAdminAction.verifyPassword", verifyErr);
      return { success: false as const, error: "Overenie administrátorského hesla zlyhalo. Skúste to znova." };
    }
    throw verifyErr;
  }

  if (!isPasswordValid) {
    return { success: false as const, error: "Nesprávne administrátorské heslo." };
  }

  // Check target user exists (including password_version for soft-delete CAS fallback)
  const { data: targetUser, error: targetError } = await db
    .from("booking_users")
    .select("id, name, email, password_version")
    .eq("id", targetUserId)
    .maybeSingle();

  if (targetError || !targetUser) {
    return { success: false as const, error: "Používateľ nebol nájdený." };
  }

  // 1. Delete user's bookings (always succeeds)
  try {
    await db.from("bookings").delete().eq("user_id", targetUserId);
  } catch (err) {
    console.warn("Could not delete user bookings:", err);
  }

  // 2. Try hard deletion first
  let hardDeleteSuccess = false;
  try {
    // Delete payments
    await db.from("payments").delete().eq("user_id", targetUserId);

    // Delete wallets (succeeds if no append-only transactions exist)
    await db.from("wallets").delete().eq("user_id", targetUserId);

    // Delete user from booking_users
    const { error: userDeleteError } = await db
      .from("booking_users")
      .delete()
      .eq("id", targetUserId);

    if (!userDeleteError) {
      hardDeleteSuccess = true;
    }
  } catch (err) {
    console.warn("Hard delete attempt failed, archiving user instead:", err);
  }

  // 3. Fallback: if database constraints (e.g. accounting ledger on wallet_transactions) prevent hard deletion,
  // perform atomic CAS soft-delete incrementing password_version to invalidate any outstanding reset/verification tokens.
  if (!hardDeleteSuccess) {
    const versionStep = computeNextPasswordVersion((targetUser as any).password_version);
    if (!versionStep) {
      console.error("Failed to archive user: missing or non-incrementable password_version");
      return { success: false as const, error: "Používateľa sa nepodarilo odstrániť." };
    }

    // Zero out wallet balance
    try {
      await db.from("wallets").update({ balance_eur: 0 }).eq("user_id", targetUserId);
    } catch (err) {
      console.warn("Could not zero out wallet balance:", err);
    }

    // Free up email, phone, card_number and invalidate credentials + increment password_version via CAS
    const cleanDeletedEmail = `deleted_${targetUserId}@deleted.local`;
    const { data: archivedRow, error: archiveError } = await db
      .from("booking_users")
      .update({
        name: "[Zmazaný používateľ]",
        email: cleanDeletedEmail,
        phone: null,
        card_number: null,
        password_hash: "deleted_" + crypto.randomUUID(),
        password_version: versionStep.nextVersion,
        updated_at: new Date().toISOString(),
      } as any)
      .eq("id", targetUserId)
      .eq("password_version", versionStep.currentVersion)
      .select("id, password_version")
      .maybeSingle();

    if (archiveError) {
      console.error("Failed to delete/archive user:", archiveError.message || "db_error");
      return { success: false as const, error: "Používateľa sa nepodarilo odstrániť: " + archiveError.message };
    }

    if (!archivedRow) {
      return {
        success: false as const,
        error: "Účet používateľa bol medzičasom zmenený inou operáciou. Obnovte zoznam a skúste to znova.",
      };
    }
  }

  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/newbookings");

  await logActivity({
    action: "user.delete",
    category: "users",
    entityType: "user",
    entityId: targetUserId,
    entityName: targetUser.name,
    description: `Odstránený používateľ "${targetUser.name}" (${targetUser.email})`,
    changes: {
      before: { id: targetUserId, name: targetUser.name, email: targetUser.email },
      after: null,
    },
    metadata: { targetUserId, targetEmail: targetUser.email, hardDeleted: hardDeleteSuccess },
    level: "warning",
  });

  return { success: true as const };
}

export async function verifyBookingUserByAdminAction(targetUserId: string) {
  const context = await requireCurrentAdmin();
  if (!context) return { success: false as const, error: "Nemáte oprávnenie spravovať používateľov." };

  const { data: user, error: userError } = await context.db
    .from("booking_users")
    .select("id, name, email, password_hash, password_version")
    .eq("id", targetUserId)
    .maybeSingle();

  if (userError || !user) {
    return { success: false as const, error: "Používateľ nebol nájdený." };
  }

  if (!isUserHashUnverified(user.password_hash) && (user as any).email_verified !== false) {
    return { success: true as const, message: `Účet používateľa "${user.name}" je už aktivovaný.` };
  }

  const versionStep = computeNextPasswordVersion((user as any).password_version);
  if (!versionStep) {
    console.error("verifyBookingUserByAdminAction error: missing or non-incrementable password_version");
    return { success: false as const, error: "Nepodarilo sa aktivovať účet: neplatná verzia credentialu." };
  }

  const rawHash = stripUnverifiedPrefix(user.password_hash);
  const parsedInner = parseInnerCredential(rawHash);
  if (parsedInner.kind === "invalid") {
    console.error("verifyBookingUserByAdminAction error: invalid inner credential");
    return { success: false as const, error: "Nepodarilo sa aktivovať účet: neplatný formát uloženého hesla." };
  }

  let { data: updatedRow, error: updateError } = await context.db
    .from("booking_users")
    .update({
      password_hash: rawHash,
      password_version: versionStep.nextVersion,
      email_verified: true,
      email_verified_at: new Date().toISOString(),
    } as any)
    .eq("id", targetUserId)
    .eq("password_version", versionStep.currentVersion)
    .select("id, password_version")
    .maybeSingle();

  if (
    updateError &&
    !updateError.message?.includes("password_version") &&
    (updateError.message?.includes("email_verified") || (updateError as any).code === "PGRST204")
  ) {
    const fallback = await context.db
      .from("booking_users")
      .update({
        password_hash: rawHash,
        password_version: versionStep.nextVersion,
      } as any)
      .eq("id", targetUserId)
      .eq("password_version", versionStep.currentVersion)
      .select("id, password_version")
      .maybeSingle();
    updatedRow = fallback.data;
    updateError = fallback.error;
  }

  if (updateError) {
    return { success: false as const, error: "Nepodarilo sa aktivovať účet: " + updateError.message };
  }

  if (!updatedRow) {
    return {
      success: false as const,
      error: "Účet používateľa bol medzičasom zmenený inou operáciou. Obnovte stránku a skúste to znova.",
    };
  }

  await logActivity({
    action: "auth.email_verified_by_admin",
    category: "users",
    entityType: "user",
    entityId: targetUserId,
    entityName: user.name,
    description: `Administrátor manuálne overil a aktivoval účet "${user.name}" (${user.email})`,
    actor: {
      id: context.session.userId,
      name: context.session.name,
      email: context.session.email,
      role: "admin",
    },
    metadata: { targetUserId, email: user.email },
    level: "info",
  });

  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/newbookings");

  return { success: true as const, message: `Účet používateľa "${user.name}" bol úspešne aktivovaný.` };
}
