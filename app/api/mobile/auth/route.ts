import { NextResponse } from "next/server";
import {
  loginAction,
  registerAction,
  requestPasswordResetAction,
  resendVerificationEmailAction,
} from "@/app/actions/auth";
import { logActivity } from "@/lib/server/auditLog";
import {
  NO_STORE_HEADERS,
  createMobileBearerToken,
  fetchLiveWalletBalance,
  fetchVerifiedDbUserById,
  verifyMobileBearerToken,
} from "../_lib/mobileAuth";

const CANONICAL_APP_ORIGIN = "https://www.telio.sk";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") {
      return NextResponse.json(
        { success: false, error: "Neplatná požiadavka." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const action = body.action;

    if (action === "login") {
      const email = typeof body.email === "string" ? body.email : "";
      const password = typeof body.password === "string" ? body.password : "";
      const result = await loginAction(email, password);

      if (!result.success || !result.user) {
        return NextResponse.json(result, {
          status: result.success ? 401 : 200,
          headers: NO_STORE_HEADERS,
        });
      }

      const verified = await fetchVerifiedDbUserById(result.user.id);
      if (!verified) {
        return NextResponse.json(
          { success: false, error: "Účet nie je platný alebo nebol aktivovaný." },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      const [token, wallet] = await Promise.all([
        createMobileBearerToken(verified.bookingUser, verified.passwordVersion),
        fetchLiveWalletBalance(verified.bookingUser),
      ]);

      return NextResponse.json(
        {
          success: true,
          token,
          user: verified.bookingUser,
          wallet,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "register") {
      const name = typeof body.name === "string" ? body.name : "";
      const email = typeof body.email === "string" ? body.email : "";
      const password = typeof body.password === "string" ? body.password : "";
      const phone = typeof body.phone === "string" ? body.phone : undefined;

      const result = await registerAction(
        name,
        email,
        password,
        undefined,
        phone,
        CANONICAL_APP_ORIGIN
      );
      return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (action === "forgot-password") {
      const email = typeof body.email === "string" ? body.email : "";
      const result = await requestPasswordResetAction(email, CANONICAL_APP_ORIGIN);
      return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (action === "resend-verification") {
      const email = typeof body.email === "string" ? body.email : "";
      const result = await resendVerificationEmailAction(email, CANONICAL_APP_ORIGIN);
      return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (action === "logout") {
      const auth = await verifyMobileBearerToken(request);
      if (auth) {
        await logActivity({
          action: "auth.logout",
          category: "auth",
          entityType: "user",
          entityId: auth.user.id,
          entityName: auth.user.name,
          description: `Odhlásenie z mobilnej aplikácie používateľa "${auth.user.name}" (${auth.user.email})`,
          actor: {
            id: auth.user.id,
            name: auth.user.name,
            email: auth.user.email,
            role: auth.user.role,
          },
          metadata: { role: auth.user.role, channel: "mobile_app" },
          level: "info",
        });
      }

      const response = NextResponse.json(
        { success: true },
        { status: 200, headers: NO_STORE_HEADERS }
      );
      response.cookies.set("booking_session", "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 0,
        expires: new Date(0),
        path: "/",
      });
      return response;
    }

    return NextResponse.json(
      { success: false, error: "Nepodporovaná akcia." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("Mobile auth POST error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { success: false, error: "Požiadavku sa nepodarilo spracovať." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
