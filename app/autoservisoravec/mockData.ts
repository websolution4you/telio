import type { OravecBillingPeriodOption, OravecCallItem, OravecPlanInfo } from "./types";

export const ORAVEC_SAMPLE_PERIODS: OravecBillingPeriodOption[] = [
  {
    key: "2026-11",
    label: "08. 12. – 23. 12. 2026",
    startIso: "2026-12-07T23:00:00.000Z",
    endIso: "2026-12-23T23:00:00.000Z",
    isCurrent: true,
  },
];

export const ORAVEC_SAMPLE_PLAN: OravecPlanInfo = {
  packageName: "Mesačný balík hlasového asistenta",
  periodKey: "2026-11",
  periodLabel: "08. 12. – 23. 12. 2026",
  isCurrentPeriod: true,
  limitMinutes: 60,
};

const SCREENSHOT_SUMMARY =
  "Volajúci sa opýtal, kedy bude Autoservis Oravec najbližšie otvorený, a dostal informáciu, že v pondelok od 8:00 do 16:30. Volajúci poďakoval asistentovi a ukončil hovor.";

export const ORAVEC_SAMPLE_CALLS: OravecCallItem[] = [
  {
    id: "oravec_call_20261206_02",
    callerNumber: "+421 905 412 889",
    startedAt: "2026-12-06T16:42:00+01:00",
    durationSec: 64,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    summary: SCREENSHOT_SUMMARY,
  },
  {
    id: "oravec_call_20261206_01",
    callerNumber: "+421 911 284 510",
    startedAt: "2026-12-06T11:35:00+01:00",
    durationSec: 78,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    summary: SCREENSHOT_SUMMARY,
  },
  {
    id: "oravec_call_20261205_01",
    callerNumber: "+421 903 551 842",
    startedAt: "2026-12-05T14:40:00+01:00",
    durationSec: 86,
    status: "completed",
    endedReason: "Volajúci ukončil hovor",
    summary: SCREENSHOT_SUMMARY,
  },
  {
    id: "oravec_call_20261204_01",
    callerNumber: "+421 911 409 721",
    startedAt: "2026-12-04T19:22:00+01:00",
    durationSec: 59,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    summary: SCREENSHOT_SUMMARY,
  },
  {
    id: "oravec_call_20261203_01",
    callerNumber: "+421 948 310 598",
    startedAt: "2026-12-03T18:31:00+01:00",
    durationSec: 71,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    summary: SCREENSHOT_SUMMARY,
  },
  {
    id: "oravec_call_20261202_01",
    callerNumber: "+421 907 885 420",
    startedAt: "2026-12-02T17:38:00+01:00",
    durationSec: 54,
    status: "completed",
    endedReason: "Volajúci ukončil hovor",
    summary: SCREENSHOT_SUMMARY,
  },
];
