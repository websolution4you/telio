"use client";

import { useLang } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

export default function Footer() {
  const { t } = useLang();
  const year = new Date().getFullYear();

  const companyHrefs = ["/#about-us", "/privacy", "#", "#"];

  return (
    <footer className="relative overflow-hidden" style={{ borderTop: "1px solid var(--border)", paddingTop: "3rem", paddingBottom: "2.5rem" }}>
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(ellipse 50% 60% at 50% 0%, rgba(0,255,209,0.03) 0%, transparent 70%)" }} />

      <div className="relative" style={{ maxWidth: "80rem", margin: "0 auto", padding: "0 2rem" }}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 mb-10">
          {/* Brand */}
          <div className="lg:col-span-4">
            <div className="flex items-center gap-2.5" style={{ marginBottom: "24px" }}>
              <LogoMark />
              <span className="text-xl font-bold text-white" style={{ letterSpacing: "-0.02em" }}>TELIO</span>
            </div>
            <p className="text-sm leading-relaxed"
              style={{ color: "var(--text-muted)", maxWidth: "280px", lineHeight: 1.7, marginBottom: "20px" }}>
              {t.footer.tagline}
            </p>
            <div className="text-xs leading-relaxed flex flex-col gap-1" style={{ color: "var(--text-muted)", marginBottom: "24px" }}>
              <span className="font-semibold text-white">Telio s. r. o.</span>
              <span>Bujnákova 1839/7, 841 01 Bratislava-Dúbravka</span>
              <span>IČO: 57 615 802</span>
              <div className="flex flex-col mt-0.5">
                <a
                  href="tel:+421915962068"
                  onClick={() => trackEvent("click_contact", { contact_method: "phone", location: "footer" })}
                  className="w-fit transition-colors duration-200 hover:text-white"
                >
                  Tel: 0915 962 068
                </a>
                <a
                  href="tel:+421905012054"
                  onClick={() => trackEvent("click_contact", { contact_method: "phone", location: "footer" })}
                  className="w-fit transition-colors duration-200 hover:text-white"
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

          {/* Multi-column Links */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 lg:gap-10">
            {/* Column 1: Product / Solutions */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-white mb-4">
                {t.footer.product}
              </div>
              <ul className="flex flex-col gap-3">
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
                  <a href="/porovnanie-rezervacnych-systemov" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                    Porovnanie rezervačných systémov
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 2: Industries */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-white mb-4">
                {t.footer.industries}
              </div>
              <ul className="flex flex-col gap-3">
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
                  <a href="/ai-hlasovy-asistent-pre-kliniky" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                    AI asistent pre kliniky
                  </a>
                </li>
                <li>
                  <a href="/virtualna-recepcna-pre-zubara" className="text-sm transition-colors duration-200 hover:text-white" style={{ color: "var(--text-muted)" }}>
                    Virtuálna recepčná pre zubára
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Company */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-white mb-4">
                {t.footer.company}
              </div>
              <ul className="flex flex-col gap-3">
                {t.footer.companyLinks.map((item, i) => (
                  <li key={item}>
                    <a href={companyHrefs[i]} className="text-sm transition-colors duration-200 hover:text-white"
                      style={{ color: "var(--text-muted)" }}>{item}</a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6"
          style={{ borderTop: "1px solid var(--border)", marginTop: "32px", paddingTop: "28px" }}>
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

function LogoMark() {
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
