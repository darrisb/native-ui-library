/**
 * Pure data helpers shared by the KPI and chart components.
 *
 * No DOM lives here: every function is side-effect free so both components
 * (and their tests) can call them directly. The parsing contract mirrors the
 * renderer's data-source conventions — components read a serialized JSON
 * array from the `data-bound-rows` attribute and never fetch on their own.
 */

/**
 * Parses the serialized row payload from a component attribute.
 *
 * Returns `[]` when the attribute is `null`, is not valid JSON, or does not
 * parse to a JSON array. Items that are not plain objects (numbers, strings,
 * nulls, nested arrays) are skipped rather than failing the whole parse, so a
 * partially malformed payload still renders its valid rows.
 *
 * @param attr The raw attribute value, typically `data-bound-rows`.
 */
export function parseRows(attr: string | null): Record<string, unknown>[] {
  if (attr === null) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(attr);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const rows: Record<string, unknown>[] = [];
  for (const item of parsed) {
    if (
      item !== null &&
      typeof item === "object" &&
      !Array.isArray(item)
    ) {
      rows.push(item as Record<string, unknown>);
    }
  }
  return rows;
}

/**
 * Coerces a row value into a finite number.
 *
 * Accepts finite numbers and numeric strings — the API serializes very large
 * whole numbers as strings to stay JSON-safe, so `"9007199254740993000"` is a
 * valid chart value. Booleans, null, undefined, objects and anything
 * non-numeric become `null`, which callers treat as "no data".
 *
 * @param value The raw value from a parsed row.
 */
export function toNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Value formats supported by chart and KPI components. */
export type ChartValueFormat = "number" | "currency" | "percent";

/**
 * How a value is rendered: the exact, full number or a compact abbreviation.
 * Tooltips and KPI values use `"exact"` (the default) so users can read the
 * precise figure; axis tick labels use `"compact"` so one axis keeps a single
 * abbreviation style instead of mixing `"$500,000.00"` with `"$1M"`.
 */
export type ValueStyle = "exact" | "compact";

/** Threshold above which the compact style switches to compact notation. */
const COMPACT_THRESHOLD = 1_000;

/**
 * Formats a numeric value for display using `Intl.NumberFormat("en-US")`.
 *
 * The `"exact"` style (the default) always shows the full number:
 * - `number`   → grouped decimal with up to 2 decimals, e.g. `1234.567` →
 *   `"1,234.57"`
 * - `currency` → currency string with exactly 2 decimals, e.g.
 *   `18368749.06` → `"$18,368,749.06"`
 * - `percent`  → ratio as a percentage with up to 1 decimal, e.g. `0.25` →
 *   `"25%"`, `0.256` → `"25.6%"`
 *
 * The `"compact"` style keeps plain values below 1,000 and uses compact
 * notation at or above 1,000 (in magnitude), e.g. `18400` → `"18.4K"`,
 * `500000` → `"$500K"`, `1500000` → `"$1.5M"`. Below 1,000, compact currency
 * drops the exact style's forced decimals — `0` → `"$0"`, `5` → `"$5"`,
 * `12.5` → `"$12.5"`, with at most one decimal place — while `number` and
 * `percent` are unchanged.
 *
 * @param value    The numeric value to format.
 * @param format   The display format.
 * @param currency ISO currency code, only used by the `currency` format.
 * @param style    Whether to show the exact number or compact notation.
 */
