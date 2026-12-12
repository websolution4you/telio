import { NextResponse } from "next/server";
import { normalizePhone } from "@/lib/auth/bookingAuth";
import {
  CryptoInternalError,
  computeNextPasswordVersion,
  hashPassword,
  stripUnverifiedPrefix,
  validateNewPasswordBounds,
  verifyPassword,
} from "@/lib/auth/passwordHash";
import { logActivity } from "@/lib/server/auditLog";
import { getCoreDb } from "@/lib/server/supabase";
import {
  NO_STORE_HEADERS,
  createMobileBearerToken,
  fetchLiveWalletBalance,
  fetchVerifiedDbUserById,
  verifyMobileBearerToken,
} from "../_lib/mobileAuth";

export async function GET(request: Request) {
  const auth = await verifyMobileBearerToken(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Neplatná alebo vypršaná relácia." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const wallet = await fetchLiveWalletBalance(auth.user);
  return NextResponse.json(
    {
      success: true,
      user: auth.user,
      wallet,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function PATCH(request: Request) {
  const auth = await verifyMobileBearerToken(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Nie ste prihlásený." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.type !== "string") {
      return NextResponse.json(
        { success: false, error: "Neplatná požiadavka." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const db = getCoreDb();

    if (body.type === "profile") {
      const cleanName = typeof body.name === "string" ? body.name.trim() : "";
      if (cleanName.length < 2 || cleanName.length > 120) {
        return NextResponse.json(
          { success: false, error: "Meno a priezvisko musí mať 2 až 120 znakov." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const cleanPhone = normalizePhone(typeof body.phone === "string" ? body.phone : undefined);

      const { error: updateError } = await db
        .from("booking_users")
        .update({
          name: cleanName,
          phone: cleanPhone,
        })
        .eq("id", auth.user.id);

      if (updateError) {
        console.error("Mobile profile update DB error:", updateError.message);
        return NextResponse.json(
          { success: false, error: "Chyba pri ukladaní údajov." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      const fresh = await fetchVerifiedDbUserById(auth.user.id);
      const freshUser = fresh ? fresh.bookingUser : { ...auth.user, name: cleanName, phone: cleanPhone || undefined };

      await logActivity({
        action: "auth.profile_updated",
        category: "auth",
        entityType: "user",
        entityId: auth.user.id,
        entityName: freshUser.name,
        description: `Aktualizácia profilu z mobilnej aplikácie pre "${freshUser.name}" (${freshUser.email})`,
        actor: {
          id: auth.user.id,
          name: freshUser.name,
          email: freshUser.email,
          role: freshUser.role,
        },
        metadata: { channel: "mobile_app" },
        level: "info",
      });

      return NextResponse.json(
        {
          success: true,
          user: freshUser,
          message: "Údaje profilu boli úspešne uložené.",
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (body.type === "password") {
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

      if (!currentPassword || !newPassword) {
        return NextResponse.json(
          { success: false, error: "Vyplňte aktuálne aj nové heslo." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const newBounds = validateNewPasswordBounds(newPassword, 8);
      if (!newBounds.valid) {
        return NextResponse.json(
          { success: false, error: newBounds.error },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
        return NextResponse.json(
          { success: false, error: "Nové heslo musí obsahovať aspoň jedno písmeno a jednu číslicu." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const versionStep = computeNextPasswordVersion(auth.passwordVersion);
      if (!versionStep) {
        return NextResponse.json(
          { success: false, error: "Chyba pri ukladaní nového hesla." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      let isValid = false;
      try {
        isValid = await verifyPassword(currentPassword, stripUnverifiedPrefix(auth.passwordHash));
      } catch (verifyErr) {
        if (verifyErr instanceof CryptoInternalError) {
          return NextResponse.json(
            { success: false, error: "Nepodarilo sa overiť aktuálne heslo. Skúste to znova." },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
        throw verifyErr;
      }

      if (!isValid) {
        return NextResponse.json(
          { success: false, error: "Aktuálne heslo nie je správne." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const newHash = await hashPassword(newPassword);

      const { data: updatedRow, error: updateError } = await (db.from("booking_users") as any)
        .update({
          password_hash: newHash,
          password_version: versionStep.nextVersion,
        })
        .eq("id", auth.user.id)
        .eq("password_version", versionStep.currentVersion)
        .select("id, password_version")
        .maybeSingle();

      if (updateError) {
        console.error("Mobile password change DB error:", updateError.message);
        return NextResponse.json(
          { success: false, error: "Chyba pri ukladaní nového hesla." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      if (!updatedRow) {
        return NextResponse.json(
          {
            success: false,
            error: "Účet bol medzičasom zmenený v inom zariadení. Obnovte reláciu a skúste znova.",
          },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }

      await logActivity({
        action: "auth.password_changed",
        category: "auth",
        entityType: "user",
        entityId: auth.user.id,
        entityName: auth.user.name,
        description: `Zmena hesla z mobilnej aplikácie pre "${auth.user.name}" (${auth.user.email})`,
        actor: {
          id: auth.user.id,
          name: auth.user.name,
          email: auth.user.email,
          role: auth.user.role,
        },
        metadata: { channel: "mobile_app" },
        level: "info",
      });

      const newToken = await createMobileBearerToken(auth.user, versionStep.nextVersion);

      return NextResponse.json(
        {
          success: true,
          token: newToken,
          message: "Heslo bolo úspešne zmenené.",
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: "Nepodporovaný typ úpravy." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("Mobile me PATCH error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { success: false, error: "Úpravu sa nepodarilo uložiť." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
