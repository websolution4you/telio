import type { Metadata } from "next";
import { Josefin_Sans } from "next/font/google";
import AutoservisOravecDashboard from "./AutoservisOravecDashboard";
import OravecPinGate from "./OravecPinGate";
import {
  ORAVEC_SAMPLE_CALLS,
  ORAVEC_SAMPLE_PERIODS,
  ORAVEC_SAMPLE_PLAN,
} from "./mockData";
import { loadOravecDashboardData } from "./server/cartesiaOravec";
import {
  getConfiguredPin,
  hasAnyCartesiaEnv,
  isLiveCartesiaConfigured,
  isOravecRequestAuthenticated,
} from "./server/oravecAuth";
import type { OravecDashboardResponse } from "./types";

export const dynamic = "force-dynamic";

const josefinSans = Josefin_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
  variable: "--font-josefin-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Autoservis Oravec — Prehľad hovorov hlasového asistenta",
  description:
    "Prehľad hovorov vybavených hlasovým asistentom mimo otváracích hodín pre Autoservis Oravec s.r.o.",
  robots: { index: false, follow: false, noarchive: true },
};

export default async function AutoservisOravecPage() {
  const configuredPin = getConfiguredPin();
  const liveReady = isLiveCartesiaConfigured();

  // Fail closed if Cartesia env vars are present without PIN protection
  if (hasAnyCartesiaEnv() && !configuredPin) {
    return (
      <OravecPinGate
        headingFontVariableClass={josefinSans.variable}
        configError="Pre spustenie prehľadu nastavte na serveri premennú ORAVEC_DASHBOARD_PIN."
      />
    );
  }

  if (configuredPin) {
    const authenticated = await isOravecRequestAuthenticated();
    if (!authenticated) {
      return <OravecPinGate headingFontVariableClass={josefinSans.variable} />;
    }
  }

  let initialData: OravecDashboardResponse;

  if (liveReady) {
    try {
      initialData = await loadOravecDashboardData(null, false);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Nepodarilo sa načítať dáta hovorov.";
      return (
        <OravecPinGate
          headingFontVariableClass={josefinSans.variable}
          configError={message}
        />
      );
    }
  } else {
    const usedSeconds = ORAVEC_SAMPLE_CALLS.reduce((sum, call) => sum + call.durationSec, 0);
    initialData = {
      success: true,
      isSampleData: true,
      updatedAt: "2026-12-06T18:55:00+01:00",
      plan: {
        ...ORAVEC_SAMPLE_PLAN,
        usedSeconds,
      },
      availablePeriods: ORAVEC_SAMPLE_PERIODS,
      calls: ORAVEC_SAMPLE_CALLS,
    };
  }

  return (
    <AutoservisOravecDashboard
      initialData={initialData}
      headingFontVariableClass={josefinSans.variable}
    />
  );
}
