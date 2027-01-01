"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { Plus } from "lucide-react";
import { SpotlightGrid, SpotlightOverlay } from "@/components/SpotlightCard";

const FAQ_CONTENT = {
  sk: {
    badge: "Časté otázky",
    h2a: "Všetko podstatné,",
    h2b: "jasne a bez omáčok.",
    sub: "Najčastejšie otázky firiem a prevádzok pred nasadením hlasového asistenta Telio.",
    items: [
      {
        q: "Čo je AI hlasový asistent a telefonický asistent Telio?",
        a: "Telio je slovenský autonómny AI hlasový asistent a telefonický operátor pre firmy. Zdvihne každý prichádzajúci hovor 24/7 v prirodzenej slovenčine, odpovedá na otázky zákazníkov, vytvára rezervácie a spracováva objednávky bez potreby ľudskej obsluhy.",
      },
      {
        q: "Ako fungujú AI rezervácie cez telefón?",
        a: "Zákazník zavolá na telefónne číslo firmy, Telio s ním v reči preberie požadovanú službu a termín, overí voľnú kapacitu v reálnom čase v prepojenom kalendári alebo rezervačnom systéme a termín okamžite zapíše. Zákazníkovi obratom odošle SMS alebo WhatsApp potvrdenie.",
      },
      {
        q: "Ako Telio prijíma a spracováva AI objednávky?",
        a: "Pri gastro prevádzkach alebo donáške Telio zaznamená vybrané jedlá z menu a adresu doručenia, ktorú overí cez Google Maps. Vypočíta predpokladaný čas doručenia a objednávku okamžite odošle do kuchyne alebo personálu.",
      },
      {
        q: "Pre aké firmy a prevádzky je Telio vhodné?",
        a: "Telio je ideálne pre kliniky a zubárov (virtuálna recepčná), športové centrá a kurty (rezervačný systém pre tenis, bedminton, squash), pizzerie a reštaurácie (AI objednávky), taxislužby (dispečing trás) a kadernícke salóny.",
      },
      {
        q: "Hovorí Telio prirodzene po slovensky?",
        a: "Áno, Telio hovorí plynulou, prirodzenou slovenčinou bez robotického prízvuku. Rozpoznáva slovenské názvy miest, ulíc, slangové výrazy a dokáže pohotovo reagovať do dvoch sekúnd.",
      },
      {
        q: "Koľko stojí AI hlasový asistent Telio a je možné ho vyskúšať zadarmo?",
        a: "Telio ponúka bezplatnú 14-dňovú skúšobnú dobu bez nutnosti zadávať platobnú kartu. Ceny začínajú od 50 € mesačne za balík Starter, 99 € mesačne za balík Business a 400 € mesačne za balík Enterprise.",
      },
      {
        q: "Ako dlho trvá prispôsobenie a nasadenie hlasového asistenta Telio pre konkrétnu prevádzku?",
        a: "Dĺžka nasadenia sa líši podľa náročnosti vašej prevádzky a požadovaných prepojení (napríklad kalendár, ponuka služieb či rezervačný systém) — kompletné prispôsobenie na mieru spravidla trvá od 5 dní do 2 týždňov.",
      },
    ],
  },
  en: {
    badge: "FAQ",
    h2a: "Everything you need,",
    h2b: "clear and upfront.",
    sub: "The most common questions from businesses before deploying the Telio voice assistant.",
    items: [
      {
        q: "What is the Telio AI voice and phone assistant?",
        a: "Telio is an autonomous AI voice assistant and phone operator for businesses. It answers every incoming call 24/7 in natural Slovak and English, answers customer questions, creates bookings, and processes orders without human intervention.",
      },
      {
        q: "How do AI phone bookings work?",
        a: "A customer calls your business phone number, Telio discusses the requested service and time in natural speech, checks real-time availability in your connected calendar or booking system, and records the slot immediately—sending an instant SMS or WhatsApp confirmation.",
      },
      {
        q: "How does Telio take and process AI orders?",
        a: "For restaurants and delivery services, Telio captures selected menu items and the delivery address verified via Google Maps, calculates the estimated delivery time, and dispatches the order straight to your kitchen or staff.",
      },
      {
        q: "Which businesses and venues is Telio built for?",
        a: "Telio is ideal for clinics and dentists (virtual receptionist), sports centers and courts (booking system for tennis, badminton, squash), pizzerias and restaurants (AI orders), taxi services (route dispatch), and hair or beauty salons.",
      },
      {
        q: "Does Telio speak natural Slovak?",
        a: "Yes. Telio speaks fluent, natural Slovak without a robotic accent, recognizes Slovak city names, street names, and everyday phrasing, and responds in under two seconds.",
      },
      {
        q: "How much does Telio cost and can I try it for free?",
        a: "Telio includes a 14-day free trial with no credit card required. Plans start at 50 € / month for Starter, 99 € / month for Business, and 400 € / month for Enterprise.",
      },
      {
        q: "How long does it take to customize and deploy the Telio voice assistant for a specific business?",
        a: "Deployment time varies depending on the complexity of your operations and integrations (such as calendars, service menus, or booking systems) — full custom setup typically takes from 5 days to 2 weeks.",
      },
    ],
  },
} as const;

