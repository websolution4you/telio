export interface OravecCallItem {
  id: string;
  callerNumber: string;
  startedAt: string;
  durationSec: number;
  status: "completed" | "ended";
  endedReason: string;
  summary: string;
}

export interface OravecBillingPeriodOption {
  key: string;
  label: string;
  startIso: string;
  endIso: string;
  isCurrent: boolean;
}

export interface OravecPlanInfo {
  packageName: string;
  periodKey: string;
  periodLabel: string;
  isCurrentPeriod: boolean;
  limitMinutes: number;
  usedSeconds?: number;
}

export interface OravecDashboardResponse {
  success: boolean;
  isSampleData: boolean;
  updatedAt: string;
  plan: OravecPlanInfo;
  availablePeriods: OravecBillingPeriodOption[];
  calls: OravecCallItem[];
  error?: string;
}
