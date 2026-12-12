import { SignJWT, jwtVerify } from "jose";
import {
  createSession,
  getJwtSecretKey,
  type BookingUser,
} from "@/lib/auth/bookingAuth";
import {
  isUserHashUnverified,
  parseStoredOrTokenPasswordVersion,
} from "@/lib/auth/passwordHash";
import { getCoreDb, getCoreServiceDb } from "@/lib/server/supabase";
import { walletEnabledForUser } from "@/lib/server/wallet";

const TENANT_ID =
  process.env.NEXT_PUBLIC_TENANT_ID || "595cbb6c-1019-41ae-b1c2-a60c13c8dcdf";

export const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

const ALLOWED_MOBILE_PATHS = new Set<string>([
  "/newbookings",
  "/dashboard/newbookings",
  "/dashboard/transactions",
  "/dashboard/users",
  "/dashboard/pricing",
  "/dashboard/admin-transactions",
  "/dashboard/users-roles",
  "/dashboard/audit-logs",
  "/ntcrezervacie_privacy",
]);

const consumedTicketStore: Map<string, number> =
  (globalThis as Record<string, unknown>).__ntcConsumedMobileTickets instanceof Map
    ? ((globalThis as Record<string, unknown>).__ntcConsumedMobileTickets as Map<string, number>)
    : (((globalThis as Record<string, unknown>).__ntcConsumedMobileTickets = new Map<
        string,
        number
      >()) as Map<string, number>);

function pruneConsumedTickets(nowMs: number): void {
  for (const [jti, expiresAtMs] of consumedTicketStore.entries()) {
    if (expiresAtMs <= nowMs) {
      consumedTicketStore.delete(jti);
    }
  }
}

export type VerifiedDbUserResult = {
  bookingUser: BookingUser;
  passwordVersion: number;
  passwordHash: string;
};

export async function fetchVerifiedDbUserById(
  userId: string
): Promise<VerifiedDbUserResult | null> {
  if (typeof userId !== "string" || !userId.trim()) {
    return null;
  }

  const db = getCoreDb();
  let { data: user, error: dbError } = await (db.from("booking_users") as any)
    .select(
      "id, name, email, password_hash, password_version, card_number, phone, role, has_multisport, discount_tier_id"
    )
    .eq("id", userId)
    .maybeSingle();

  if (
    dbError &&
    !dbError.message?.includes("password_version") &&
    (dbError.message?.includes("has_multisport") ||
      dbError.message?.includes("discount_tier_id") ||
      (dbError as { code?: string }).code === "PGRST204")
  ) {
    const fallback = await (db.from("booking_users") as any)
      .select("id, name, email, password_hash, password_version, card_number, phone, role")
      .eq("id", userId)
      .maybeSingle();
    user = fallback.data
      ? { ...fallback.data, has_multisport: false, discount_tier_id: "tier-base" }
      : null;
    dbError = fallback.error;
  }

  if (dbError || !user) {
    return null;
  }

  if (
    isUserHashUnverified(user.password_hash) ||
    (user as { email_verified?: boolean }).email_verified === false
  ) {
    return null;
  }

  const passwordVersion = parseStoredOrTokenPasswordVersion(user.password_version);
  if (passwordVersion === null) {
    return null;
  }

  const bookingUser: BookingUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    cardNumber: user.card_number || undefined,
    phone: user.phone || undefined,
    role: user.role || "user",
    hasMultisport: Boolean(user.has_multisport),
    discountTierId: user.discount_tier_id || "tier-base",
  };

  return {
    bookingUser,
    passwordVersion,
    passwordHash: String(user.password_hash || ""),
  };
}

