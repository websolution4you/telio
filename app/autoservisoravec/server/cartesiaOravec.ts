import { GoogleGenerativeAI } from "@google/generative-ai";
import { getCoreDb } from "@/lib/server/supabase";
import { ORAVEC_SAMPLE_PLAN } from "../mockData";
import type { OravecCallItem, OravecDashboardResponse } from "../types";
import { ORAVEC_LAUNCH_START_ISO, resolveRequestedPeriod } from "./billingPeriods";

const CARTESIA_BASE_URL = "https://api.cartesia.ai";
const SYNC_THROTTLE_MS = 20 * 1000;
const GEMINI_TIMEOUT_MS = 6000;
const TRANSLATE_GTX_URL =
  "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=sk&dt=t";

let lastSyncCompletedAt = 0;

interface CartesiaCallRecord {
  id?: string;
  agent_id?: string;
  status?: string;
  start_time?: string | null;
  end_time?: string | null;
  summary?: string | null;
  end_reason?: string | null;
  telephony_params?: {
    from?: string | null;
    to?: string | null;
    direction?: string | null;
  } | null;
}

interface OravecDbRow {
  call_id: string;
  caller_number: string;
  started_at: string;
  duration_sec: number;
  status: string;
  ended_reason: string;
  summary_sk: string;
  summary_raw?: string | null;
}

function getCartesiaHeaders(): HeadersInit {
  const apiKey = process.env.CARTESIA_ORAVEC_API_KEY?.trim() ?? "";
  const authHeader = apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
  const version =
    process.env.CARTESIA_ORAVEC_API_VERSION?.trim() ||
    process.env.CARTESIA_API_VERSION?.trim() ||
    "2026-08-14";

  return {
    Authorization: authHeader,
    "Cartesia-Version": version,
    Accept: "application/json",
  };
}

export function formatCallerPhone(raw: string | null | undefined): string {
  if (!raw) return "Neznáme číslo";
  const compact = raw.trim().replace(/[\s()-]+/g, "");
  if (!compact) return "Neznáme číslo";

  if (/^004219\d{8}$/.test(compact)) {
    const rest = compact.slice(5);
    return `+421 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`;
  }
  if (/^\+4219\d{8}$/.test(compact)) {
    const rest = compact.slice(4);
    return `+421 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`;
  }
  if (/^4219\d{8}$/.test(compact)) {
    const rest = compact.slice(3);
    return `+421 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`;
  }
  if (/^09\d{8}$/.test(compact)) {
    return `${compact.slice(0, 4)} ${compact.slice(4, 7)} ${compact.slice(7)}`;
  }
  if (/^\+4212\d{8}$/.test(compact)) {
    return `+421 2 ${compact.slice(5, 9)} ${compact.slice(9)}`;
  }

  return raw.trim();
}

function mapEndReasonToSlovak(endReason: string | null | undefined): string {
  const normalized = (endReason ?? "").trim().toLowerCase();
  if (normalized.includes("agent") || normalized.includes("assistant")) {
    return "Asistent ukončil hovor";
  }
  if (
    normalized.includes("user") ||
    normalized.includes("caller") ||
    normalized.includes("customer")
  ) {
    return "Volajúci ukončil hovor";
  }
  return "Hovor ukončený";
}

function looksEnglishSummary(text: string | null | undefined): boolean {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return false;

  const englishMatches =
    trimmed.match(
      /\b(the|caller|agent|assistant|asked|reached|directed|provided|offered|outside|business|hours|appointment|booking|service|recorded|response|said|thanked|ended|call|inquired|requested|website)\b/gi
    ) ?? [];
  if (englishMatches.length >= 2) {
    return true;
  }

  const hasSlovakDiacritics = /[ľščťžýáíéóúäôŕĺ]/i.test(trimmed);
  if (!hasSlovakDiacritics && /\b(the|and|was|for|but|not|with)\b/i.test(trimmed)) {
    return true;
  }

  return false;
}

function polishSlovakSummary(text: string): string {
  return text
    .replace(/\bzastihol Autoservis Oravec\b/gi, "sa dovolal do Autoservisu Oravec")
    .replace(/\bmimo pracovnej doby\b/gi, "mimo otváracích hodín")
    .replace(/\s+/g, " ")
    .trim();
}

