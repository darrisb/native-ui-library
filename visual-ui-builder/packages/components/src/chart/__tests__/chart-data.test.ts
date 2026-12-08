import {
  formatCategory,
  formatValue,
  niceTicks,
  parseRows,
  toNumber,
  granularityFromField,
} from "../chart-data.js";

interface TestResult {
  readonly name: string;
  readonly passed: boolean;
  readonly error?: string;
}

const results: TestResult[] = [];

function test(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
  } catch (error) {
    results.push({
      name,
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function assertEqual<T>(actual: T, expected: T, message?: string): void {
  if (actual !== expected) {
    throw new Error(
      message ?? `Expected ${String(expected)}, but got ${String(actual)}.`
    );
  }
}

function assertTrue(value: boolean, message?: string): void {
  if (!value) {
    throw new Error(message ?? "Expected value to be true.");
  }
}

function assertDeepEqual(actual: unknown[], expected: unknown[]): void {
  if (actual.length !== expected.length) {
    throw new Error(
      `Expected ${expected.length} items, but got ${actual.length}.`
    );
  }
  for (let index = 0; index < expected.length; index++) {
    assertEqual(
      actual[index],
      expected[index],
      `Expected item ${index} to be ${String(expected[index])}, but got ${String(actual[index])}.`
    );
  }
}

// ---------------------------------------------------------------------------
// parseRows
// ---------------------------------------------------------------------------

test("parseRows returns an empty array for null", () => {
  assertDeepEqual(parseRows(null), []);
});

test("parseRows returns an empty array for invalid JSON", () => {
  assertDeepEqual(parseRows("{not valid json"), []);
  assertDeepEqual(parseRows(""), []);
});

test("parseRows returns an empty array for non-array JSON", () => {
  assertDeepEqual(parseRows('{"month": "Jan", "value": 10}'), []);
  assertDeepEqual(parseRows("42"), []);
  assertDeepEqual(parseRows('"just a string"'), []);
});

test("parseRows parses a plain JSON array of objects", () => {
  const rows = parseRows('[{"month":"Jan","value":10},{"month":"Feb","value":20}]');
  assertEqual(rows.length, 2);
  assertEqual(rows[0]!["month"], "Jan");
  assertEqual(rows[0]!["value"], 10);
  assertEqual(rows[1]!["month"], "Feb");
  assertEqual(rows[1]!["value"], 20);
});

test("parseRows skips items that are not plain objects", () => {
  const rows = parseRows(
    '[{"a":1}, 5, null, "text", [1,2], true, {"b":2}]'
  );
  assertEqual(rows.length, 2, "Expected only the two object items to survive.");
  assertEqual(rows[0]!["a"], 1);
  assertEqual(rows[1]!["b"], 2);
});

test("parseRows returns an empty array for an empty JSON array", () => {
  assertDeepEqual(parseRows("[]"), []);
});

// ---------------------------------------------------------------------------
// toNumber
// ---------------------------------------------------------------------------

test("toNumber accepts finite numbers", () => {
  assertEqual(toNumber(42), 42);
  assertEqual(toNumber(3.5), 3.5);
  assertEqual(toNumber(0), 0);
  assertEqual(toNumber(-7), -7);
});

test("toNumber accepts numeric strings", () => {
  assertEqual(toNumber("42"), 42);
  assertEqual(toNumber(" 42 "), 42);
  assertEqual(toNumber("-3.25"), -3.25);
});

test("toNumber accepts very large whole numbers sent as strings", () => {
  assertEqual(toNumber("9007199254740993000"), 9007199254740993000);
});

test("toNumber returns null for non-numeric strings", () => {
  assertEqual(toNumber("abc"), null);
  assertEqual(toNumber(""), null);
  assertEqual(toNumber("   "), null);
});

test("toNumber returns null for non-finite numbers", () => {
  assertEqual(toNumber(Number.NaN), null);
  assertEqual(toNumber(Number.POSITIVE_INFINITY), null);
  assertEqual(toNumber(Number.NEGATIVE_INFINITY), null);
});

test("toNumber returns null for everything else", () => {
  assertEqual(toNumber(null), null);
  assertEqual(toNumber(undefined), null);
  assertEqual(toNumber(true), null);
  assertEqual(toNumber({}), null);
  assertEqual(toNumber([]), null);
});

// ---------------------------------------------------------------------------
// formatValue
// ---------------------------------------------------------------------------

test("formatValue formats plain numbers with grouping", () => {
  assertEqual(formatValue(25, "number"), "25");
  assertEqual(formatValue(1234.5, "number"), "1,234.5");
  assertEqual(formatValue(0, "number"), "0");
});

test("formatValue formats currency", () => {
  assertEqual(formatValue(1234.5, "currency"), "$1,234.50");
  assertEqual(formatValue(0, "currency"), "$0.00");
  assertEqual(formatValue(50, "currency", "EUR"), "€50.00");
});

test("formatValue formats percent values as ratios", () => {
  assertEqual(formatValue(0.25, "percent"), "25%");
  assertEqual(formatValue(1, "percent"), "100%");
  assertEqual(formatValue(0, "percent"), "0%");
});

test("formatValue exact shows the full number", () => {
  assertEqual(formatValue(18368749.06, "currency"), "$18,368,749.06");
  assertEqual(formatValue(-18368749.06, "currency"), "-$18,368,749.06");
  assertEqual(formatValue(1000000, "currency"), "$1,000,000.00");
  assertEqual(formatValue(1000000, "number"), "1,000,000");
  assertEqual(formatValue(1234.567, "number"), "1,234.57");
  assertEqual(formatValue(1234.5, "number"), "1,234.5");
  assertEqual(formatValue(0.256, "percent"), "25.6%");
  assertEqual(formatValue(0.25, "percent", "USD", "exact"), "25%");
});

test("formatValue compact abbreviates values at or above 1,000", () => {
  assertEqual(formatValue(1000, "number", "USD", "compact"), "1K");
  assertEqual(formatValue(1200, "number", "USD", "compact"), "1.2K");
  assertEqual(formatValue(18400, "number", "USD", "compact"), "18.4K");
  assertEqual(formatValue(-1200, "number", "USD", "compact"), "-1.2K");
  assertEqual(formatValue(500000, "currency", "USD", "compact"), "$500K");
  assertEqual(formatValue(1500000, "currency", "USD", "compact"), "$1.5M");
});

test("formatValue compact keeps plain values below 1,000", () => {
  assertEqual(formatValue(999, "number", "USD", "compact"), "999");
  assertEqual(formatValue(500, "currency", "USD", "compact"), "$500");
  assertEqual(formatValue(0.25, "percent", "USD", "compact"), "25%");
});

test("formatValue compact currency shows small values without forced decimals", () => {
  assertEqual(formatValue(0, "currency", "USD", "compact"), "$0");
  assertEqual(formatValue(5, "currency", "USD", "compact"), "$5");
  assertEqual(formatValue(12.5, "currency", "USD", "compact"), "$12.5");
  assertEqual(formatValue(-12.5, "currency", "USD", "compact"), "-$12.5");
  assertEqual(
    formatValue(12.56, "currency", "USD", "compact"),
    "$12.6",
    "Expected compact currency below 1,000 to keep at most one decimal."
  );
});

test("formatValue exact still forces two decimals for currency", () => {
  assertEqual(formatValue(0, "currency", "USD", "exact"), "$0.00");
  assertEqual(formatValue(0, "currency", "USD"), "$0.00");
  assertEqual(formatValue(12.5, "currency", "USD", "exact"), "$12.50");
});

test("formatValue compact leaves number and percent styles unchanged below 1,000", () => {
  assertEqual(formatValue(12.5, "number", "USD", "compact"), "12.5");
  assertEqual(formatValue(999.56, "number", "USD", "compact"), "999.56");
  assertEqual(formatValue(0.256, "percent", "USD", "compact"), "25.6%");
  assertEqual(formatValue(0, "number", "USD", "compact"), "0");
  assertEqual(formatValue(0, "percent", "USD", "compact"), "0%");
});

// ---------------------------------------------------------------------------
// niceTicks
// ---------------------------------------------------------------------------

test("niceTicks(0, 87) returns 0,20,40,60,80,100", () => {
  assertDeepEqual(niceTicks(0, 87), [0, 20, 40, 60, 80, 100]);
});

test("niceTicks(-30, 50) includes 0 and negatives", () => {
  const ticks = niceTicks(-30, 50);
  assertDeepEqual(ticks, [-40, -20, 0, 20, 40, 60]);
  assertTrue(ticks.includes(0), "Expected ticks to include 0.");
});

test("niceTicks uses round steps of 1, 2, 2.5 or 5 times a power of ten", () => {
  assertDeepEqual(niceTicks(0, 10), [0, 2, 4, 6, 8, 10]);
  assertDeepEqual(niceTicks(0, 5), [0, 1, 2, 3, 4, 5]);
  assertDeepEqual(niceTicks(0, 2.5), [0, 0.5, 1, 1.5, 2, 2.5]);
});

test("niceTicks always includes 0 when min <= 0 <= max", () => {
  assertTrue(niceTicks(-5, 3).includes(0), "Expected 0 inside a crossing range.");
  assertTrue(niceTicks(0, 100).includes(0), "Expected 0 when min is 0.");
  assertTrue(niceTicks(-100, 0).includes(0), "Expected 0 when max is 0.");
});

test("niceTicks covers the requested range", () => {
  for (const [min, max] of [
    [12, 48],
    [-17, 33],
    [0.3, 0.9],
  ] as const) {
    const ticks = niceTicks(min, max);
    assertTrue(
      ticks[0]! <= min,
      `Expected first tick ${String(ticks[0])} to cover min ${String(min)}.`
    );
    assertTrue(
      ticks[ticks.length - 1]! >= max,
      `Expected last tick ${String(ticks[ticks.length - 1])} to cover max ${String(max)}.`
    );
  }
});

test("niceTicks handles a reversed range", () => {
  assertDeepEqual(niceTicks(87, 0), [0, 20, 40, 60, 80, 100]);
});

test("niceTicks returns at least two ticks when min === max", () => {
  assertEqual(niceTicks(10, 10).length >= 2, true);
  assertEqual(niceTicks(0, 0).length >= 2, true);
  assertEqual(niceTicks(87, 87).length >= 2, true);
});

test("niceTicks(0, 0) includes 0", () => {
  assertTrue(niceTicks(0, 0).includes(0), "Expected 0 in a degenerate zero range.");
});

test("niceTicks returns an empty array for non-finite input", () => {
  assertDeepEqual(niceTicks(Number.NaN, 10), []);
  assertDeepEqual(niceTicks(0, Number.POSITIVE_INFINITY), []);
});

test("niceTicks returns valid ticks for degenerate ranges near MAX_VALUE", () => {
  for (const value of [
    Number.MAX_VALUE,
    -Number.MAX_VALUE,
    1.75e308,
    -1.75e308,
    1e308,
    -1e308,
    Number.MIN_VALUE,
    -Number.MIN_VALUE,
  ] as const) {
    const ticks = niceTicks(value, value);
    assertTrue(
      ticks.length >= 2,
      `Expected at least two ticks for ${String(value)}.`
    );
    for (const tick of ticks) {
      assertTrue(
        Number.isFinite(tick),
        `Expected tick ${String(tick)} to be finite for ${String(value)}.`
      );
    }
    assertTrue(
      ticks[0]! <= value && ticks[ticks.length - 1]! >= value,
      `Expected ticks to cover the degenerate value ${String(value)}.`
    );
  }
});

test("niceTicks returns valid ticks for a large finite crossing range", () => {
  for (const [min, max] of [
    [-1e308, 1e308],
    [-Number.MAX_VALUE, Number.MAX_VALUE],
  ] as const) {
    const ticks = niceTicks(min, max);
    assertTrue(
      ticks.length >= 2,
      `Expected ticks for the crossing range ${String(min)}..${String(max)}.`
    );
    assertTrue(
      ticks.includes(0),
      `Expected 0 in the crossing range ${String(min)}..${String(max)}.`
    );
    assertTrue(
      ticks[0]! <= min,
      `Expected first tick ${String(ticks[0])} to cover min ${String(min)}.`
    );
    assertTrue(
      ticks[ticks.length - 1]! >= max,
      `Expected last tick ${String(ticks[ticks.length - 1])} to cover max ${String(max)}.`
    );
    for (let index = 0; index < ticks.length; index++) {
      assertTrue(
        Number.isFinite(ticks[index]!),
        `Expected tick ${String(ticks[index])} to be finite.`
      );
      if (index > 0) {
        assertTrue(
          ticks[index]! > ticks[index - 1]!,
          `Expected ticks to be strictly ascending at ${String(ticks[index])}.`
        );
      }
    }
  }
});

// ---------------------------------------------------------------------------
// formatCategory
// ---------------------------------------------------------------------------

test("formatCategory turns ISO dates into month-year labels", () => {
  assertEqual(formatCategory("2026-03-01"), "Mar 2026");
  assertEqual(formatCategory("2026-12-25"), "Dec 2026");
  assertEqual(formatCategory("2026-01-15"), "Jan 2026");
});

test("formatCategory accepts ISO date-time values", () => {
  assertEqual(formatCategory("2026-03-01T00:00:00Z"), "Mar 2026");
});

test("formatCategory falls back to String for invalid dates", () => {
  assertEqual(formatCategory("2026-13-01"), "2026-13-01");
  assertEqual(formatCategory("not-a-date"), "not-a-date");
});

test("formatCategory falls back to String for invalid calendar days", () => {
  assertEqual(formatCategory("2026-02-31"), "2026-02-31");
  assertEqual(formatCategory("2026-02-30"), "2026-02-30");
  assertEqual(formatCategory("2026-02-29"), "2026-02-29");
  assertEqual(formatCategory("2026-04-31"), "2026-04-31");
  assertEqual(formatCategory("2026-03-00"), "2026-03-00");
  assertEqual(formatCategory("2026-01-32"), "2026-01-32");
});

test("formatCategory accepts valid leap-year and month-end days", () => {
  assertEqual(formatCategory("2024-02-29"), "Feb 2024");
  assertEqual(formatCategory("2000-02-29"), "Feb 2000");
  assertEqual(formatCategory("2026-01-31"), "Jan 2026");
  assertEqual(formatCategory("2026-04-30"), "Apr 2026");
});

test("formatCategory stringifies non-date values", () => {
  assertEqual(formatCategory(42), "42");
  assertEqual(formatCategory("Q1"), "Q1");
});

test("granularityFromField reads date-bucket suffixes", () => {
  assertEqual(granularityFromField("created_at_month"), "month");
  assertEqual(granularityFromField("paid_on_QUARTER"), "quarter");
  assertEqual(granularityFromField("status"), undefined);
  assertEqual(granularityFromField(null), undefined);
});

test("formatCategory follows the bucket granularity", () => {
  assertEqual(formatCategory("2026-03-05", "day"), "Mar 5, 2026");
  assertEqual(formatCategory("2026-04-01", "quarter"), "Q2 2026");
  assertEqual(formatCategory("2026-01-01T00:00:00", "year"), "2026");
  assertEqual(formatCategory("2026-03-01", "month"), "Mar 2026");
  assertEqual(formatCategory("Q1", "quarter"), "Q1");
});

const passed = results.filter((result) => result.passed).length;
const failed = results.filter((result) => !result.passed).length;

for (const result of results) {
  const status = result.passed ? "PASS" : "FAIL";
  console.log(`[${status}] ${result.name}`);
  if (result.error) {
    console.log(`  ${result.error}`);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);

if (failed > 0) {
  throw new Error(`${failed} test(s) failed.`);
}

export {};
