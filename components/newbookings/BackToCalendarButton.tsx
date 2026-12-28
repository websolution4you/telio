"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";

export default function BackToCalendarButton({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const [clicked, setClicked] = useState(false);

  return (
    <Link
      href="/newbookings"
      onClick={() => setClicked(true)}
      className={`group inline-flex items-center gap-2 rounded-xl border font-bold transition-all duration-150 select-none cursor-pointer active:scale-[0.94] active:translate-y-[1px] ${
        compact ? "px-3.5 py-2 text-xs sm:text-sm" : "px-4 py-2.5 text-xs sm:text-sm"
      } ${
        clicked
          ? "scale-[0.96] translate-y-[1px] border-slate-300 bg-slate-100 text-slate-950 shadow-inner"
          : "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
      } ${className}`}
    >
      {clicked ? (
        <Loader2 className="h-4 w-4 animate-spin text-slate-700 shrink-0" />
      ) : (
        <ArrowLeft className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5 group-active:-translate-x-1" />
      )}
      <span>Späť na kalendár</span>
    </Link>
  );
}
