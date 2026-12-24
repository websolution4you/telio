import { SportType } from "./mockBookings";
import { DEFAULT_DISCOUNT_TIERS, DEFAULT_NTC_WINTER_PRICELIST, DiscountTier, NtcPricelist } from "./pricingTypes";
import { formatLocalDateKey } from "./pricelistValidation";

/**
 * Resolves the seasonal pricelist for a specific date (Date object or string).
 * If multiple pricelists match the date, the first matching is used.
 * If no pricelist matches (gap), it uses the fallback pricelist (Option 1A).
 */
export function getPricelistForDate(
  targetDate?: Date | string | null,
  pricelists?: NtcPricelist[]
): NtcPricelist {
  const list = pricelists && pricelists.length > 0 ? pricelists : [DEFAULT_NTC_WINTER_PRICELIST];
  const dateKey = formatLocalDateKey(targetDate || new Date());

  if (dateKey) {
    const matched = list.find((p) => p.validFrom <= dateKey && p.validTo >= dateKey);
    if (matched) return matched;
  }

  // Fallback (1A): return the currently active or first available
  const activeFallback = list.find((p) => p.isActive);
  return activeFallback || list[0] || DEFAULT_NTC_WINTER_PRICELIST;
}

export type NtcPricingResult = {
  totalPriceEur: number;
  originalPriceEur: number;
  priceBeforeMultisportEur: number;
  priceAfterMultisportEur: number;
  isMemberRate: boolean;
  baseHourlyRate: number;
  roleDiscountEur: number;
  userDiscountEur?: number;
  userDiscountTierId?: string;
  userDiscountTierName?: string;
  userDiscountPercent?: number;
  nonMemberSurchargeEur?: number;
  multisportDiscountEur: number;
  multisportCardsCount: number;
  formattedPrice: string;
};

const CUSTOM_DISCOUNT_TIER_PREFIX = "pct:";

/**
 * Parses a custom percentage discount tier ID (e.g. "pct:13" or "pct:12.5").
 * Returns a finite number in [0, 100] rounded to at most 2 decimals, or null if not a valid custom pct tier ID.
 */
export function parseCustomDiscountPercent(tierId?: string | null): number | null {
  if (typeof tierId !== "string") return null;
  const trimmed = tierId.trim();
  if (!trimmed.startsWith(CUSTOM_DISCOUNT_TIER_PREFIX)) return null;
  const rawNum = trimmed.slice(CUSTOM_DISCOUNT_TIER_PREFIX.length).replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(rawNum)) return null;
  const parsed = Number(rawNum);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Formats a validated percentage [0, 100] into a canonical discount_tier_id string.
 * 0% maps to "tier-base"; >0% maps to "pct:<percent>".
 */
export function formatDiscountTierIdFromPercent(percent: number): string {
  if (!Number.isFinite(percent) || percent <= 0) return "tier-base";
  const clamped = Math.min(100, Math.max(0, Math.round(percent * 100) / 100));
  return clamped <= 0 ? "tier-base" : `${CUSTOM_DISCOUNT_TIER_PREFIX}${clamped}`;
}

/**
 * Validates and parses a user-entered percentage discount (e.g. "13", "12,5", "0", "").
 */
export function parseDiscountPercentInput(
  raw: string | number | null | undefined
): { valid: true; percent: number; tierId: string } | { valid: false; error: string } {
  if (raw === null || raw === undefined) {
    return { valid: true, percent: 0, tierId: "tier-base" };
  }
  const str = String(raw).trim().replace(/%/g, "").trim().replace(",", ".");
  if (str === "") {
    return { valid: true, percent: 0, tierId: "tier-base" };
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(str)) {
    return { valid: false, error: "Zadajte platnú percentuálnu zľavu od 0 do 100 % (max. 2 desatinné miesta)." };
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { valid: false, error: "Zľava musí byť v rozsahu od 0 do 100 %." };
  }
  const rounded = Math.round(num * 100) / 100;
  return {
    valid: true,
    percent: rounded,
    tierId: formatDiscountTierIdFromPercent(rounded),
  };
}

