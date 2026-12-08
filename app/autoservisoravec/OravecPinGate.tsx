"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Lock, Loader2, ShieldCheck } from "lucide-react";

interface Props {
  configError?: string;
}

export default function OravecPinGate({ configError }: Props) {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(configError ?? null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const submitPin = async (pinValue: string) => {
    if (configError || submitting) return;
    if (!/^\d{4}$/.test(pinValue)) {
      setError("Zadajte prosím všetky 4 číslice PIN kódu.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/autoservisoravec/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinValue }),
      });

      const json = (await res.json()) as { success?: boolean; error?: string };

      if (!res.ok || !json.success) {
        setError(json.error || "Nesprávny PIN kód.");
        setDigits(["", "", "", ""]);
        setTimeout(() => inputRefs.current[0]?.focus(), 30);
        return;
      }

      router.refresh();
    } catch {
      setError("Spojenie so serverom zlyhalo. Skúste to znova.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Handle multi-digit paste or autofill into a single box
    if (cleaned.length > 1) {
      const next = ["", "", "", ""];
      for (let i = 0; i < Math.min(4, cleaned.length); i++) {
        next[i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(3, cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      if (cleaned.length >= 4) {
        void submitPin(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    setError(null);

    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    } else if (next.every((d) => /^\d$/.test(d))) {
      void submitPin(next.join(""));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "Enter") {
      void submitPin(digits.join(""));
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", ""];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    setError(null);
    if (pasted.length === 4) {
      void submitPin(next.join(""));
    } else {
      inputRefs.current[Math.min(3, pasted.length)]?.focus();
    }
  };

  return (
    <div
      className="min-h-screen bg-[#F3F4F6] text-[#111113] flex flex-col"
      style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@500;600;700&display=swap');
        body {
          background-color: #F3F4F6 !important;
          color: #111113 !important;
        }
        :root {
          --cyan: #DE0024;
          --purple: #18181B;
          --bg-card: #18181B;
        }
        .btn-primary {
          background: #DE0024 !important;
          color: #FFFFFF !important;
          box-shadow: 0 4px 14px rgba(222, 0, 36, 0.25) !important;
        }
        .font-oravec-heading {
          font-family: 'Josefin Sans', var(--font-poppins), var(--font-inter), system-ui, sans-serif;
        }
      `}</style>

      {/* Top Crimson Bar */}
      <div className="bg-[#DE0024] text-white text-xs font-medium">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2">
          <span className="font-semibold tracking-wide">
            Klientsky portál • Autoservis Oravec
          </span>
          <span className="inline-flex items-center gap-1.5 bg-black/20 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
            <Lock className="h-3 w-3" />
            Chránený prístup
          </span>
        </div>
      </div>

      {/* Centered PIN Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white shadow-[0_14px_40px_rgba(17,17,19,0.08)] overflow-hidden">
          <div className="h-1.5 w-full bg-[#DE0024]" />

          <div className="p-7 sm:p-8 space-y-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <Image
                src="/autoservisoravec/logo.png"
                alt="Autoservis Oravec logo"
                width={72}
                height={62}
                priority
                className="h-14 w-auto object-contain"
              />
              <div>
                <h1 className="font-oravec-heading text-xl font-bold uppercase tracking-tight text-[#111113]">
                  Autoservis Oravec
                </h1>
                <p className="text-xs text-zinc-500 mt-1">
                  Prehľad hovorov hlasového asistenta
                </p>
              </div>
            </div>

            <div className="border-t border-zinc-100 pt-5 space-y-4">
              <div>
                <h2 className="font-oravec-heading text-sm font-bold uppercase tracking-wider text-zinc-800">
                  Zadajte 4-miestny prístupový PIN
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Prihlásenie zostane v tomto zariadení trvalo uložené.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitPin(digits.join(""));
                }}
                className="space-y-4"
              >
                <div className="flex items-center justify-center gap-3">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        inputRefs.current[index] = el;
                      }}
                      type="password"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={4}
                      value={digit}
                      disabled={submitting || Boolean(configError)}
                      onChange={(e) => handleDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={handlePaste}
                      aria-label={`Číslica ${index + 1}`}
                      autoFocus={index === 0}
                      className="h-14 w-13 sm:w-14 rounded-xl border-2 border-zinc-200 bg-zinc-50 text-center text-2xl font-extrabold text-[#111113] tabular-nums transition focus:border-[#DE0024] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#DE0024]/15 disabled:opacity-50"
                    />
                  ))}
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || Boolean(configError)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#DE0024] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#B8001E] active:scale-[0.99] cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Overujem PIN...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>Otvoriť prehľad</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t-2 border-[#DE0024] bg-[#18181B] text-zinc-400">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-4 text-center text-[11px]">
          © 2026 Telio • Powered by{" "}
          <a
            href="https://www.teliolabs.sk"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-white underline decoration-white/30 underline-offset-4 transition hover:text-[#DE0024] hover:decoration-[#DE0024]"
          >
            TelioLabs
          </a>
        </div>
      </footer>
    </div>
  );
}