export function formatValue(
  value: number,
  format: ChartValueFormat,
  currency = "USD",
  style: ValueStyle = "exact",
): string {
  const useCompact = style === "compact" && Math.abs(value) >= COMPACT_THRESHOLD;

  if (format === "percent") {
    const formatter = new Intl.NumberFormat("en-US", {
      style: "percent",
      ...(useCompact
        ? { notation: "compact" as const, maximumSignificantDigits: 3 }
        : { maximumFractionDigits: 1 }),
    });
    return formatter.format(value);
  }

  if (format === "currency") {
    // Compact style keeps small values plain but drops the exact style's
    // forced decimals: $0, $5, $12.5 — at most one decimal place. The exact
    // style still always shows exactly two decimals.
    const formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      ...(useCompact
        ? { notation: "compact" as const, maximumSignificantDigits: 3 }
        : style === "compact"
          ? { minimumFractionDigits: 0, maximumFractionDigits: 1 }
          : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    });
    return formatter.format(value);
  }

  const formatter = new Intl.NumberFormat(
    "en-US",
    useCompact
      ? { notation: "compact", maximumSignificantDigits: 3 }
      : { maximumFractionDigits: 2 },
  );
  return formatter.format(value);
}

/**
 * Rounds a raw step size up to a "nice" value: 1, 2, 2.5 or 5 times a power
 * of ten. Used by {@link niceTicks}; not exported as part of the component
 * contract.
 */
function niceStep(rawStep: number): number {
  if (!Number.isFinite(rawStep) || rawStep <= 0) {
    return 1;
  }
  const exponent = Math.floor(Math.log10(rawStep));
  let magnitude = Math.pow(10, exponent);
  // Math.pow underflows to 0 for exponents below -323; the smallest positive
  // double keeps denormal step sizes usable.
  if (magnitude === 0) {
    magnitude = Number.MIN_VALUE;
  }
  const normalized = rawStep / magnitude;

  let factor: number;
  if (normalized <= 1) {
    factor = 1;
  } else if (normalized <= 2) {
    factor = 2;
  } else if (normalized <= 2.5) {
    factor = 2.5;
  } else if (normalized <= 5) {
    factor = 5;
  } else {
    factor = 10;
  }
  return factor * magnitude;
}

/**
 * Floor/ceil helpers that tolerate floating point noise so values that are
 * exact multiples of `step` (like `0.6` with step `0.2`) snap cleanly.
 */
function floorToStep(value: number, step: number): number {
  const quotient = value / step;
  const nearest = Math.round(quotient);
  const tolerance = 1e-9 * Math.max(1, Math.abs(quotient));
  if (Math.abs(quotient - nearest) < tolerance) {
    return nearest;
  }
  return Math.floor(quotient);
}

function ceilToStep(value: number, step: number): number {
  const quotient = value / step;
  const nearest = Math.round(quotient);
  const tolerance = 1e-9 * Math.max(1, Math.abs(quotient));
  if (Math.abs(quotient - nearest) < tolerance) {
    return nearest;
  }
  return Math.ceil(quotient);
}