/**
 * Resolves any stored discount_tier_id (custom "pct:X", legacy "tier-10", or pricelist custom tier)
 * into an effective DiscountTier object.
 */
export function resolveEffectiveDiscountTier(
  userDiscountTierId?: string | null,
  discountTiers?: DiscountTier[] | null
): DiscountTier {
  const customPct = parseCustomDiscountPercent(userDiscountTierId);
  if (customPct !== null) {
    if (customPct <= 0) {
      return {
        id: "tier-base",
        name: "Základná cena",
        isDefault: true,
        isPercentual: true,
        percentageOfBase: 100,
        discountPercent: 0,
      };
    }
    return {
      id: formatDiscountTierIdFromPercent(customPct),
      name: `Zľava ${customPct} %`,
      isPercentual: true,
      percentageOfBase: Math.max(0, Math.round((100 - customPct) * 100) / 100),
      discountPercent: customPct,
    };
  }

  const tiers = discountTiers && discountTiers.length > 0 ? discountTiers : DEFAULT_DISCOUNT_TIERS;
  if (userDiscountTierId) {
    const matched =
      tiers.find((t) => t.id === userDiscountTierId) ||
      DEFAULT_DISCOUNT_TIERS.find((t) => t.id === userDiscountTierId);
    if (matched) return matched;
  }

  return tiers.find((t) => t.isDefault) || tiers[0] || DEFAULT_DISCOUNT_TIERS[0];
}

/**
 * Returns the effective percentage discount [0..100] for a stored discount_tier_id.
 */
export function getEffectiveDiscountPercent(
  userDiscountTierId?: string | null,
  discountTiers?: DiscountTier[] | null
): number {
  const tier = resolveEffectiveDiscountTier(userDiscountTierId, discountTiers);
  if (!tier.isPercentual) return 0;
  const pct =
    typeof tier.discountPercent === "number"
      ? tier.discountPercent
      : Math.max(0, 100 - (tier.percentageOfBase ?? 100));
  return Math.min(100, Math.max(0, Math.round(pct * 100) / 100));
}

/**
 * Formats a human-readable label for a user's discount tier in admin UI / badges / exports.
 */
export function formatDiscountTierLabel(
  userDiscountTierId?: string | null,
  discountTiers?: DiscountTier[] | null
): string {
  const tier = resolveEffectiveDiscountTier(userDiscountTierId, discountTiers);
  if (tier.isPercentual) {
    const pct = getEffectiveDiscountPercent(userDiscountTierId, discountTiers);
    return pct > 0 ? `${pct} %` : "0 % (Základná cena)";
  }
  if (typeof tier.price60 === "number" && tier.price60 > 0) {
    return `${tier.name} (${tier.price60} €/h)`;
  }
  return tier.name;
}

/**
 * Normalizes court ID or sport string to a canonical NTC sport type.
 */
export function normalizeSport(sportOrCourtId: string): SportType {
  const lower = sportOrCourtId.toLowerCase();
  if (lower.startsWith("badminton")) return "badminton";
  if (lower.startsWith("tennis-clay") || lower.startsWith("clay")) return "tennis-clay";
  if (lower.startsWith("tennis")) return "tennis";
  if (lower.startsWith("squash")) return "squash";
  return "badminton";
}

/**
 * Returns hourly rate for a single 1-hour window according to NTC official pricing.
 */
