import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  createWebViewExchangeTicket,
  verifyMobileBearerToken,
} from "../_lib/mobileAuth";

export async function POST(request: Request) {
  const auth = await verifyMobileBearerToken(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const ticket = await createWebViewExchangeTicket(auth.user, auth.passwordVersion);
    return NextResponse.json(
      {
        success: true,
        ticket,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("Mobile ticket POST error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { success: false, error: "Ticket creation failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
