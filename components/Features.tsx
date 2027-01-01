"use client";

import { useLang } from "@/lib/i18n";
import { CalendarDays, MapPin, MessageSquareText, Mic } from "lucide-react";

const FEATURE_ICONS = [Mic, CalendarDays, MapPin, MessageSquareText];

export default function Features() {
  const { t } = useLang();

  return (
    <section id="features" className="border-t border-slate-200/80 bg-[#FAFAF8] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Header */}
        <div className="mb-12 max-w-2xl sm:mb-16">
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            {t.features.badge}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] leading-[1.1] text-slate-950 sm:text-5xl">
            {t.features.h2a}{" "}
            <span className="text-slate-500">{t.features.h2b}</span>
          </h2>
          {t.features.sub ? (
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              {t.features.sub}
            </p>
          ) : null}
        </div>

        {/* 4-column feature grid */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {t.features.items.map((f, i) => {
            const Icon = FEATURE_ICONS[i] || Mic;
            return (
              <div
                key={f.title}
                className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-6 transition-all duration-200 hover:border-slate-300 hover:shadow-sm sm:p-7"
              >
                <div className="mb-6 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="text-base font-semibold tracking-[-0.015em] text-slate-950">
                  {f.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {f.description}
                </p>
                {f.badge ? (
                  <div className="mt-5 inline-flex w-fit items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700">
                    {f.badge}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
