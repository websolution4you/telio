import { NextResponse } from "next/server";
import {
  ORAVEC_COOKIE_NAME,
  buildSessionCookieOptions,
  createOravecSessionToken,
  getConfiguredPin,
  verifyPinConstantTime,
} from "@/app/autoservisoravec/server/oravecAuth";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const failedAttempts = new Map<string, AttemptRecord>();

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkRateLimit(ip: string): { blocked: boolean; retryMinutes: number } {
  const now = Date.now();
  const rec = failedAttempts.get(ip);
  if (!rec) return { blocked: false, retryMinutes: 0 };

  if (now > rec.resetAt) {
    failedAttempts.delete(ip);
    return { blocked: false, retryMinutes: 0 };
  }

  if (rec.count >= MAX_ATTEMPTS) {
    const retryMinutes = Math.max(1, Math.ceil((rec.resetAt - now) / 60000));
    return { blocked: true, retryMinutes };
  }

  return { blocked: false, retryMinutes: 0 };
}

function recordFailure(ip: string): void {
  const now = Date.now();
  const existing = failedAttempts.get(ip);
  if (!existing || now > existing.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export async function POST(req: Request) {
  if (!getConfiguredPin()) {
    return NextResponse.json(
      { success: false, error: "Prístupový PIN kód nie je na serveri nastavený." },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  const limitState = checkRateLimit(ip);
  if (limitState.blocked) {
    return NextResponse.json(
      {
        success: false,
        error: `Príliš veľa neúspešných pokusov. Skúste to znova o ${limitState.retryMinutes} min.`,
      },
      { status: 429 }
    );
  }

  let pin = "";
  try {
    const body = (await req.json()) as { pin?: unknown };
    if (typeof body?.pin === "string") {
      pin = body.pin.trim();
    }
  } catch {
    return NextResponse.json(
      { success: false, error: "Neplatná požiadavka." },
      { status: 400 }
    );
  }

  if (!/^\d{4}$/.test(pin)) {
    return NextResponse.json(
      { success: false, error: "Zadajte prosím 4-miestny PIN kód." },
      { status: 400 }
    );
  }

  if (!verifyPinConstantTime(pin)) {
    recordFailure(ip);
    await new Promise((resolve) => setTimeout(resolve, 450));
    return NextResponse.json(
      { success: false, error: "Nesprávny PIN kód." },
      { status: 401 }
    );
  }

  failedAttempts.delete(ip);
  const token = await createOravecSessionToken();
  const res = NextResponse.json({ success: true });
  res.cookies.set(ORAVEC_COOKIE_NAME, token, buildSessionCookieOptions());
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(ORAVEC_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return res;
}
