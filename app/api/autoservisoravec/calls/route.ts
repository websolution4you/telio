import { NextResponse } from "next/server";
import { ORAVEC_SAMPLE_CALLS, ORAVEC_SAMPLE_PLAN } from "@/app/autoservisoravec/mockData";
import type { OravecDashboardResponse } from "@/app/autoservisoravec/types";

export const dynamic = "force-dynamic";

/**
 * Isolated endpoint for Autoservis Oravec Cartesia Voice Agent Dashboard.
 *
 * Prepojenie s reálnou Cartesiou:
 * 1. Získajte hovory z Cartesia REST API (alebo z vlastnej DB napojenej na Cartesia webhook)
 *    pre agent_id pána Oravca a zmapujte ich na typ `OravecCallItem[]`:
 *    - id: Cartesia call ID
 *    - callerNumber: telefónne číslo volajúceho (from / caller_number)
 *    - startedAt: ISO 8601 čas začiatku hovoru
 *    - durationSec: dĺžka hovoru v sekundách
 *    - status: "completed" | "ended"
 *    - endedReason: napr. "Asistent ukončil hovor" / "Volajúci ukončil hovor"
 *    - windowType: "vikend" | "po_17" (podľa dňa/času hovoru)
 *    - summary: zhrnutie hovoru z Cartesie
 * 2. Nastavte `isSampleData: false` a spočítajte `usedSeconds` z reálnych hovorov v danom fakturačnom období.
 */
export async function GET() {
  const usedSeconds = ORAVEC_SAMPLE_CALLS.reduce((acc, call) => acc + call.durationSec, 0);

  const payload: OravecDashboardResponse = {
    success: true,
    isSampleData: true,
    updatedAt: new Date().toISOString(),
    plan: {
      ...ORAVEC_SAMPLE_PLAN,
      usedSeconds,
    },
    calls: ORAVEC_SAMPLE_CALLS,
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
