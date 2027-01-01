"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import {
  CarFront,
  Check,
  CheckCircle2,
  Scissors,
  Stethoscope,
  Trophy,
  UtensilsCrossed,
} from "lucide-react";

function getIndustryIcon(id: string) {
  switch (id) {
    case "sports-center":
      return Trophy;
    case "taxi":
      return CarFront;
    case "dental":
      return Stethoscope;
    case "pizza":
      return UtensilsCrossed;
    case "salon":
      return Scissors;
    default:
      return CheckCircle2;
  }
}

export default function UseCases() {
  const [active, setActive] = useState(0);
  const { t } = useLang();

  useEffect(() => {
    setActive(0);
  }, [t]);

  const cases = t.useCases.cases;
  const current = cases[active] || cases[0];
  const CurrentIcon = getIndustryIcon(current.id);

  return (
    <section id="use-cases" className="border-t border-slate-200/80 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Header */}
        <div className="mb-10 max-w-2xl sm:mb-12">
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            {t.useCases.badge}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] leading-[1.1] text-slate-950 sm:text-5xl">
            {t.useCases.h2a}{" "}
            <span className="text-slate-500">{t.useCases.h2b}</span>
          </h2>
        </div>

        {/* Clean industry tabs */}
        <div className="mb-8 flex flex-wrap gap-2 sm:mb-10">
          {cases.map((c, i) => {
            const TabIcon = getIndustryIcon(c.id);
            const isActive = active === i;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActive(i)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all duration-150 sm:text-sm cursor-pointer ${
                  isActive
                    ? "bg-slate-950 text-white shadow-xs"
                    : "border border-slate-200/90 bg-[#FAFAF8] text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                }`}
              >
                <TabIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="whitespace-nowrap">{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Showcase panel */}
        <div
          key={`${active}-${t.useCases.badge}`}
          className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-slate-200/90 bg-[#FAFAF8] p-6 sm:p-10 lg:grid-cols-12 lg:gap-12"
        >
          {/* Left — Details */}
          <div className="lg:col-span-6">
            <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-900 shadow-2xs">
              <CurrentIcon className="h-5 w-5" strokeWidth={1.75} />
            </div>

            <h3 className="text-2xl font-bold tracking-[-0.025em] leading-tight text-slate-950 sm:text-3xl">
              {current.title}
            </h3>

            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              {current.description}
            </p>

            <ul className="mt-7 space-y-3">
              {current.features.map((f, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-slate-800">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                  <span className="leading-snug">{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right — Call simulation card (visible on mobile & desktop) */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_16px_40px_-20px_rgba(15,23,42,0.12)] sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {t.useCases.liveLabel}
                  </span>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                  {current.label}
                </span>
              </div>

              <div className="space-y-3">
                {current.callSample.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${msg.role === "ai" ? "justify-start" : "justify-end"}`}
                  >
                    {msg.role === "ai" ? (
                      <div className="flex max-w-[88%] items-start gap-2.5">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-[11px] font-bold text-white">
                          T
                        </div>
                        <div className="rounded-2xl rounded-tl-xs bg-slate-950 px-4 py-2.5 text-sm leading-relaxed text-white">
                          {msg.text}
                        </div>
                      </div>
                    ) : (
                      <div className="max-w-[85%] rounded-2xl rounded-tr-xs border border-slate-200/70 bg-slate-100 px-4 py-2.5 text-sm leading-relaxed text-slate-800">
                        {msg.text}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-3.5 text-xs font-medium text-slate-600">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{t.useCases.actionLine}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