export function getNtcHourlyRate(
  sport: SportType,
  hour: number,
  day: number | boolean, // 0=Ne, 1=Po, ..., 6=So or boolean isWeekend
  _hasCard: boolean = false,
  pricelist?: NtcPricelist
): number {
  const isWeekend = typeof day === "boolean" ? day : (day === 0 || day === 6);
  const activeList = pricelist || DEFAULT_NTC_WINTER_PRICELIST;
  if (activeList && activeList.intervals) {
    const matchingCandidates = activeList.intervals.filter((inv) => {
      const matchDay = typeof day === "number"
        ? inv.days.includes(day)
        : (isWeekend ? (inv.days.includes(6) || inv.days.includes(0)) : (!inv.days.includes(6) && !inv.days.includes(0)));
      return matchDay && hour >= inv.startHour && hour < inv.endHour;
    });

    if (matchingCandidates.length > 0) {
      // Prioritize more specific day rules (e.g. single day [1] overrides [1, 2, 3, 4, 5])
      matchingCandidates.sort((a, b) => a.days.length - b.days.length);
      const matching = matchingCandidates[0];
      if (matching && matching.prices && typeof (matching.prices as any)[sport] === "number") {
        return (matching.prices as any)[sport];
      }
    }

    // Safety fallback for accidental gaps: find closest interval for the same day type
    const sameDayIntervals = activeList.intervals.filter((inv) =>
      typeof day === "number"
        ? inv.days.includes(day)
        : (isWeekend ? (inv.days.includes(6) || inv.days.includes(0)) : (!inv.days.includes(6) && !inv.days.includes(0)))
    );
    if (sameDayIntervals.length > 0) {
      const closest = sameDayIntervals.reduce((prev, curr) => {
        const distPrev = Math.min(Math.abs(hour - prev.startHour), Math.abs(hour - prev.endHour));
        const distCurr = Math.min(Math.abs(hour - curr.startHour), Math.abs(hour - curr.endHour));
        return distCurr < distPrev ? curr : prev;
      });
      if (closest.prices && typeof (closest.prices as any)[sport] === "number") {
        return (closest.prices as any)[sport];
      }
    }
  }

  // Official NTC Winter Season 2026/2027 defaults
  if (isWeekend) {
    switch (sport) {
      case "badminton":
        return 14;
      case "tennis-clay":
        return 20;
      case "tennis":
        return 28;
      case "squash":
        return 11;
    }
  }

  // Weekdays (Monday - Friday)
  const isPeak = hour >= 16;

  switch (sport) {
    case "badminton":
      return isPeak ? 20 : 14;
    case "tennis-clay":
      return isPeak ? 25 : 20;
    case "tennis":
      return isPeak ? 39 : 29;
    case "squash":
      return isPeak ? 15 : 11;
  }
}

/**
 * Calculates exact NTC booking price for any sport, date/time, and duration.
 * Uses 15-minute slice precision across tariff boundaries, applies 2 € member card discount per reservation
 * plus any role discount, and finally MultiSport card discounts (1 card = 10% + 50%, 2 cards = 100%).
 */
