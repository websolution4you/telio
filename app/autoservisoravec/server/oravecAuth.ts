import crypto from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

export const ORAVEC_COOKIE_NAME = "oravec_dashboard_session";
export const ORAVEC_COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // 400 days (browser max)

export function getConfiguredPin(): string | null {
  const raw = process.env.ORAVEC_DASHBOARD_PIN?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function isLiveCartesiaConfigured(): boolean {
  return Boolean(
    process.env.CARTESIA_ORAVEC_API_KEY?.trim() &&
      process.env.CARTESIA_ORAVEC_AGENT_ID?.trim()
  );
}

export function hasAnyCartesiaEnv(): boolean {
  return Boolean(
    process.env.CARTESIA_ORAVEC_API_KEY?.trim() ||
      process.env.CARTESIA_ORAVEC_AGENT_ID?.trim()
  );
}

function getOravecJwtSecret(): Uint8Array {
  const secretSeed =
    process.env.ORAVEC_SESSION_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    "";
  const pinSeed = getConfiguredPin() ?? "";

  if (!secretSeed && !pinSeed) {
    throw new Error("ORAVEC_AUTH_CONFIG_ERROR: Missing ORAVEC_SESSION_SECRET / ORAVEC_DASHBOARD_PIN.");
  }

  const keyBytes = crypto
    .createHash("sha256")
    .update(`oravec-session-v1:${secretSeed}:${pinSeed}`)
    .digest();

  return new Uint8Array(keyBytes);
}

function getPinFingerprint(pin: string): string {
  return crypto
    .createHash("sha256")
    .update(`oravec-pin-fp-v1:${pin}`)
    .digest("hex")
    .slice(0, 16);
}

export function verifyPinConstantTime(inputPin: string): boolean {
  const configured = getConfiguredPin();
  if (!configured) return false;

  const a = crypto.createHash("sha256").update(inputPin.trim()).digest();
  const b = crypto.createHash("sha256").update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function createOravecSessionToken(): Promise<string> {
  const configured = getConfiguredPin();
  if (!configured) {
    throw new Error("Cannot issue Oravec session token without ORAVEC_DASHBOARD_PIN.");
  }

  const secret = getOravecJwtSecret();
  const pinFp = getPinFingerprint(configured);

  return new SignJWT({
    scope: "autoservis_oravec",
    pinFp,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("400d")
    .sign(secret);
}

export async function verifyOravecSessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const configured = getConfiguredPin();
  if (!configured) return false;

  try {
    const secret = getOravecJwtSecret();
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });

    if (payload.scope !== "autoservis_oravec") return false;
    if (typeof payload.pinFp !== "string") return false;

    return payload.pinFp === getPinFingerprint(configured);
  } catch {
    return false;
  }
}

export async function isOravecRequestAuthenticated(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ORAVEC_COOKIE_NAME)?.value;
    return await verifyOravecSessionToken(token);
  } catch {
    return false;
  }
}

export function buildSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: ORAVEC_COOKIE_MAX_AGE,
    path: "/",
  };
}
