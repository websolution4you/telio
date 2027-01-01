"use client";

import { useLang } from "@/lib/i18n";
import { CheckCircle2, Cpu, PhoneIncoming } from "lucide-react";

const STEP_ICONS = [PhoneIncoming, Cpu, CheckCircle2];

export default function HowItWorks() {
  const { t } = useLang();

  return (
    <section id="how-it-works" className="bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Editorial left-aligned header */}
        <div className="mb-12 max-w-2xl sm:mb-16">
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            {t.howItWorks.badge}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] leading-[1.1] text-slate-950 sm:text-5xl">
            {t.howItWorks.h2a}{" "}
            <span className="text-slate-500">{t.howItWorks.h2b}</span>
          </h2>
        </div>

        {/* 3-column architectural steps */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 lg:gap-6">
          {t.howItWorks.steps.map((step, i) => {
            const Icon = STEP_ICONS[i] || CheckCircle2;
            return (
              <div
                key={step.number}
                className="flex flex-col rounded-2xl border border-slate-200/90 bg-[#FAFAF8] p-7 transition-colors hover:border-slate-300 sm:p-8"
              >
                <div className="mb-8 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-2xs">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-widest tabular-nums text-slate-400">
                    {t.howItWorks.step} {step.number}
                  </span>
                </div>

                <h3 className="text-lg font-semibold tracking-[-0.02em] text-slate-950 sm:text-xl">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  {step.description}
                </p>

                {step.detail ? (
                  <div className="mt-6 inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>{step.detail}</span>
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