/**
 * Computes evenly spaced, "round" tick values covering `min..max`.
 *
 * The step is always 1, 2, 2.5 or 5 times a power of ten, so axis labels stay
 * human-friendly. Ticks always span at least the requested range, and 0 is
 * always included when `min <= 0 <= max` (0 is a multiple of every step).
 *
 * A degenerate range (`min === max`) is padded around the value so the
 * result still contains at least two ticks.
 *
 * @param min   The smallest data value on the axis.
 * @param max   The largest data value on the axis.
 * @param count Target number of step intervals (default 5).
 * @returns Ascending tick values; `[]` for non-finite input.
 */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return [];
  }

  let lo = Math.min(min, max);
  let hi = Math.max(min, max);
  const intervals = Math.max(1, Math.floor(count));

  // A zero-width range is padded with one magnitude of breathing room so the
  // normal pipeline still yields several round ticks. Widening away from
  // zero overflows past the largest finite double for magnitudes near
  // Number.MAX_VALUE, so when the padded bounds are not finite the range
  // widens toward zero only.
  let range = hi - lo;
  if (range === 0) {
    const pad = Math.abs(lo) || 1;
    const paddedLo = lo - pad;
    const paddedHi = hi + pad;
    if (
      Number.isFinite(paddedLo) &&
      Number.isFinite(paddedHi) &&
      paddedHi > paddedLo
    ) {
      lo = paddedLo;
      hi = paddedHi;
    } else if (lo < 0) {
      hi = lo + pad / 2;
    } else {
      lo = hi - pad / 2;
    }
    range = hi - lo;
  }

  // `range / intervals` can underflow to 0 for denormal ranges; deriving the
  // step from the range itself keeps tiny windows multi-tick.
  let rawStep = range / intervals;
  if (!Number.isFinite(rawStep)) {
    // `hi - lo` overflows to Infinity for finite endpoints of opposite sign
    // near ±Number.MAX_VALUE. Splitting each endpoint across the interval
    // count keeps the difference finite so the step still spans the range.
    rawStep = hi / intervals - lo / intervals;
    if (!Number.isFinite(rawStep)) {
      // Only reachable with an interval count of 1, where the true span
      // itself exceeds the double range; half the larger magnitude keeps
      // the indices bounded while the ticks still cover both endpoints.
      rawStep = Math.max(Math.abs(hi), Math.abs(lo)) / 2;
    }
  }
  const step = niceStep(rawStep === 0 && range > 0 ? range : rawStep);
  if (step <= 0) {
    return [];
  }

  const firstIndex = floorToStep(lo, step);
  const lastIndex = ceilToStep(hi, step);

  const ticks: number[] = [];
  // Hard cap guards against pathological inputs producing runaway loops.
  const maxTicks = Math.max(intervals * 4, 100);
  for (let index = firstIndex; index <= lastIndex; index++) {
    if (ticks.length >= maxTicks) {
      return [];
    }
    const raw = index * step;
    if (!Number.isFinite(raw)) {
      // Only a boundary tick can overflow, and only for magnitudes near
      // ±Number.MAX_VALUE; clamp it so the axis still covers the data.
      ticks.push(raw > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE);
      continue;
    }
    // Round away floating point dust from index * step (0.30000000000000004).
    ticks.push(Number(raw.toPrecision(12)));
  }
  return ticks;
}

/** Month abbreviations for {@link formatCategory}; index 0 is January. */
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Number of days in a calendar month, accounting for leap years.
 * Used by {@link formatCategory}; not exported as part of the component
 * contract.
 */
function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default: {
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      return leap ? 29 : 28;
    }
  }
}

/**
 * Formats a category axis label.
 *
 * ISO date strings like `"2026-03-01"` (optionally followed by a time part)
 * render as `"Mar 2026"` (or, with a granularity, `"Mar 5, 2026"`,
 * `"Q1 2026"` or `"2026"`); month parsing is done on the string itself rather
 * than via `Date` so timezone offsets cannot shift the month. The full
 * calendar date is validated — including day ranges and leap years — so
 * impossible dates like `"2026-02-31"` fall back to `String(value)`.
 *
 * @param value The raw category value from a row.
 */
export type CategoryGranularity = "day" | "month" | "quarter" | "year";

/**
 * Reads the period from a Schema to Entity date-bucket field name:
 * `created_at_month` -> "month". Any other field name returns undefined.
 */
export function granularityFromField(
  field: string | null | undefined
): CategoryGranularity | undefined {
  const match = /_(day|month|quarter|year)$/i.exec(field ?? "");
  return match ? (match[1].toLowerCase() as CategoryGranularity) : undefined;
}

export function formatCategory(
  value: unknown,
  granularity?: CategoryGranularity
): string {
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(value);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      if (
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= daysInMonth(year, month)
      ) {
        switch (granularity) {
          case "day":
            return `${MONTH_NAMES[month - 1]} ${day}, ${match[1]}`;
          case "quarter":
            return `Q${Math.floor((month - 1) / 3) + 1} ${match[1]}`;
          case "year":
            return match[1];
          default:
            return `${MONTH_NAMES[month - 1]} ${match[1]}`;
        }
      }
    }
  }
  return String(value);
}
