/**
 * Focused integration tests: the dashboard example — two KPI tiles, a bar
 * chart and a line chart bound to a canned Schema-to-Entity style aggregate
 * response through the generic fetch -> map -> bind pipeline.
 *
 * Verifies:
 *   - The dashboard document JSON renders kpi / bar-chart / line-chart
 *     instances through renderComponent with no builder modules involved.
 *   - The renderer's default "rows" binding adapter writes the mapped
 *     aggregate rows to the data-bound-rows attribute the components read.
 *   - The data source mapping projects the aggregate response fields
 *     (created_at_month, sum_amount, count) onto the component field names.
 *   - The dashboard example JSON survives serialize/import round-tripping and
 *     re-renders identically (export/import contract).
 *   - The dashboard entry point stays independent of the builder application.
 */

import type { ComponentInstance } from "@visual-ui/core";

interface TestResult {
  readonly name: string;
  readonly passed: boolean;
  readonly error?: string;
}

const results: TestResult[] = [];
const pending: Promise<void>[] = [];

function test(name: string, fn: () => void | Promise<void>): void {
  const run = async (): Promise<void> => {
    try {
      await fn();
      results.push({ name, passed: true });
    } catch (error) {
      results.push({
        name,
        passed: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
  pending.push(run());
}

async function flush(times = 6): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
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

function assertDeepEqual<T>(actual: T, expected: T, message?: string): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(
      message ?? `Expected ${expectedJson}, but got ${actualJson}.`
    );
  }
}

// ---------------------------------------------------------------------------
// Minimal DOM mock (must run before importing renderer modules)
// ---------------------------------------------------------------------------

class MockStyle {
  readonly properties = new Map<string, string>();
  setProperty(name: string, value: string): void {
    this.properties.set(name, value);
  }
  getPropertyValue(name: string): string {
    return this.properties.get(name) ?? "";
  }
}

class MockElement {
  readonly nodeName: string;
  readonly attributes = new Map<string, string>();
  readonly style = new MockStyle();
  parentNode: MockElement | null = null;
  readonly childNodes: MockElement[] = [];

  constructor(nodeName: string) {
    this.nodeName = nodeName.toLowerCase();
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name.toLowerCase(), String(value));
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name.toLowerCase()) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name.toLowerCase());
  }

  appendChild(child: MockElement): MockElement {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
}

function installMockDom(): void {
  const globals = globalThis as Record<string, unknown>;
  class MockHTMLElement extends MockElement {}
  globals.HTMLElement = MockHTMLElement;
  globals.document = {
    createElement: (tagName: string): MockElement => new MockElement(tagName),
  };
  globals.customElements = {
    get: (name: string): object | undefined => {
      const defined = new Set([
        "ui-card",
        "ui-text",
        "ui-button",
        "ui-kpi",
        "ui-bar-chart",
        "ui-line-chart",
      ]);
      return defined.has(name) ? {} : undefined;
    },
    define: (): void => {},
  };
  globals.window = globals;
}

installMockDom();

// ---------------------------------------------------------------------------
// Imports (after DOM mock)
// ---------------------------------------------------------------------------

