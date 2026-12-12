import { NextResponse } from "next/server";
import { getCoreServiceDb } from "@/lib/server/supabase";
import { walletEnabledForUser } from "@/lib/server/wallet";
import {
  NO_STORE_HEADERS,
  fetchLiveWalletBalance,
  verifyMobileBearerToken,
} from "../_lib/mobileAuth";

const TENANT_ID =
  process.env.NEXT_PUBLIC_TENANT_ID || "595cbb6c-1019-41ae-b1c2-a60c13c8dcdf";

export async function GET(request: Request) {
  const auth = await verifyMobileBearerToken(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Nie ste prihlásený." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const wallet = await fetchLiveWalletBalance(auth.user);
  return NextResponse.json(
    {
      success: true,
      enabled: wallet.enabled,
      balanceEur: wallet.balanceEur,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const auth = await verifyMobileBearerToken(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Pre dobitie sa musíte prihlásiť." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  if (
    auth.user.role === "admin" ||
    auth.user.role === "ntc_team" ||
    !walletEnabledForUser(auth.user.id)
  ) {
    return NextResponse.json(
      { success: false, error: "Dobíjanie kreditu nie je pre tento účet povolené." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const rawAmount = typeof body?.amountEur === "number" ? body.amountEur : Number(body?.amountEur);
    const amountEur = Math.round(rawAmount * 100) / 100;
    const operationId = typeof body?.operationId === "string" ? body.operationId.trim() : "";

    if (!Number.isFinite(amountEur) || amountEur < 0.5 || amountEur > 1000) {
      return NextResponse.json(
        { success: false, error: "Nepovolená suma dobitia (min. 0,50 €, max. 1 000 €)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!operationId || operationId.length > 100) {
      return NextResponse.json(
        { success: false, error: "Neplatný identifikátor operácie." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const db = getCoreServiceDb();
    const idempotencyKey = `tatrabanka-cardpay:${auth.user.id}:${operationId}`;
    const providerPaymentId = `direct-${operationId}`;

    const { data: existingPayment } = await db
      .from("payments")
      .select("id, status, amount_eur")
      .eq("tenant_id", TENANT_ID)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    let paymentId = existingPayment?.id;

    if (!existingPayment) {
      const { data: payment, error: paymentError } = await db
        .from("payments")
        .insert({
          tenant_id: TENANT_ID,
          user_id: auth.user.id,
          amount_eur: amountEur,
          provider: "tatrabanka",
          provider_payment_id: providerPaymentId,
          idempotency_key: idempotencyKey,
          status: "pending",
          metadata: {
            source: "mobile_wallet_cardpay",
            payment_method: "CARD_PAY",
            direct: true,
            environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown",
          },
        })
        .select("id")
        .single();

      if (paymentError || !payment) {
        console.error("Mobile wallet CardPay insert failed:", paymentError);
        return NextResponse.json(
          { success: false, error: "Platbu sa nepodarilo pripraviť." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      paymentId = payment.id;
    }

    const { data: processData, error: processError } = await db.rpc(
      "wallet_process_successful_payment",
      {
        p_payment_id: paymentId,
        p_provider_payment_id: providerPaymentId,
        p_provider_metadata: {
          provider: "tatrabanka",
          payment_method: "CARD_PAY",
          reason: "Dobitie kreditu (mobilná app)",
          verified_by_bank: true,
          pending_bank_confirmation: false,
          source: "mobile_direct_topup",
        },
      }
    );

    if (processError) {
      console.error("Mobile wallet CardPay process failed:", processError);
      return NextResponse.json(
        { success: false, error: "Kredit sa nepodarilo navýšiť." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const balanceEur = processData?.[0] ? Number(processData[0].balance_eur) : null;
    return NextResponse.json(
      {
        success: true,
        balanceEur,
        amountEur,
        paymentId,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("Mobile wallet POST error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { success: false, error: "Kredit sa nepodarilo navýšiť." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
