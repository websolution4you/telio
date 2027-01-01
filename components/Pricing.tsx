"use client";

import { useLang } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import { ArrowRight, Check } from "lucide-react";

export default function Pricing() {
  const { t } = useLang();

  return (
    <section id="pricing" className="border-t border-slate-200/80 bg-[#FAFAF8] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Centered editorial header */}
        <div className="mx-auto mb-12 max-w-2xl text-center sm:mb-16">
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            {t.pricing.badge}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] leading-[1.1] text-slate-950 sm:text-5xl">
            {t.pricing.h2a}{" "}
            <span className="text-slate-500">{t.pricing.h2b}</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            {t.pricing.sub}
          </p>
        </div>

        {/* 3-column equal-height pricing grid */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3">
          {t.pricing.plans.map((plan) => {
            const isHighlighted = Boolean(plan.highlighted);
            return (
              <div
                key={plan.name}
                className={`relative flex flex-col rounded-2xl p-7 sm:p-8 transition-all ${
                  isHighlighted
                    ? "border border-slate-900 bg-[#0B1120] text-white shadow-[0_24px_60px_-20px_rgba(11,17,32,0.35)]"
                    : "border border-slate-200/90 bg-white text-slate-950 hover:border-slate-300"
                }`}
              >
                {/* Plan top row */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`text-xs font-semibold uppercase tracking-widest ${
                      isHighlighted ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    {plan.name}
                  </div>
                  {plan.badge ? (
                    <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-950">
                      {plan.badge}
                    </span>
                  ) : null}
                </div>

                {/* Price */}
                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-[-0.04em] tabular-nums sm:text-5xl">
                    {plan.price}
                  </span>
                  <span
                    className={`text-sm font-medium ${
                      isHighlighted ? "text-slate-400" : "text-slate-500"
                    }`}
                  >
                    {plan.priceSub}
                  </span>
                </div>

                <p
                  className={`mt-3 min-h-[2.75rem] text-sm leading-relaxed ${
                    isHighlighted ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {plan.description}
                </p>

                <div
                  className={`my-6 h-px w-full ${
                    isHighlighted ? "bg-white/10" : "bg-slate-200/80"
                  }`}
                />

                {/* Features */}
                <ul className="mb-8 flex flex-1 flex-col gap-3.5">
                  {plan.features.map((f, j) => (
                    <li key={j} className="flex items-start gap-3 text-sm">
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          isHighlighted
                            ? "bg-white/10 text-white"
                            : "bg-slate-100 text-slate-900"
                        }`}
                      >
                        <Check className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                      <span
                        className={`leading-snug ${
                          isHighlighted ? "text-slate-200" : "text-slate-700"
                        }`}
                      >
                        {f}
                      </span>
                    </li>
                  ))}
                </ul>

                {plan.note ? (
                  <div
                    className={`mb-5 rounded-xl border px-3.5 py-2.5 text-center text-xs ${
                      isHighlighted
                        ? "border-white/10 bg-white/5 text-slate-300"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    {plan.note}
                  </div>
                ) : null}

                {/* CTA */}
                <a
                  href="#waitlist"
                  onClick={() =>
                    trackEvent("select_pricing_plan", {
                      plan_name: plan.name,
                      plan_price: plan.price,
                    })
                  }
                  className={`mt-auto inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold transition active:scale-[0.98] ${
                    isHighlighted
                      ? "bg-white text-slate-950 hover:bg-slate-100"
                      : "bg-slate-950 text-white hover:bg-slate-800"
                  }`}
                >
                  <span>{plan.cta}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            );
          })}
        </div>

        {/* Footer notes */}
        <div className="mt-10 text-center">
          <p className="text-sm text-slate-600">
            {t.pricing.trialNote}{" "}
            <span className="font-semibold text-slate-950">{t.pricing.trialBold}</span>
            {t.pricing.trialEnd}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {t.pricing.activationNote}
          </p>
        </div>
      </div>
    </section>
  );
}
