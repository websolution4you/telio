"use client";

import { FormEvent, useState } from "react";
import { useLang } from "@/lib/i18n";
import { sendContactFormAction } from "@/app/actions/contact";
import { trackEvent } from "@/lib/analytics";
import { ArrowRight, CheckCircle2, ChevronDown, Clock, Loader2, ShieldCheck } from "lucide-react";

export default function Waitlist() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [business, setBusiness] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { t } = useLang();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !name || !business) {
      setError("Meno, email a oblasť podnikania sú povinné.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await sendContactFormAction({
        name,
        email,
        phone,
        business,
        message,
      });

      if (result.success) {
        trackEvent("generate_lead", {
          form_name: "homepage_contact",
          business_type: business,
        });
        setSubmitted(true);
      } else {
        setError(result.error || "Chyba pri odosielaní.");
      }
    } catch {
      setError("Nepodarilo sa spojiť so serverom.");
    } finally {
      setLoading(false);
    }
  };

  const trustIcons = [ShieldCheck, Clock, CheckCircle2];

  return (
    <section id="waitlist" className="border-t border-slate-200/80 bg-[#FAFAF8] py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left — Editorial copy & trust */}
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-bold tracking-[-0.03em] leading-[1.08] text-slate-950 sm:text-5xl">
              {t.waitlist.h2a}{" "}
              <span className="text-slate-500">{t.waitlist.h2b}</span>
            </h2>
            <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.waitlist.sub}
            </p>

            <ul className="mt-8 space-y-3 border-t border-slate-200/80 pt-6">
              {t.waitlist.trust.map((item, i) => {
                const Icon = trustIcons[i] || CheckCircle2;
                return (
                  <li key={i} className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
                    <Icon className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right — Elevated white form card */}
          <div className="lg:col-span-7">
            {!submitted ? (
              <form
                onSubmit={handleSubmit}
                className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_18px_48px_-24px_rgba(15,23,42,0.12)] sm:p-8"
              >
                {/* Business select */}
                <div className="relative">
                  <select
                    required
                    value={business}
                    onChange={(e) => setBusiness(e.target.value)}
                    aria-label={t.waitlist.businessLabel}
                    className={`h-12 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-4 pr-10 text-sm outline-none transition focus:border-slate-900 focus:bg-white cursor-pointer ${
                      business ? "font-medium text-slate-950" : "text-slate-500"
                    }`}
                  >
                    <option value="" disabled>
                      {t.waitlist.businessLabel}
                    </option>
                    {t.waitlist.businesses.map((b) => (
                      <option key={b} value={b} className="bg-white text-slate-950">
                        {b}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>

                {/* Name */}
                <input
                  type="text"
                  required
                  placeholder={t.waitlist.nameLabel}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-950 placeholder:text-slate-500 outline-none transition focus:border-slate-900 focus:bg-white"
                />

                {/* Email & Phone */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <input
                    type="email"
                    required
                    placeholder={t.waitlist.emailLabel}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-950 placeholder:text-slate-500 outline-none transition focus:border-slate-900 focus:bg-white"
                  />
                  <input
                    type="tel"
                    placeholder={t.waitlist.phoneLabel}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-950 placeholder:text-slate-500 outline-none transition focus:border-slate-900 focus:bg-white"
                  />
                </div>

                {/* Message */}
                <textarea
                  placeholder={t.waitlist.messagePlaceholder}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-950 placeholder:text-slate-500 outline-none transition focus:border-slate-900 focus:bg-white"
                />

                {error ? (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-6 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>{t.waitlist.cta}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-10">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="text-lg font-bold text-slate-950">
                  {t.waitlist.successTitle}
                </div>
                <div className="mt-2 text-sm text-slate-600">
                  {t.waitlist.successSub}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
