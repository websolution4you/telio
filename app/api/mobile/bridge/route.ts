import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  consumeWebViewExchangeTicket,
  sanitizeMobileTargetPath,
} from "../_lib/mobileAuth";

const DARK_BRIDGE_BASE_STYLE =
  "margin:0;padding:0;background:#040A18;color:#E2E8F0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;";

function renderHtml(bodyScript: string, status = 200) {
  const html = `<!DOCTYPE html>
<html lang="sk">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>NTC Rezervácie</title>
</head>
<body style="${DARK_BRIDGE_BASE_STYLE}">
  <div style="text-align:center;opacity:0.85;font-size:13px;letter-spacing:0.4px;">NTC Rezervácie</div>
  <script>${bodyScript}</script>
</body>
</html>`;

  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...NO_STORE_HEADERS,
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);

  if (url.searchParams.get("health") === "1") {
    return NextResponse.json(
      { ok: true, service: "ntc-mobile-bridge" },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (url.searchParams.get("guest") === "1") {
    const response = renderHtml(`window.location.replace("/newbookings");`);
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

  if (url.searchParams.get("logout") === "1") {
    const response = renderHtml(`
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: "LOGOUT_COMPLETE" }));
      }
    `);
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

  return renderHtml(`
    window.__ntcRedeemTicket = async function(ticket, targetPath) {
      try {
        var res = await fetch("/api/mobile/bridge", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ticket: ticket, targetPath: targetPath || "/newbookings" })
        });
        var data = await res.json();
        if (res.ok && data && data.success && data.redirectTo) {
          window.location.replace(data.redirectTo);
          return;
        }
      } catch (e) {}
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: "TICKET_ERROR" }));
      }
    };
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "BRIDGE_READY" }));
    }
  `);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const ticket = typeof body?.ticket === "string" ? body.ticket : "";
    const targetPath = sanitizeMobileTargetPath(body?.targetPath);

    const consumed = await consumeWebViewExchangeTicket(ticket);
    if (!consumed) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired ticket" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const response = NextResponse.json(
      {
        success: true,
        redirectTo: targetPath,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    response.cookies.set("booking_session", consumed.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    return response;
  } catch (err: unknown) {
    console.error("Mobile bridge POST error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { success: false, error: "Bridge exchange failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
