"use client";

import Image from "next/image";
import { useLang } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

export default function AboutUs() {
  const { t } = useLang();

  const team = [
    {
      id: "peto",
      name: t.aboutUs.peto.name,
      role: t.aboutUs.peto.role,
      description: t.aboutUs.peto.description,
      linkedin: t.aboutUs.peto.linkedin,
      image: "/team/peto.jpg",
    },
    {
      id: "kamil",
      name: t.aboutUs.kamil.name,
      role: t.aboutUs.kamil.role,
      description: t.aboutUs.kamil.description,
      linkedin: t.aboutUs.kamil.linkedin,
      image: "/team/kamil.jpg",
    },
  ];

  return (
    <section id="about-us" className="border-t border-slate-200/80 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Header */}
        <div className="mb-12 max-w-2xl sm:mb-16">
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            {t.aboutUs.badge}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] leading-[1.1] text-slate-950 sm:text-5xl">
            {t.aboutUs.h2a}{" "}
            <span className="text-slate-500">{t.aboutUs.h2b}</span>
          </h2>
          {t.aboutUs.intro ? (
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.aboutUs.intro}
            </p>
          ) : null}
        </div>

        {/* 2-column founder cards */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
          {team.map((member) => (
            <div
              key={member.id}
              className="flex flex-col gap-6 rounded-2xl border border-slate-200/90 bg-[#FAFAF8] p-6 sm:flex-row sm:items-start sm:p-8"
            >
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:h-28 sm:w-28">
                <Image
                  src={member.image}
                  alt={member.name}
                  fill
                  className="object-cover"
                />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-xl font-bold tracking-[-0.02em] text-slate-950">
                  {member.name}
                </h3>
                <div className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {member.role}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {member.description}
                </p>

                {member.linkedin ? (
                  <a
                    href={member.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent("click_social_link", {
                        platform: "linkedin",
                        profile: member.id,
                      })
                    }
                    className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-950"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                    </svg>
                    <span>LinkedIn</span>
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
