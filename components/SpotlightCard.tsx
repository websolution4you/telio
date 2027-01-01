"use client";

import { useRef, type HTMLAttributes, type PointerEvent } from "react";

export function SpotlightGrid({
  children,
  className = "",
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const gridRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      const container = gridRef.current;
      if (!container) return;
      const cards = container.querySelectorAll<HTMLElement>("[data-spotlight-card]");
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--spot-x", `${clientX - rect.left}px`);
        card.style.setProperty("--spot-y", `${clientY - rect.top}px`);
        card.style.setProperty("--spot-active", "1");
      });
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const container = gridRef.current;
    if (!container) return;
    const cards = container.querySelectorAll<HTMLElement>("[data-spotlight-card]");
    cards.forEach((card) => {
      card.style.setProperty("--spot-active", "0");
    });
  };

  return (
    <div
      ref={gridRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={className}
      {...rest}
    >
      {children}
    </div>
  );
}

export function SpotlightOverlay() {
  return (
    <>
      {/* Proximity 1px glowing border ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300 z-10"
        style={{
          opacity: "var(--spot-active, 0)" as unknown as number,
          padding: "1px",
          background:
            "radial-gradient(260px circle at var(--spot-x, -999px) var(--spot-y, -999px), rgba(0, 255, 209, 0.55), rgba(123, 97, 255, 0.35) 45%, transparent 75%)",
          WebkitMask:
            "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />
      {/* Subtle hovered surface sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100 z-0"
        style={{
          background:
            "radial-gradient(300px circle at var(--spot-x, -999px) var(--spot-y, -999px), rgba(0, 255, 209, 0.08), rgba(123, 97, 255, 0.05) 50%, transparent 78%)",
        }}
      />
    </>
  );
}
