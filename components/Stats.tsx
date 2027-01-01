"use client";

import { useLang } from "@/lib/i18n";

export default function Stats() {
  const { t } = useLang();

  return (
    <section className="border-y border-slate-200/80 bg-[#FAFAF8]">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {t.stats.map((s, i) => (
            <div
              key={i}
              className={`px-4 py-8 sm:px-8 sm:py-12 ${
                i >= 2 ? "border-t border-slate-200/80 lg:border-t-0" : ""
              } ${
                i % 2 === 1 ? "border-l border-slate-200/80" : ""
              } ${
                i === 2 ? "lg:border-l lg:border-slate-200/80" : ""
              }`}
            >
              <div className="text-3xl font-bold tracking-[-0.04em] tabular-nums text-slate-950 sm:text-4xl lg:text-5xl">
                {s.value}
              </div>
              <div className="mt-2.5 text-sm font-semibold text-slate-900">
                {s.label}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {s.sub}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
