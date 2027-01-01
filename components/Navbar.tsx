"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useLang } from "@/lib/i18n";


export default function Navbar({ variant = "dark" }: { variant?: "dark" | "light" }) {
  
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { lang, setLang, t } = useLang();
  const isLight = variant === "light";
  const year = new Date().getFullYear();
  
  

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > (isLight ? 24 : 40));
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, [isLight]);

  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => { document.body.style.overflow = "unset"; };
  }, [menuOpen]);

  const navLinks = [
    { label: t.nav.howItWorks, href: "/#how-it-works" },
    { label: t.nav.useCases, href: "/#use-cases" },
    { label: t.nav.pricing, href: "/#pricing" },
    { label: t.nav.about, href: "/#about-us" },
  ];

  if (isLight) {
    return (
      <>
        <header
          className={`fixed top-0 left-0 right-0 z-[100] transition-all duration-300 ${
            scrolled
              ? "bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_12px_rgba(15,23,42,0.04)]"
              : "bg-transparent border-b border-transparent"
          }`}
        >
          <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-5 sm:px-8">
            {/* Logo */}
            <div className="flex flex-1 items-center justify-start">
              <Link
                href="/"
                className="flex shrink-0 items-center gap-2.5 group"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              >
                <TelioLogo light />
                <span className="text-lg font-bold tracking-tight text-slate-950">
                  TELIO
                </span>
              </Link>
            </div>

            {/* Desktop nav */}
            <nav className="hidden md:flex shrink-0 items-center justify-center gap-8">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-sm font-medium text-slate-600 transition-colors duration-200 hover:text-slate-950"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            {/* Right side: lang switcher + CTA */}
            <div className="hidden md:flex flex-1 items-center justify-end gap-3.5">
              <div className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setLang("sk")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                    lang === "sk"
                      ? "bg-white text-slate-950 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  SK
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                    lang === "en"
                      ? "bg-white text-slate-950 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  EN
                </button>
              </div>

              <Link
                href="/newbookings"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center whitespace-nowrap rounded-xl bg-slate-950 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
              >
                Rezervačný systém
              </Link>
            </div>

            {/* Mobile: lang + hamburger */}
            <div className="flex flex-1 items-center justify-end gap-2.5 md:hidden">
              <div className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setLang("sk")}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition-all duration-150 cursor-pointer ${
                    lang === "sk"
                      ? "bg-white text-slate-950 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  SK
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition-all duration-150 cursor-pointer ${
                    lang === "en"
                      ? "bg-white text-slate-950 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  EN
                </button>
              </div>
              <button
                type="button"
                className="flex flex-col gap-1.5 rounded-lg border border-slate-200/80 bg-white p-2.5 text-slate-900 shadow-2xs"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Toggle menu"
              >
                <span
                  className="block h-0.5 w-4 rounded-full bg-slate-900 transition-all duration-200"
                  style={{ transform: menuOpen ? "rotate(45deg) translate(2.5px, 2.5px)" : "none" }}
                />
                <span
                  className="block h-0.5 w-4 rounded-full bg-slate-900 transition-all duration-200"
                  style={{ opacity: menuOpen ? 0 : 1 }}
                />
                <span
                  className="block h-0.5 w-4 rounded-full bg-slate-900 transition-all duration-200"
                  style={{ transform: menuOpen ? "rotate(-45deg) translate(2.5px, -2.5px)" : "none" }}
                />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Side Menu (Light Studio) */}
        <div
          className={`fixed inset-0 z-[1001] transition-all duration-300 ease-in-out md:hidden ${
            menuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
          }`}
        >
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
          />
          <div
            className={`absolute left-0 top-0 bottom-0 flex w-[85%] max-w-[320px] flex-col border-r border-slate-200 bg-white px-6 pb-8 pt-10 shadow-2xl transition-transform duration-300 ease-out ${
              menuOpen ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            <div className="mb-8 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <TelioLogo light />
                <span className="text-lg font-bold tracking-tight text-slate-950">TELIO</span>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                aria-label="Close menu"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <nav className="flex flex-col gap-2">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="flex h-12 items-center rounded-xl border border-slate-200/80 bg-[#FAFAF8] px-4 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </a>
              ))}
              <Link
                href="/newbookings"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex h-12 w-full items-center justify-center rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                onClick={() => setMenuOpen(false)}
              >
                Rezervačný systém
              </Link>
            </nav>

            <div className="mt-auto pt-8">
              <p className="text-center text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                © {year} TELIO · SLOVAKIA
              </p>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 transition-all duration-300 z-[100]`}
        style={{
          background: scrolled ? "rgba(5,5,8,0.92)" : "transparent",
          backdropFilter: scrolled ? "blur(24px)" : "none",
          borderBottom: scrolled ? "1px solid rgba(255,255,255,0.06)" : "1px solid transparent",
        }}
      >
        <div className="h-18 flex items-center justify-between" style={{ maxWidth: "80rem", margin: "0 auto", padding: "0 2rem", height: "68px" }}>
          {/* Logo */}
          <div className="flex-1 flex items-center justify-start">
            <Link 
              href="/" 
              className="flex items-center gap-2.5 group flex-shrink-0"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            >
              <TelioLogo />
              <span className="text-xl font-bold text-white" style={{ letterSpacing: "-0.02em" }}>
                TELIO
              </span>
            </Link>
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center justify-center gap-10 flex-shrink-0">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm transition-colors duration-200 hover:text-white"
                style={{ color: "var(--text-muted)" }}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right side: lang switcher + CTA */}
          <div className="hidden md:flex flex-1 items-center justify-end gap-4">
            {/* Language switcher */}
            <div className="lang-switcher-container flex items-center rounded-lg overflow-hidden">
              <button
                onClick={() => setLang("sk")}
                className="px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all duration-150"
                style={{
                  background: lang === "sk" ? "rgba(0,255,209,0.12)" : "transparent",
                  color: lang === "sk" ? "var(--cyan)" : "var(--text-muted)",
                }}
              >
                SK
              </button>
              <div className="w-[1px] h-[14px] bg-white/60" style={{ marginLeft: "16px", marginRight: "16px" }} />
              <button
                onClick={() => setLang("en")}
                className="px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all duration-150"
                style={{
                  background: lang === "en" ? "rgba(0,255,209,0.12)" : "transparent",
                  color: lang === "en" ? "var(--cyan)" : "var(--text-muted)",
                }}
              >
                EN
              </button>
            </div>

                        <Link
                          href="/newbookings"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary btn-nav font-semibold"
                        >
              Rezervačný systém
            </Link>
          </div>

          {/* Mobile: lang + hamburger */}
          <div className="md:hidden flex-1 flex flex-col items-end justify-center relative">
                        <div className="flex items-center justify-end gap-3">
            <div className="lang-switcher-container flex items-center rounded-md overflow-hidden">
              <button
                onClick={() => setLang("sk")}
                className="px-4 py-2 text-xs font-bold cursor-pointer transition-all duration-150"
                style={{
                  background: lang === "sk" ? "rgba(0,255,209,0.12)" : "transparent",
                  color: lang === "sk" ? "var(--cyan)" : "var(--text-muted)",
                }}
              >
                SK
              </button>
              <div className="w-[1px] h-[14px] bg-white/60" style={{ marginLeft: "16px", marginRight: "16px" }} />
              <button
                onClick={() => setLang("en")}
                className="px-4 py-2 text-xs font-bold cursor-pointer transition-all duration-150"
                style={{
                  background: lang === "en" ? "rgba(0,255,209,0.12)" : "transparent",
                  color: lang === "en" ? "var(--cyan)" : "var(--text-muted)",
                }}
              >
                EN
              </button>
            </div>
            <button
              className="flex flex-col gap-1.5 p-2"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Toggle menu"
            >
              <span className="block w-5 h-px bg-white transition-all duration-200"
                style={{ transform: menuOpen ? "rotate(45deg) translate(2px, 2px)" : "none" }} />
              <span className="block w-5 h-px bg-white transition-all duration-200"
                style={{ opacity: menuOpen ? 0 : 1 }} />
              <span className="block w-5 h-px bg-white transition-all duration-200"
                style={{ transform: menuOpen ? "rotate(-45deg) translate(2px, -2px)" : "none" }} />
            </button>
            </div>
          </div>
        </div>
      </header>

      




      {/* Mobile Side Menu */}
      <div
        className={`fixed inset-0 z-[1001] transition-all duration-500 ease-in-out md:hidden ${menuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
      >
        {/* Backdrop overlay */}
        <div
          className="absolute inset-0 bg-black/80 backdrop-blur-xl"
          onClick={() => setMenuOpen(false)}
        />

        <div
          className={`absolute left-0 top-0 bottom-0 w-[85%] max-w-[320px] bg-[#050508] border-r border-white/10 shadow-[20px_0_50px_rgba(0,0,0,0.5)] transition-transform duration-500 cubic-bezier(0.16, 1, 0.3, 1) ${menuOpen ? "translate-x-0" : "-translate-x-full"} overflow-hidden`}
        >
          <div className="flex flex-col h-full overflow-y-auto custom-scrollbar" style={{ paddingTop: "60px", paddingBottom: "30px", paddingLeft: "40px", paddingRight: "40px" }}>
            {/* Menu Header with Logo */}
            <div className="flex items-center justify-between shrink-0" style={{ marginBottom: "40px" }}>
              <div className="flex items-center gap-4">
                <TelioLogo />
                <span className="text-xl font-bold text-white tracking-tight">TELIO</span>
              </div>
              <button
                onClick={() => setMenuOpen(false)}
                className="p-2 text-white/50 hover:text-white transition-colors"
                aria-label="Close menu"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>

            {/* Nav Links */}
            <nav className="flex flex-col gap-4 shrink-0">
              {navLinks.map((link, i) => (
                <a
                  key={link.href}
                  href={link.href}
                  className={`group relative flex items-center justify-center px-6 rounded-xl transition-all duration-300 ${menuOpen ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-4"}`}
                  style={{
                    color: "white",
                    transitionDelay: `${150 + i * 50}ms`,
                    background: "rgba(255, 255, 255, 0.03)",
                    border: "1px solid rgba(255, 255, 255, 0.05)",
                    height: "56px"
                  }}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="relative z-10 font-semibold tracking-tight transition-colors uppercase text-base">{link.label}</span>
                  <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 to-purple-500/10 opacity-0 group-hover:opacity-100 transition-all duration-500 rounded-xl" />
                </a>
              ))}

                            {/* Reservation system button */}
                            <Link
                href="/newbookings"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary w-full rounded-xl flex items-center justify-center font-semibold text-base shadow-[0_0_20px_rgba(0,255,209,0.15)] transition-transform hover:scale-[1.02] active:scale-[0.98]"
                style={{ height: "56px" }}
                onClick={() => setMenuOpen(false)}
              >
                Rezervačný systém
              </Link>

            </nav>

            {/* Bottom Copyright */}
            <div className={`mt-auto pt-10 shrink-0 transition-all duration-500 delay-500 ${menuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}>
              <p className="text-center text-[10px] text-white/20 tracking-widest uppercase font-bold">
                © 2025 TELIO · SLOVAKIA
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function TelioLogo({ light = false }: { light?: boolean }) {
  if (light) {
    return (
      <svg width="30" height="30" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="#0B1120" />
        <rect x="5" y="12" width="2.5" height="4" rx="1.25" fill="#FFFFFF" />
        <rect x="9" y="9" width="2.5" height="10" rx="1.25" fill="#FFFFFF" />
        <rect x="13" y="6" width="2.5" height="16" rx="1.25" fill="#FFFFFF" />
        <rect x="17" y="9" width="2.5" height="10" rx="1.25" fill="#FFFFFF" />
        <rect x="21" y="12" width="2.5" height="4" rx="1.25" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg width="30" height="30" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="28" height="28" rx="7" fill="url(#logo-grad)" />
      <rect x="5" y="12" width="2.5" height="4" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="9" y="9" width="2.5" height="10" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="13" y="6" width="2.5" height="16" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="17" y="9" width="2.5" height="10" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <rect x="21" y="12" width="2.5" height="4" rx="1.25" fill="rgba(5,5,8,0.9)" />
      <defs>
        <linearGradient id="logo-grad" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00FFD1" /><stop offset="1" stopColor="#7B61FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}