async function translateViaGoogleGtx(text: string): Promise<string | null> {
  try {
    const body = new URLSearchParams({ q: text }).toString();
    const res = await fetch(TRANSLATE_GTX_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    if (!Array.isArray(json) || !Array.isArray(json[0])) return null;

    const segments = json[0] as unknown[];
    const joined = segments
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("")
      .trim();

    if (!joined) return null;
    return polishSlovakSummary(joined);
  } catch (err: unknown) {
    console.warn("[Oravec Sync] Google Translate GTX fallback failed:", err);
    return null;
  }
}

async function summarizeToConciseSlovak(rawSummary: string | null | undefined): Promise<string> {
  const cleaned = (rawSummary ?? "").trim();
  if (!cleaned) {
    return "Volajúci kontaktoval hlasového asistenta mimo otváracích hodín.";
  }

  if (!looksEnglishSummary(cleaned)) {
    return cleaned;
  }

  const geminiKey =
    process.env.TELIO_GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (geminiKey) {
    const genAI = new GoogleGenerativeAI(geminiKey);
    const prompt =
      `Prelož a skráť nasledujúce anglické zhrnutie telefonátu z autoservisu (Autoservis Oravec) do slovenčiny. ` +
      `Výsledok MUSÍ byť maximálne 1 až 2 krátke, vecné a prirodzené vety po slovensky ` +
      `(čo volajúci potreboval a čo mu asistent povedal). Bez odrážok, bez úvodzoviek, bez vymýšľania faktov.\n\n` +
      `Anglické zhrnutie:\n${cleaned}`;

    for (const modelName of ["gemini-2.5-flash", "gemini-2.5-flash-lite"]) {
      try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Gemini summary timeout")), GEMINI_TIMEOUT_MS)
        );

        const result = await Promise.race([model.generateContent(prompt), timeoutPromise]);
        const text = result.response.text().trim().replace(/^["„]|["“]$/g, "");
        if (text && !looksEnglishSummary(text)) {
          return polishSlovakSummary(text);
        }
      } catch (err: unknown) {
        console.warn(`[Oravec Sync] Gemini (${modelName}) fallback:`, err);
      }
    }
  }

  const gtxTranslated = await translateViaGoogleGtx(cleaned);
  if (gtxTranslated && !looksEnglishSummary(gtxTranslated)) {
    return gtxTranslated;
  }

  return cleaned;
}