export function calculateNtcBookingPrice(
  sportOrCourtId: string,
  startDate: Date | string,
  durationMinutes: number,
  hasCard: boolean = false,
  discountEurPerHour: number = 0,
  multisportCardsCount: number = 0,
  pricelist?: NtcPricelist,
  userDiscountTierId?: string | null
): NtcPricingResult {
  const normalizedSport = normalizeSport(sportOrCourtId);
  const start = typeof startDate === "string" ? new Date(startDate) : new Date(startDate);
  const duration = Math.max(15, durationMinutes);
  const slices = Math.round(duration / 15);

  let totalPrice = 0;
  let firstHourlyRate = 0;

  for (let i = 0; i < slices; i++) {
    const sliceTime = new Date(start.getTime() + i * 15 * 60 * 1000);
    const localParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Bratislava",
      weekday: "short",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(sliceTime);
    const weekday = localParts.find((part) => part.type === "weekday")?.value;
    const isWeekend = weekday === "Sat" || weekday === "Sun";
    const dayIndex =
      weekday === "Sun"
        ? 0
        : weekday === "Mon"
        ? 1
        : weekday === "Tue"
        ? 2
        : weekday === "Wed"
        ? 3
        : weekday === "Thu"
        ? 4
        : weekday === "Fri"
        ? 5
        : 6;
    const hour = Number(localParts.find((part) => part.type === "hour")?.value || 0);

    const hourlyRate = getNtcHourlyRate(normalizedSport, hour, dayIndex, hasCard, pricelist);
    if (i === 0) {
      firstHourlyRate = hourlyRate;
    }

    // 15-minute slice is 1/4 of the hourly rate
    totalPrice += hourlyRate / 4;
  }

  // Cenník platí pre všetkých (registrovaných).
  // Len neregistrovaní hráči majú príplatok +2 € na rezerváciu (nie naopak).
  const isRegistered = hasCard;
  const nonMemberSurchargeEur = !isRegistered ? (pricelist?.nonMemberSurchargeEur ?? 2.00) : 0.00;
  const basePriceWithSurcharge = totalPrice + nonMemberSurchargeEur;

  // Pridelená zľava na používateľa (vlastné percento "pct:X" alebo zľavová hladina z cenníka)
  const discountTiers = (pricelist?.discountTiers && pricelist.discountTiers.length > 0)
    ? pricelist.discountTiers
    : DEFAULT_DISCOUNT_TIERS;
  const activeTier = resolveEffectiveDiscountTier(userDiscountTierId, discountTiers);

  let userDiscountEur = 0;
  let userDiscountPercent = 0;
  let userDiscountTierName: string | undefined = undefined;

  if (activeTier) {
    userDiscountTierName = activeTier.name;
    if (activeTier.isPercentual) {
      userDiscountPercent = typeof activeTier.discountPercent === "number"
        ? activeTier.discountPercent
        : Math.max(0, 100 - (activeTier.percentageOfBase ?? 100));
      if (userDiscountPercent > 0) {
        userDiscountEur = Math.round((basePriceWithSurcharge * (userDiscountPercent / 100)) * 100) / 100;
      }
    } else if (typeof activeTier.price60 === "number" && activeTier.price60 > 0) {
      const fixedPriceForDuration = (activeTier.price60 * duration) / 60;
      userDiscountEur = Math.max(0, Math.round((basePriceWithSurcharge - fixedPriceForDuration) * 100) / 100);
    }
  }

  const afterUserDiscount = Math.max(0, basePriceWithSurcharge - userDiscountEur);

  // Role discount (ak má zľavu podľa roly, napr. tréner)
  const roleDiscount = Math.max(0, discountEurPerHour);
  const totalDiscount = Math.min(afterUserDiscount, roleDiscount);
  const roleDiscountEur = Math.round(totalDiscount * 100) / 100;

  const beforeMultisport = Math.max(0, afterUserDiscount - roleDiscountEur);
  const roundedBeforeMultisport = Math.round(beforeMultisport * 100) / 100;

  const validCards = Math.min(2, Math.max(0, Math.floor(multisportCardsCount || 0)));
  let multisportDiscountEur = 0;
  if (validCards === 1) {
    multisportDiscountEur = Math.round(roundedBeforeMultisport * 0.5 * 100) / 100;
  } else if (validCards >= 2) {
    multisportDiscountEur = roundedBeforeMultisport;
  }

  // MultiSport karta slúži ako informácia pre recepciu; z peňaženky/kreditu sa sťahuje štandardná plná cena rezervácie
  const finalTotal = roundedBeforeMultisport;
  const priceAfterMultisportEur = Math.max(0, Math.round((roundedBeforeMultisport - multisportDiscountEur) * 100) / 100);
  const roundedTotal = Math.round(finalTotal * 100) / 100;
  const roundedOriginal = Math.round(basePriceWithSurcharge * 100) / 100;

  return {
    totalPriceEur: roundedTotal,
    originalPriceEur: roundedOriginal,
    priceBeforeMultisportEur: roundedBeforeMultisport,
    priceAfterMultisportEur,
    isMemberRate: isRegistered,
    baseHourlyRate: firstHourlyRate,
    roleDiscountEur,
    userDiscountEur,
    userDiscountTierId: activeTier?.id,
    userDiscountTierName,
    userDiscountPercent,
    nonMemberSurchargeEur,
    multisportDiscountEur,
    multisportCardsCount: validCards,
    formattedPrice: `${roundedTotal.toFixed(2)} €`,
  };
}
