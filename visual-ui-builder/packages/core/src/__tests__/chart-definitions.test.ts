/**
 * Focused tests for the KPI and chart component definitions.
 *
 * Verifies that the KPI, Bar Chart and Line Chart definitions are registered
 * in the sample registry with the row-based data binding the renderer's
 * "rows" binding adapter delivers, and that their property metadata matches
 * the contract shared with the chart components.
 */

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

function assertDeepEqual<T>(actual: T, expected: T, message?: string): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(
      message ?? `Expected ${expectedJson}, but got ${actualJson}.`
    );
  }
}

function assertTrue(value: boolean, message?: string): void {
  if (!value) {
    throw new Error(message ?? "Expected value to be true.");
  }
}

const {
  barChartDefinition,
  kpiDefinition,
  lineChartDefinition,
} = await import("../definitions/sample-definitions.js");

const { ComponentRegistry, registerSampleDefinitions } = await import(
  "../index.js"
);

test("KPI definition declares the expected identity and binding", () => {
  assertEqual(kpiDefinition.type, "kpi");
  assertEqual(kpiDefinition.name, "KPI");
  assertEqual(kpiDefinition.category, "content");
  assertDeepEqual(kpiDefinition.dataBinding, ["rows"]);
});

test("Bar Chart definition declares the expected identity and binding", () => {
  assertEqual(barChartDefinition.type, "bar-chart");
  assertEqual(barChartDefinition.name, "Bar Chart");
  assertEqual(barChartDefinition.category, "content");
  assertDeepEqual(barChartDefinition.dataBinding, ["rows"]);
});

test("Line Chart definition declares the expected identity and binding", () => {
  assertEqual(lineChartDefinition.type, "line-chart");
  assertEqual(lineChartDefinition.name, "Line Chart");
  assertEqual(lineChartDefinition.category, "content");
  assertDeepEqual(lineChartDefinition.dataBinding, ["rows"]);
});

test("KPI exposes label, value, valueField and format properties", () => {
  assertDeepEqual(
    kpiDefinition.properties.map((p) => [p.name, p.type]),
    [
      ["label", "string"],
      ["value", "string"],
      ["valueField", "string"],
      ["format", "select"]
    ]
  );
});

test("format properties default to number with chart value choices", () => {
  const expectedFormat = {
    name: "format",
    type: "select",
    label: "Format",
    defaultValue: "number",
    choices: ["number", "currency", "percent"]
  };
  for (const definition of [kpiDefinition, barChartDefinition, lineChartDefinition]) {
    const format = definition.properties.find((p) => p.name === "format");
    assertTrue(format !== undefined, `Expected format on ${definition.type}.`);
    assertDeepEqual(
      JSON.parse(JSON.stringify(format)),
      expectedFormat
    );
  }
});

test("Bar Chart exposes title, xField, yField, format and color", () => {
  assertDeepEqual(
    barChartDefinition.properties.map((p) => [p.name, p.type]),
    [
      ["title", "string"],
      ["xField", "string"],
      ["yField", "string"],
      ["format", "select"],
      ["color", "color"]
    ]
  );
  const color = barChartDefinition.properties.find((p) => p.name === "color");
  assertEqual(color?.defaultValue, "#2563eb", "Expected default bar color.");
});

test("Line Chart exposes title, xField, yFields and format", () => {
  assertDeepEqual(
    lineChartDefinition.properties.map((p) => [p.name, p.type]),
    [
      ["title", "string"],
      ["xField", "string"],
      ["yFields", "string"],
      ["format", "select"]
    ]
  );
});

test("registry lists the three new types with the rows binding", () => {
  const registry = new ComponentRegistry();
  registerSampleDefinitions(registry);

  for (const type of ["kpi", "bar-chart", "line-chart"]) {
    const definition = registry.lookup(type);
    assertTrue(definition !== undefined, `Expected ${type} in registry.`);
    assertDeepEqual(definition!.dataBinding, ["rows"]);
  }
});

test("chart definitions do not declare events or children", () => {
  for (const definition of [kpiDefinition, barChartDefinition, lineChartDefinition]) {
    assertEqual((definition.events ?? []).length, 0);
    assertEqual(definition.allowChildren, false);
  }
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
