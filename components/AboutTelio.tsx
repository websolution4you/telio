"use client";

import { useLang } from "@/lib/i18n";

export default function AboutTelio() {
  const { t } = useLang();

  return (
    <section id="about-telio" className="border-t border-slate-200/80 bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          <div className="lg:col-span-5">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
              {t.aboutTelio.badge}
            </div>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] leading-[1.1] text-slate-950 sm:text-4xl">
              {t.aboutTelio.title}
            </h2>
          </div>

          <div className="lg:col-span-7">
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.aboutTelio.text}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
