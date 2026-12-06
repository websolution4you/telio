export type CallWindowType = "po_17" | "vikend";

export interface OravecCallItem {
  id: string;
  callerNumber: string;
  startedAt: string;
  durationSec: number;
  status: "completed" | "ended";
  endedReason: string;
  windowType: CallWindowType;
  summary: string;
}

export interface OravecPlanInfo {
  packageName: string;
  periodLabel: string;
  limitMinutes: number;
  usedSeconds?: number;
}

export interface OravecDashboardResponse {
  success: boolean;
  isSampleData: boolean;
  updatedAt: string;
  plan: OravecPlanInfo;
  calls: OravecCallItem[];
}