const { ComponentRegistry } = await import("@visual-ui/core");
const {
  NativeComponentRegistry,
  registerKpi,
  registerBarChart,
  registerLineChart,
} = await import("@visual-ui/components");
const { renderComponent } = await import("@visual-ui/renderer");
const {
  DataSourceRuntime,
  createRestFetchAdapter,
} = await import("@visual-ui/renderer");
// Read the document fixture from disk (like input-workflow.test.ts) so the
// test needs no JSON import attribute at runtime.
const { readFileSync } = await import("node:fs");
const { dirname, join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
// dist-test/__tests__/ -> examples/json-renderer/ (three levels up)
const exampleDir = dirname(
  dirname(dirname(fileURLToPath(import.meta.url)))
);
const dashboardDocument = JSON.parse(
  readFileSync(join(exampleDir, "dashboard-document.json"), "utf-8")
) as unknown as readonly ComponentInstance[];

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Rows shaped like the Schema-to-Entity aggregate response. */
const AGGREGATE_RESPONSE = {
  data: {
    rows: [
      { created_at_month: "2025-10", sum_amount: 44892, count: 327 },
      { created_at_month: "2025-11", sum_amount: 51034.5, count: 376 },
    ],
  },
};

/** The mapped rows every bound element must receive. */
const MAPPED_ROWS = [
  { month: "2025-10", amount: 44892, count: 327 },
  { month: "2025-11", amount: 51034.5, count: 376 },
];

function createRegistries() {
  const metadataRegistry = new ComponentRegistry();
  const nativeRegistry = new NativeComponentRegistry();
  registerKpi(metadataRegistry, nativeRegistry);
  registerBarChart(metadataRegistry, nativeRegistry);
  registerLineChart(metadataRegistry, nativeRegistry);
  return { metadataRegistry, nativeRegistry };
}

function mockFetch(body: unknown) {
  return (async (): Promise<Response> =>
    new Response(JSON.stringify(body), {
      status: 200,
      statusText: "OK",
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch;
}

// ---------------------------------------------------------------------------
// Focused integration tests
// ---------------------------------------------------------------------------

test("dashboard document renders two KPI tiles, a bar chart and a line chart", async () => {
  const { metadataRegistry, nativeRegistry } = createRegistries();
  const fetchAdapter = createRestFetchAdapter({
    fetchImpl: mockFetch(AGGREGATE_RESPONSE),
  });
  const runtime = new DataSourceRuntime({
    fetchAdapter,
    mode: "interactive",
  });

  assertEqual(dashboardDocument.length, 4, "document has four instances");
  assertDeepEqual(
    dashboardDocument.map((instance) => instance.type),
    ["kpi", "kpi", "bar-chart", "line-chart"]
  );

  const elements = dashboardDocument.map(
    (instance) =>
      renderComponent(instance, {
        metadataRegistry,
        nativeRegistry,
        mode: "interactive",
        dataSourceRuntime: runtime,
      }) as unknown as MockElement
  );

  await flush();

  const tagNames = elements.map((element) => element.nodeName);
  assertDeepEqual(tagNames, [
    "ui-kpi",
    "ui-kpi",
    "ui-bar-chart",
    "ui-line-chart",
  ]);
  for (const element of elements) {
    assertEqual(
      element.getAttribute("data-ds-status"),
      "ready",
      `element ${element.nodeName} must reach the ready state`
    );
  }
});

test("rows binding writes mapped aggregate rows to data-bound-rows", async () => {
  const { metadataRegistry, nativeRegistry } = createRegistries();
  const fetchAdapter = createRestFetchAdapter({
    fetchImpl: mockFetch(AGGREGATE_RESPONSE),
  });
  const runtime = new DataSourceRuntime({
    fetchAdapter,
    mode: "interactive",
  });

  const elements = dashboardDocument.map(
    (instance) =>
      renderComponent(instance, {
        metadataRegistry,
        nativeRegistry,
        mode: "interactive",
        dataSourceRuntime: runtime,
      }) as unknown as MockElement
  );

  await flush();

  for (const element of elements) {
    const rows = JSON.parse(element.getAttribute("data-bound-rows") ?? "null");
    assertDeepEqual(
      rows,
      MAPPED_ROWS,
      `element ${element.nodeName} must carry the mapped aggregate rows`
    );
  }
});

test("aggregate response fields are projected by the data source mapping", async () => {
  const kpiRevenue = dashboardDocument[0]!;
  const barChart = dashboardDocument[2]!;
  const lineChart = dashboardDocument[3]!;

  // Every instance shares the same declarative data source contract.
  for (const instance of [kpiRevenue, barChart, lineChart]) {
    const dataSource = instance.dataSource;
    assertTrue(dataSource !== undefined, "each tile declares a data source");
    if (!dataSource) {
      continue;
    }
    assertEqual(dataSource.type, "rest");
    if (dataSource.type !== "rest") {
      throw new Error("Expected a REST data source.");
    }
    assertEqual(dataSource.method, "GET");
    assertEqual(dataSource.loadOn, "mount");
    assertDeepEqual(dataSource.mapping ?? {}, {
      month: "created_at_month",
      amount: "sum_amount",
      count: "count",
    });
    const bindingTargets = (instance.bindings ?? []).map(
      (binding) => binding.target
    );
    assertDeepEqual(bindingTargets, ["rows"]);
  }

  // KPI tiles read single fields; the charts read x/y fields from the same
  // mapped rows.
  assertEqual(kpiRevenue.properties.valueField, "amount");
  assertEqual(kpiRevenue.properties.format, "currency");
  assertEqual(barChart.properties.xField, "month");
  assertEqual(barChart.properties.yField, "amount");
  assertEqual(lineChart.properties.xField, "month");
  assertEqual(lineChart.properties.yFields, "amount,count");
});

test("dashboard JSON survives serialize/import round-trip and re-renders", async () => {
  const { metadataRegistry, nativeRegistry } = createRegistries();
  const fetchAdapter = createRestFetchAdapter({
    fetchImpl: mockFetch(AGGREGATE_RESPONSE),
  });
  const runtime = new DataSourceRuntime({
    fetchAdapter,
    mode: "interactive",
  });

  const roundTripped = JSON.parse(JSON.stringify(dashboardDocument)) as readonly ComponentInstance[];

  const elements = roundTripped.map(
    (instance: ComponentInstance) =>
      renderComponent(instance, {
        metadataRegistry,
        nativeRegistry,
        mode: "interactive",
        dataSourceRuntime: runtime,
      }) as unknown as MockElement
  );

  await flush();

  for (const element of elements) {
    assertEqual(element.getAttribute("data-ds-status"), "ready");
    const rows = JSON.parse(element.getAttribute("data-bound-rows") ?? "null");
    assertDeepEqual(rows, MAPPED_ROWS);
  }
});

test("dashboard entry point does not import builder modules (independence)", async () => {
  const mainSource = readFileSync(join(exampleDir, "dashboard-main.ts"), "utf-8");
  assertTrue(
    !mainSource.includes("@visual-ui/builder"),
    "dashboard-main.ts must not import builder modules."
  );
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

await Promise.all(pending);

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
