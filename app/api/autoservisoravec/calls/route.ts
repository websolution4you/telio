import { NextResponse } from "next/server";
import {
  ORAVEC_SAMPLE_CALLS,
  ORAVEC_SAMPLE_PERIODS,
  ORAVEC_SAMPLE_PLAN,
} from "@/app/autoservisoravec/mockData";
import { loadOravecDashboardData } from "@/app/autoservisoravec/server/cartesiaOravec";
import {
  ORAVEC_COOKIE_NAME,
  buildSessionCookieOptions,
  createOravecSessionToken,
  getConfiguredPin,
  hasAnyCartesiaEnv,
  isLiveCartesiaConfigured,
  isOravecRequestAuthenticated,
} from "@/app/autoservisoravec/server/oravecAuth";
import type { OravecDashboardResponse } from "@/app/autoservisoravec/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const periodParam = url.searchParams.get("period");
  const isManualRefresh = url.searchParams.get("refresh") === "1";

  const configuredPin = getConfiguredPin();
  const liveReady = isLiveCartesiaConfigured();

  // Fail closed if Cartesia env is present without PIN protection
  if (hasAnyCartesiaEnv() && !configuredPin) {
    return NextResponse.json(
      { success: false, error: "Chýba nastavenie ORAVEC_DASHBOARD_PIN na serveri." },
      { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  let isAuthenticated = false;
  if (configuredPin) {
    isAuthenticated = await isOravecRequestAuthenticated();
    if (!isAuthenticated) {
      return NextResponse.json(
        { success: false, error: "Pre prístup k hovorom zadajte prístupový PIN kód." },
        { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  if (liveReady) {
    try {
      const payload = await loadOravecDashboardData(periodParam, isManualRefresh);
      const res = NextResponse.json(payload, {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });

      // Sliding 400-day session renewal on every authenticated API request
      if (configuredPin && isAuthenticated) {
        const refreshedToken = await createOravecSessionToken();
        res.cookies.set(ORAVEC_COOKIE_NAME, refreshedToken, buildSessionCookieOptions());
      }

      return res;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Nepodarilo sa načítať dáta hovorov.";
      return NextResponse.json(
        { success: false, error: message },
        { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  // Local preview fallback before Cartesia env vars are added
  const usedSeconds = ORAVEC_SAMPLE_CALLS.reduce((acc, call) => acc + call.durationSec, 0);
  const samplePayload: OravecDashboardResponse = {
    success: true,
    isSampleData: true,
    updatedAt: new Date().toISOString(),
    plan: {
      ...ORAVEC_SAMPLE_PLAN,
      usedSeconds,
    },
    availablePeriods: ORAVEC_SAMPLE_PERIODS,
    calls: ORAVEC_SAMPLE_CALLS,
  };

  const res = NextResponse.json(samplePayload, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });

  if (configuredPin && isAuthenticated) {
    const refreshedToken = await createOravecSessionToken();
    res.cookies.set(ORAVEC_COOKIE_NAME, refreshedToken, buildSessionCookieOptions());
  }

  return res;
}