export default function Faq() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const { lang } = useLang();

  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setInView(true);
      },
      { threshold: 0.06 }
    );
    if (sectionRef.current) obs.observe(sectionRef.current);
    return () => obs.disconnect();
  }, []);

  const copy = lang === "en" ? FAQ_CONTENT.en : FAQ_CONTENT.sk;

  return (
    <section
      id="faq"
      ref={sectionRef}
      className="relative overflow-hidden"
      style={{
        paddingTop: "var(--sp-section-py)",
        paddingBottom: "var(--sp-section-py)",
      }}
    >
      {/* Subtle ambient glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 65% 50% at 50% 50%, rgba(0,255,209,0.04) 0%, rgba(123,97,255,0.04) 45%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-4xl px-4 sm:px-6">
        {/* Header */}
        <div
          className={`flex flex-col items-center text-center transition-all duration-700 ${
            inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
          style={{ marginBottom: "clamp(2.25rem, 5vw, 3.5rem)" }}
        >
          <div
            className="inline-block text-xs font-semibold tracking-widest uppercase px-4 py-2 rounded-lg"
            style={{
              color: "var(--cyan)",
              background: "rgba(0,255,209,0.07)",
              border: "1px solid rgba(0,255,209,0.18)",
              marginBottom: "1.25rem",
            }}
          >
            {copy.badge}
          </div>
          <h2
            className="font-extrabold text-white"
            style={{
              fontSize: "clamp(1.85rem, 4.5vw, 3.35rem)",
              letterSpacing: "-0.03em",
              lineHeight: 1.12,
              marginBottom: "1.1rem",
            }}
          >
            {copy.h2a}
            <br />
            <span className="text-gradient">{copy.h2b}</span>
          </h2>
          <p
            className="max-w-3xl px-2 text-sm sm:text-base lg:whitespace-nowrap"
            style={{ color: "var(--text-muted)", lineHeight: 1.7 }}
          >
            {copy.sub}
          </p>
        </div>

        {/* Modern Interactive Accordion */}
        <SpotlightGrid className="flex flex-col gap-3.5">
          {copy.items.map((item, idx) => {
            const isOpen = openIndex === idx;
            const num = String(idx + 1).padStart(2, "0");

            return (
              <div
                key={item.q}
                data-spotlight-card
                className={`group/spot relative rounded-2xl transition-all duration-500 ${
                  inView
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-6"
                }`}
                style={{
                  transitionDelay: `${idx * 60}ms`,
                  background: isOpen
                    ? "rgba(15, 16, 28, 0.94)"
                    : "rgba(12, 12, 20, 0.78)",
                  border: isOpen
                    ? "1px solid rgba(0, 255, 209, 0.28)"
                    : "1px solid var(--border)",
                  boxShadow: isOpen
                    ? "0 14px 40px rgba(0, 0, 0, 0.45), 0 0 28px rgba(0, 255, 209, 0.06)"
                    : "none",
                }}
              >
                <SpotlightOverlay />

                {/* Active left gradient accent indicator */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-r-full transition-opacity duration-300"
                  style={{
                    opacity: isOpen ? 1 : 0,
                    background:
                      "linear-gradient(180deg, var(--cyan) 0%, #7B61FF 100%)",
                  }}
                />

                <button
                  type="button"
                  onClick={() =>
                    setOpenIndex((prev) => (prev === idx ? null : idx))
                  }
                  aria-expanded={isOpen}
                  className="relative z-10 w-full flex items-center justify-between gap-3 sm:gap-4 text-left px-4 py-3.5 sm:px-7 sm:py-5 cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <span
                      className="font-mono text-[11px] sm:text-xs font-bold shrink-0 px-2 py-1 sm:px-2.5 rounded-lg transition-colors duration-200"
                      style={{
                        color: isOpen ? "var(--cyan)" : "var(--text-muted)",
                        background: isOpen
                          ? "rgba(0, 255, 209, 0.1)"
                          : "rgba(255, 255, 255, 0.04)",
                        border: isOpen
                          ? "1px solid rgba(0, 255, 209, 0.22)"
                          : "1px solid rgba(255, 255, 255, 0.06)",
                      }}
                    >
                      {num}
                    </span>
                    <span
                      className={`text-[13.5px] sm:text-base font-semibold leading-snug transition-colors duration-200 ${
                        isOpen
                          ? "text-white"
                          : "text-white/90 group-hover/spot:text-white"
                      }`}
                    >
                      {item.q}
                    </span>
                  </div>

                  <span
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl shrink-0 flex items-center justify-center transition-all duration-300"
                    style={{
                      background: isOpen
                        ? "linear-gradient(135deg, rgba(0,255,209,0.18), rgba(123,97,255,0.22))"
                        : "rgba(255, 255, 255, 0.04)",
                      border: isOpen
                        ? "1px solid rgba(0, 255, 209, 0.32)"
                        : "1px solid rgba(255, 255, 255, 0.08)",
                      color: isOpen ? "var(--cyan)" : "var(--text-muted)",
                      transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </span>
                </button>

                {/* Smooth CSS Grid height animation */}
                <div
                  className="relative z-10 grid transition-[grid-template-rows,opacity] duration-300 ease-out"
                  style={{
                    gridTemplateRows: isOpen ? "1fr" : "0fr",
                    opacity: isOpen ? 1 : 0,
                  }}
                >
                  <div className="overflow-hidden">
                    <div
                      className="px-4 pb-4 sm:px-7 sm:pb-6 sm:pl-[4.75rem] text-[13.5px] sm:text-sm leading-relaxed"
                      style={{ color: "var(--text-muted)", lineHeight: 1.75 }}
                    >
                      {item.a}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </SpotlightGrid>
      </div>
    </section>
  );
}
