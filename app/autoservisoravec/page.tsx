import type { Metadata } from "next";
import { Josefin_Sans } from "next/font/google";
import AutoservisOravecDashboard from "./AutoservisOravecDashboard";
import { ORAVEC_SAMPLE_CALLS, ORAVEC_SAMPLE_PLAN } from "./mockData";
import type { OravecDashboardResponse } from "./types";

const josefinSans = Josefin_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
  variable: "--font-josefin-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Autoservis Oravec — Prehľad hovorov hlasového asistenta",
  description:
    "Prehľad zmeškaných hovorov vybavených hlasovým asistentom mimo otváracích hodín pre Autoservis Oravec s.r.o.",
  robots: { index: false, follow: false, noarchive: true },
};

export default function AutoservisOravecPage() {
  const usedSeconds = ORAVEC_SAMPLE_CALLS.reduce((sum, call) => sum + call.durationSec, 0);

  const initialData: OravecDashboardResponse = {
    success: true,
    isSampleData: true,
    updatedAt: "2026-12-06T18:55:00+01:00",
    plan: {
      ...ORAVEC_SAMPLE_PLAN,
      usedSeconds,
    },
    calls: ORAVEC_SAMPLE_CALLS,
  };

  return (
    <AutoservisOravecDashboard
      initialData={initialData}
      headingFontVariableClass={josefinSans.variable}
    />
  );
}
