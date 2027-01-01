"use client";

import { useLang } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

export default function Footer({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const { t } = useLang();
  const year = new Date().getFullYear();

  const companyHrefs = ["#", "/privacy", "#", "#"];

  if (variant === "light") {
    return (
      <footer className="border-t border-slate-200 bg-white text-slate-600">
        <div className="mx-auto max-w-7xl px-5 pb-10 pt-14 sm:px-8 sm:pt-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-12">
            {/* Brand & Company info */}
            <div className="md:col-span-7">
              <div className="flex items-center gap-2.5">
                <LogoMark light />
                <span className="text-lg font-bold tracking-tight text-slate-950">TELIO</span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600">
                {t.footer.tagline}
              </p>

              <div className="mt-6 flex flex-col gap-1 text-xs leading-relaxed text-slate-500">
                <span className="font-semibold text-slate-900">Telio s. r. o.</span>
                <span>Bujnákova 1839/7, 841 01 Bratislava-Dúbravka</span>
                <span>IČO: 57 615 802</span>
                <div className="mt-1 flex flex-col">
                  <a
                    href="tel:+421915962068"
                    onClick={() => trackEvent("click_contact", { contact_method: "phone", location: "footer" })}
                    className="w-fit transition-colors hover:text-slate-950"
                  >
                    Tel: 0915 962 068
                  </a>
                  <a
                    href="tel:+421905012054"
                    onClick={() => trackEvent("click_contact", { contact_method: "phone", location: "footer" })}
                    className="w-fit pl-[24px] transition-colors hover:text-slate-950"
                  >
                    0905 012 054
                  </a>
                </div>
              </div>

              <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-[#FAFAF8] px-3 py-1 text-xs font-medium text-slate-600">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>{t.footer.status}</span>
              </div>
            </div>

            {/* Links */}
            <div className="md:col-span-5">
              <ul className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                <li>
                  <a href="/ai-hlasovy-asistent" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    AI hlasový asistent
                  </a>
                </li>
                <li>
                  <a href="/telefonicky-rezervacny-system" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    Telefonický rezervačný systém
                  </a>
                </li>
                <li>
                  <a href="/rezervacny-system-pre-sportoviska" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    Rezervačný systém pre športoviská
                  </a>
                </li>
                <li>
                  <a href="/rezervacny-system-pre-salony" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    Rezervačný systém pre salóny
                  </a>
                </li>
                <li>
                  <a href="/porovnanie-rezervacnych-systemov" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    Porovnanie rezervačných systémov
                  </a>
                </li>
                <li>
                  <a href="/ai-hlasovy-asistent-pre-kliniky" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    AI asistent pre kliniky
                  </a>
                </li>
                <li>
                  <a href="/virtualna-recepcna-pre-zubara" className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                    Virtuálna recepčná pre zubára
                  </a>
                </li>
                {t.footer.companyLinks.map((item, i) => (
                  <li key={item}>
                    <a href={companyHrefs[i]} className="text-sm text-slate-600 transition-colors hover:text-slate-950">
                      {item}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="mt-12 flex flex-col items-center justify-between gap-6 border-t border-slate-200 pt-8 lg:flex-row">
            <p className="whitespace-nowrap text-xs text-slate-500">
              {t.footer.copyright.replace("2025", String(year))}
            </p>

            {/* Support badges */}
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
              <span className="max-w-[380px] text-center text-[11px] leading-relaxed text-slate-400 sm:text-right">
                {t.aboutUs.cartesiaSupport}
              </span>
              <div className="flex items-center gap-2.5">
                <a
                  href="https://cartesia.ai/startups"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 transition hover:border-slate-300"
                  title="Powered by Cartesia Startups"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/cartesia-startups-logo.png"
                    alt="Cartesia Startups"
                    className="h-5 w-auto object-contain"
                  />
                </a>
                <a
                  href="https://startup.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 transition hover:border-slate-300"
                  title="Supported by Google for Startups"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/google-for-startups.jpg"
                    alt="Google for Startups"
                    className="h-5 w-auto object-contain"
                  />
                </a>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <a
                href="mailto:info@telio.sk"
                onClick={() => trackEvent("click_contact", { contact_method: "email", location: "footer" })}
                className="transition-colors hover:text-slate-950"
              >
                info@telio.sk
              </a>
              <span className="text-slate-300">·</span>
              <span>telio.sk</span>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="relative overflow-hidden" style={{ borderTop: "1px solid var(--border)", paddingTop: "3rem", paddingBottom: "2.5rem" }}>
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse 50% 60% at 50% 0%, rgba(0,255,209,0.03) 0%, transparent 70%)" }} />

      <div className="relative" style={{ maxWidth: "80rem", margin: "0 auto", padding: "0 2rem" }}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-20">
          {/* Brand */}
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-2.5" style={{ marginBottom: "32px" }}>
              <LogoMark />
              <span className="text-xl font-bold text-white" style={{ letterSpacing: "-0.02em" }}>TELIO</span>
            </div>
            <p className="text-sm leading-relaxed"
              style={{ color: "var(--text-muted)", maxWidth: "260px", lineHeight: 1.7, marginBottom: "24px" }}>
              {t.footer.tagline}
            </p>
            <div className="text-xs leading-relaxed flex flex-col gap-1" style={{ color: "var(--text-muted)", marginBottom: "32px" }}>
              <span className="font-semibold text-white">Telio s. r. o.</span>
              <span>Bujnákova 1839/7, 841 01 Bratislava-Dúbravka</span>
              <span>IČO: 57 615 802</span>
                            <div className="flex flex-col mt-0.5">
                <a
                  href="tel:+421915962068"
                  onClick={() => trackEvent("click_contact", { contact_method: "phone", location: "footer" })}
                  className="transition-colors duration-200 hover:text-white"
                >
                  Tel: 0915 962 068
                </a>
                <a
                  href="tel:+421905012054"
                  onClick={() => trackEvent("click_contact", { contact_method: "phone", location: "footer" })}
                  className="transition-colors duration-200 hover:text-white"
                  style={{ paddingLeft: "24px" }}
                >
                  0905 012 054
                </a>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
              <span className="w-2 h-2 rounded-full animate-pulse-glow" style={{ background: "var(--cyan)" }} />
              &nbsp;{t.footer.status}
            </div>
          </div>

          {/* Links (formerly Company) */}
          <div>
                        <ul className="flex flex-col" style={{ gap: "18px", marginTop: "4px" }}>
              <li>
                <a href="/ai-hlasovy-asistent" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  AI hlasový asistent
                </a>
              </li>
              <li>
                <a href="/telefonicky-rezervacny-system" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  Telefonický rezervačný systém
                </a>
              </li>
              <li>
                <a href="/rezervacny-system-pre-sportoviska" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  Rezervačný systém pre športoviská
                </a>
              </li>
              <li>
                <a href="/rezervacny-system-pre-salony" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  Rezervačný systém pre salóny
                </a>
              </li>
              <li>
                <a href="/porovnanie-rezervacnych-systemov" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  Porovnanie rezervačných systémov
                </a>
              </li>
              <li>
                <a href="/ai-hlasovy-asistent-pre-kliniky" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  AI asistent pre kliniky
                </a>
              </li>
              <li>
                <a href="/virtualna-recepcna-pre-zubara" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                  Virtuálna recepčná pre zubára
                </a>
              </li>
              {t.footer.companyLinks.map((item, i) => (
                <li key={item}>
                  <a href={companyHrefs[i]} className="text-sm transition-colors duration-200 hover:text-white"
                    style={{ color: "var(--text-muted)" }}>{item}</a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6"
          style={{ borderTop: "1px solid var(--border)", marginTop: "48px", paddingTop: "32px" }}>
          <p className="text-xs whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
            {t.footer.copyright.replace("2025", String(year))}
          </p>

          {/* Support badges */}
          <div className="flex flex-col lg:flex-row items-center gap-4 lg:gap-6">
            <span className="text-[10px] uppercase tracking-widest font-medium opacity-50 text-white max-w-[420px] text-center lg:text-right leading-relaxed">
              {t.aboutUs.cartesiaSupport}
            </span>
            <div className="flex items-center gap-3">
              <a
                href="https://cartesia.ai/startups"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 transition-transform duration-300 hover:scale-105"
                title="Powered by Cartesia Startups"
                style={{
                  background: "#ffffff",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/cartesia-startups-logo.png"
                  alt="Cartesia Startups"
                  style={{ height: "20px", width: "auto", display: "block" }}
                />
              </a>
              <a
                href="https://startup.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 transition-transform duration-300 hover:scale-105"
                title="Supported by Google for Startups"
                style={{
                  background: "#ffffff",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/google-for-startups.jpg"
                  alt="Google for Startups"
                  style={{ height: "20px", width: "auto", display: "block" }}
                />
              </a>
            </div>
          </div>

                    <div className="flex items-center gap-4">
            <a
              href="mailto:info@telio.sk"
              onClick={() => trackEvent("click_contact", { contact_method: "email", location: "footer" })}
              className="text-xs transition-colors duration-200 hover:text-white"
              style={{ color: "var(--text-muted)" }}
            >
              info@telio.sk
            </a>
            <span style={{ color: "var(--border)" }}>·</span>
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>telio.sk</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

function LogoMark({ light = false }: { light?: boolean }) {
  if (light) {
    return (
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="28" height="28" rx="7" fill="#0B1120" />
        <rect x="5" y="12" width="2.5" height="4" rx="1.25" fill="#FFFFFF" />
        <rect x="9" y="9" width="2.5" height="10" rx="1.25" fill="#FFFFFF" />
        <rect x="13" y="6" width="2.5" height="16" rx="1.25" fill="#FFFFFF" />
        <rect x="17" y="9" width="2.5" height="10" rx="1.25" fill="#FFFFFF" />
        <rect x="21" y="12" width="2.5" height="4" rx="1.25" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="28" height="28" rx="7" fill="url(#footer-logo-grad)" />
      <rect x="5" y="12" width="2.5" height="4" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="9" y="9" width="2.5" height="10" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="13" y="6" width="2.5" height="16" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="17" y="9" width="2.5" height="10" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="21" y="12" width="2.5" height="4" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <defs>
        <linearGradient id="footer-logo-grad" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00FFD1" /><stop offset="1" stopColor="#7B61FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}