async function fetchCartesiaCallDetail(callId: string): Promise<CartesiaCallRecord | null> {
  try {
    const res = await fetch(
      `${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(callId)}`,
      {
        headers: getCartesiaHeaders(),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as CartesiaCallRecord & { data?: CartesiaCallRecord };
    return json.data ?? json;
  } catch {
    return null;
  }
}

export async function syncRecentCartesiaCallsToSupabase(forceSync = false): Promise<void> {
  const apiKey = process.env.CARTESIA_ORAVEC_API_KEY?.trim();
  const agentId = process.env.CARTESIA_ORAVEC_AGENT_ID?.trim();
  if (!apiKey || !agentId) return;

  const nowMs = Date.now();
  if (!forceSync && nowMs - lastSyncCompletedAt < SYNC_THROTTLE_MS) {
    return;
  }

  const listUrl = new URL(`${CARTESIA_BASE_URL}/agents/calls`);
  listUrl.searchParams.set("agent_id", agentId);
  listUrl.searchParams.set("limit", "50");

  const res = await fetch(listUrl.toString(), {
    headers: getCartesiaHeaders(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Cartesia API HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    data?: CartesiaCallRecord[];
    calls?: CartesiaCallRecord[];
  };
  const rawCalls = Array.isArray(json.data)
    ? json.data
    : Array.isArray(json.calls)
    ? json.calls
    : [];

  const launchStartMs = Date.parse(ORAVEC_LAUNCH_START_ISO);

  // Strict tenant & launch-date filter before touching DB
  const candidateCalls = rawCalls.filter((c) => {
    if (!c.id || c.agent_id !== agentId) return false;
    if (c.status !== "completed") return false;
    if (!c.start_time) return false;
    const startMs = Date.parse(c.start_time);
    if (!Number.isFinite(startMs) || startMs < launchStartMs) return false;
    return true;
  });

  lastSyncCompletedAt = Date.now();
  if (candidateCalls.length === 0) return;

  const db = getCoreDb();
  const candidateIds = candidateCalls.map((c) => c.id as string);

  const { data: existingRows, error: selectErr } = await db
    .from("oravec_calls")
    .select("call_id, summary_raw, summary_sk")
    .in("call_id", candidateIds);

  if (selectErr) {
    throw new Error(`Supabase select error: ${selectErr.message}`);
  }

  const existingById = new Map<
    string,
    { call_id: string; summary_raw: string | null; summary_sk: string }
  >();
  for (const row of existingRows ?? []) {
    existingById.set(row.call_id, row);
  }

  const rowsToUpsert: Array<{
    call_id: string;
    agent_id: string;
    caller_number: string;
    to_number: string | null;
    started_at: string;
    ended_at: string | null;
    duration_sec: number;
    status: string;
    ended_reason: string;
    summary_sk: string;
    summary_raw: string | null;
    updated_at: string;
  }> = [];

  for (const item of candidateCalls) {
    const callId = item.id as string;
    const existing = existingById.get(callId);
    const existingRaw = existing?.summary_raw?.trim() ?? "";
    const existingSk = existing?.summary_sk?.trim() ?? "";

    // Skip calls already stored with a valid Slovak summary
    if (
      existing &&
      existingRaw.length > 0 &&
      existingSk.length > 0 &&
      !looksEnglishSummary(existingSk)
    ) {
      continue;
    }

    let detail = item;
    // Fetch individual call detail if list response omitted telephony_params or summary
    if (!detail.telephony_params?.from || !detail.summary) {
      const fetched = await fetchCartesiaCallDetail(callId);
      if (fetched && fetched.agent_id === agentId) {
        detail = { ...detail, ...fetched };
      }
    }

    // Only keep real inbound/outbound phone calls (ignore browser Playground sessions)
    const rawFrom = detail.telephony_params?.from?.trim();
    if (!rawFrom) {
      continue;
    }

    const startTime = detail.start_time as string;
    const endTime = detail.end_time ?? null;
    const startMs = Date.parse(startTime);
    const endMs = endTime ? Date.parse(endTime) : NaN;
    const durationSec =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? Math.round((endMs - startMs) / 1000)
        : 0;

    const rawSummary = detail.summary?.trim() || null;
    // If existing row lacked raw summary and Cartesia still hasn't produced one, skip re-writing
    if (existing && !rawSummary) {
      continue;
    }

    const summarySk = await summarizeToConciseSlovak(rawSummary);

    rowsToUpsert.push({
      call_id: callId,
      agent_id: agentId,
      caller_number: formatCallerPhone(rawFrom),
      to_number: detail.telephony_params?.to?.trim() || null,
      started_at: new Date(startMs).toISOString(),
      ended_at: Number.isFinite(endMs) ? new Date(endMs).toISOString() : null,
      duration_sec: durationSec,
      status: "completed",
      ended_reason: mapEndReasonToSlovak(detail.end_reason),
      summary_sk: summarySk,
      summary_raw: rawSummary,
      updated_at: new Date().toISOString(),
    });
  }

  if (rowsToUpsert.length > 0) {
    const { error: upsertErr } = await db
      .from("oravec_calls")
      .upsert(rowsToUpsert, { onConflict: "call_id" });

    if (upsertErr) {
      throw new Error(`Supabase upsert error: ${upsertErr.message}`);
    }
  }
}

export async function loadOravecDashboardData(
  periodKey?: string | null,
  forceSync = false
): Promise<OravecDashboardResponse> {
  const { selected, all } = resolveRequestedPeriod(periodKey);
  const agentId = process.env.CARTESIA_ORAVEC_AGENT_ID?.trim() ?? "";
  const limitMinutes = Number(process.env.ORAVEC_PLAN_LIMIT_MINUTES) || 60;

  if (selected.isCurrent) {
    try {
      await syncRecentCartesiaCallsToSupabase(forceSync);
    } catch (syncErr: unknown) {
      console.error("[Oravec Sync] Sync failed, falling back to cached Supabase rows:", syncErr);
    }
  }

  const effectiveStartIso =
    selected.startIso > ORAVEC_LAUNCH_START_ISO ? selected.startIso : ORAVEC_LAUNCH_START_ISO;

  const db = getCoreDb();
  const { data: rows, error } = await db
    .from("oravec_calls")
    .select("call_id, caller_number, started_at, duration_sec, status, ended_reason, summary_sk, summary_raw")
    .eq("agent_id", agentId)
    .eq("is_hidden", false)
    .gte("started_at", effectiveStartIso)
    .lt("started_at", selected.endIso)
    .order("started_at", { ascending: false });

  if (error) {
    throw new Error(`Chyba pri čítaní hovorov z databázy: ${error.message}`);
  }

  const dbRows = (rows ?? []) as OravecDbRow[];

  // Self-heal any existing rows whose summary_sk is still in English
  for (const row of dbRows) {
    if (looksEnglishSummary(row.summary_sk)) {
      const sourceText = row.summary_raw?.trim() || row.summary_sk;
      const translated = await summarizeToConciseSlovak(sourceText);
      if (translated && translated !== row.summary_sk) {
        row.summary_sk = translated;
        await db
          .from("oravec_calls")
          .update({
            summary_sk: translated,
            updated_at: new Date().toISOString(),
          })
          .eq("call_id", row.call_id)
          .eq("agent_id", agentId);
      }
    }
  }

  const usedSeconds = dbRows.reduce((acc, r) => acc + Math.max(0, r.duration_sec || 0), 0);

  const calls: OravecCallItem[] = dbRows.map((r) => ({
    id: r.call_id,
    callerNumber: r.caller_number,
    startedAt: r.started_at,
    durationSec: Math.max(0, r.duration_sec || 0),
    status: r.status === "completed" ? "completed" : "ended",
    endedReason: r.ended_reason || "Asistent ukončil hovor",
    summary: r.summary_sk || "Volajúci kontaktoval hlasového asistenta mimo otváracích hodín.",
  }));

  return {
    success: true,
    isSampleData: false,
    updatedAt: new Date().toISOString(),
    plan: {
      packageName: ORAVEC_SAMPLE_PLAN.packageName,
      periodKey: selected.key,
      periodLabel: selected.label,
      isCurrentPeriod: selected.isCurrent,
      limitMinutes,
      usedSeconds,
    },
    availablePeriods: all,
    calls,
  };
}