export async function createMobileBearerToken(
  user: BookingUser,
  passwordVersion: number
): Promise<string> {
  const secretKey = getJwtSecretKey();
  const validatedVersion = parseStoredOrTokenPasswordVersion(passwordVersion);
  if (!user.id || !user.email || validatedVersion === null) {
    throw new Error("Invalid parameters for mobile bearer token.");
  }

  return await new SignJWT({
    purpose: "mobile_app_session",
    userId: user.id,
    email: user.email.trim().toLowerCase(),
    role: user.role || "user",
    passwordVersion: validatedVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey);
}

export async function verifyMobileBearerToken(request: Request): Promise<{
  user: BookingUser;
  passwordVersion: number;
  passwordHash: string;
} | null> {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    return null;
  }

  try {
    const secretKey = getJwtSecretKey();
    const verified = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
    });
    const payload = verified.payload as Record<string, unknown>;

    if (payload.purpose !== "mobile_app_session") {
      return null;
    }

    const tokenPasswordVersion = parseStoredOrTokenPasswordVersion(payload.passwordVersion);
    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.email !== "string" ||
      !payload.email ||
      tokenPasswordVersion === null ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    const dbUser = await fetchVerifiedDbUserById(payload.userId);
    if (!dbUser) {
      return null;
    }

    if (
      dbUser.passwordVersion !== tokenPasswordVersion ||
      dbUser.bookingUser.email.trim().toLowerCase() !== payload.email.trim().toLowerCase()
    ) {
      return null;
    }

    return {
      user: dbUser.bookingUser,
      passwordVersion: dbUser.passwordVersion,
      passwordHash: dbUser.passwordHash,
    };
  } catch {
    return null;
  }
}

export async function createWebViewExchangeTicket(
  user: BookingUser,
  passwordVersion: number
): Promise<string> {
  const secretKey = getJwtSecretKey();
  const validatedVersion = parseStoredOrTokenPasswordVersion(passwordVersion);
  if (!user.id || !user.email || validatedVersion === null) {
    throw new Error("Invalid parameters for WebView exchange ticket.");
  }

  return await new SignJWT({
    purpose: "mobile_webview_ticket",
    userId: user.id,
    email: user.email.trim().toLowerCase(),
    passwordVersion: validatedVersion,
    jti: crypto.randomUUID(),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30s")
    .sign(secretKey);
}

export async function consumeWebViewExchangeTicket(
  ticket: string
): Promise<{ sessionToken: string; user: BookingUser } | null> {
  if (typeof ticket !== "string" || !ticket.trim() || ticket.length > 4096) {
    return null;
  }

  try {
    const secretKey = getJwtSecretKey();
    const verified = await jwtVerify(ticket.trim(), secretKey, {
      algorithms: ["HS256"],
    });
    const payload = verified.payload as Record<string, unknown>;

    if (payload.purpose !== "mobile_webview_ticket") {
      return null;
    }

    const tokenPasswordVersion = parseStoredOrTokenPasswordVersion(payload.passwordVersion);
    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.email !== "string" ||
      !payload.email ||
      typeof payload.jti !== "string" ||
      !payload.jti ||
      tokenPasswordVersion === null ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    const nowMs = Date.now();
    pruneConsumedTickets(nowMs);
    if (consumedTicketStore.has(payload.jti)) {
      return null;
    }
    consumedTicketStore.set(payload.jti, nowMs + 60_000);

    const dbUser = await fetchVerifiedDbUserById(payload.userId);
    if (!dbUser) {
      return null;
    }

    if (
      dbUser.passwordVersion !== tokenPasswordVersion ||
      dbUser.bookingUser.email.trim().toLowerCase() !== payload.email.trim().toLowerCase()
    ) {
      return null;
    }

    const sessionToken = await createSession(dbUser.bookingUser);
    return { sessionToken, user: dbUser.bookingUser };
  } catch {
    return null;
  }
}

export function sanitizeMobileTargetPath(rawPath: unknown): string {
  if (typeof rawPath !== "string") {
    return "/newbookings";
  }
  const trimmed = rawPath.trim();
  if (ALLOWED_MOBILE_PATHS.has(trimmed)) {
    return trimmed;
  }
  return "/newbookings";
}

export async function fetchLiveWalletBalance(
  user: BookingUser
): Promise<{ enabled: boolean; balanceEur: number | null }> {
  if (user.role === "admin" || user.role === "ntc_team") {
    return { enabled: false, balanceEur: null };
  }
  if (!walletEnabledForUser(user.id)) {
    return { enabled: false, balanceEur: null };
  }

  try {
    const db = getCoreServiceDb();
    const { data, error } = await db.rpc("wallet_get_balance", {
      p_tenant_id: TENANT_ID,
      p_user_id: user.id,
    });
    if (error) {
      console.error("fetchLiveWalletBalance error:", error);
      return { enabled: true, balanceEur: 0 };
    }
    const balanceEur = data?.[0] ? Number(data[0].balance_eur) : 0;
    return {
      enabled: true,
      balanceEur: Number.isFinite(balanceEur) ? balanceEur : 0,
    };
  } catch (err) {
    console.error("fetchLiveWalletBalance exception:", err);
    return { enabled: true, balanceEur: 0 };
  }
}
