import { formatValue, niceTicks } from "../../chart/chart-data.js";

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

function assertClose(
  actual: number,
  expected: number,
  message?: string
): void {
  if (Math.abs(actual - expected) > 0.05) {
    throw new Error(
      message ??
        `Expected ${String(expected)} (+/- 0.05), but got ${String(actual)}.`
    );
  }
}

function assertDeepEqual(
  actual: unknown[],
  expected: unknown[],
  message?: string
): void {
  if (actual.length !== expected.length) {
    throw new Error(
      message ?? `Expected ${expected.length} items, but got ${actual.length}.`
    );
  }
  for (let index = 0; index < expected.length; index++) {
    assertEqual(
      actual[index],
      expected[index],
      message
        ? `${message} (item ${index}: expected ${String(expected[index])}, got ${String(actual[index])})`
        : `Expected item ${index} to be ${String(expected[index])}, but got ${String(actual[index])}.`
    );
  }
}

interface CustomElementLike {
  attributeChangedCallback?(
    name: string,
    oldValue: string | null,
    newValue: string | null
  ): void;
  connectedCallback?(): void;
}

class MockStyle {
  display = "";
  readonly properties = new Map<string, string>();

  setProperty(name: string, value: string): void {
    this.properties.set(name, value);
  }

  getPropertyValue(name: string): string {
    return this.properties.get(name) ?? "";
  }
}

class MockEvent {
  readonly type: string;
  readonly bubbles: boolean;
  readonly composed: boolean;
  readonly detail: Record<string, unknown>;
  readonly key: string;
  defaultPrevented = false;
  propagationStopped = false;

  constructor(
    type: string,
    options: {
      bubbles?: boolean;
      composed?: boolean;
      detail?: Record<string, unknown>;
      key?: string;
    } = {}
  ) {
    this.type = type;
    this.bubbles = options.bubbles ?? false;
    this.composed = options.composed ?? false;
    this.detail = options.detail ?? {};
    this.key = options.key ?? "";
  }

  preventDefault(): void {
    this.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.propagationStopped = true;
  }
}

class MockNode {
  children: MockNode[] = [];
  private text: string = "";
  private listeners = new Map<string, Array<(event: MockEvent) => void>>();
  parentNode: MockNode | null = null;

  addEventListener(type: string, listener: (event: MockEvent) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  dispatchEvent(event: MockEvent): boolean {
    const list = this.listeners.get(event.type) ?? [];
    for (const listener of list) {
      if (event.propagationStopped) {
        break;
      }
      listener(event);
    }

    if (event.bubbles && !event.propagationStopped && this.parentNode) {
      this.parentNode.dispatchEvent(event);
    }

    return !event.defaultPrevented;
  }

  appendChild(child: MockNode): MockNode {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  replaceChildren(...children: MockNode[]): void {
    for (const child of this.children) {
      child.parentNode = null;
    }
    this.children = [];
    for (const child of children) {
      this.appendChild(child);
    }
  }

  get textContent(): string {
    return this.text;
  }

  set textContent(value: string) {
    this.text = value;
    this.children = [];
  }
}

class MockShadowRoot extends MockNode {}

class MockElement extends MockNode {
  readonly nodeName: string;
  readonly attributes = new Map<string, string>();
  readonly style = new MockStyle();
  shadowRoot: MockShadowRoot | null = null;

  constructor(nodeName?: string) {
    super();
    this.nodeName = nodeName?.toLowerCase() ?? "element";
  }

  setAttribute(name: string, value: string): void {
    const lowerName = name.toLowerCase();
    const oldValue = this.attributes.get(lowerName) ?? null;
    this.attributes.set(lowerName, String(value));

    const customLike = this as unknown as CustomElementLike;
    if (
      typeof customLike.attributeChangedCallback === "function" &&
      oldValue !== String(value)
    ) {
      customLike.attributeChangedCallback(lowerName, oldValue, String(value));
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name.toLowerCase()) ?? null;
  }

  attachShadow(_init: { mode: string }): MockShadowRoot {
    const root = new MockShadowRoot();
    this.shadowRoot = root;
    return root;
  }
}

class MockHTMLElement extends MockElement {}

function installMockDom(): void {
  const globals = globalThis as Record<string, unknown>;
  globals.HTMLElement = MockHTMLElement;
  globals.CustomEvent = MockEvent;

  globals.document = {
    createElement: (tagName: string): MockElement => new MockElement(tagName),
    createElementNS: (_namespace: string, tagName: string): MockElement =>
      new MockElement(tagName),
  };

  const definedElements = new Map<string, unknown>();
  globals.customElements = {
    get: (name: string): unknown => definedElements.get(name),
    define: (name: string, constructor: unknown): void => {
      definedElements.set(name, constructor);
    },
  };
}

installMockDom();

const { UIBarChart, registerUIBarChart } = await import("../ui-bar-chart.js");

// Layout constants mirrored from ui-bar-chart.ts: a fixed 600x300 viewBox
// with a left margin for value labels and a bottom margin for categories.
const VIEW_WIDTH = 600;
const MARGIN_LEFT = 72;
const MARGIN_RIGHT = 16;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 40;
const PLOT_LEFT = MARGIN_LEFT;
const PLOT_RIGHT = VIEW_WIDTH - MARGIN_RIGHT;
const PLOT_TOP = MARGIN_TOP;
const PLOT_BOTTOM = 300 - MARGIN_BOTTOM;

function createBarChart(): HTMLElement {
  const element = new UIBarChart();
  (element as unknown as CustomElementLike).connectedCallback?.();
  return element;
}

function findPart(element: HTMLElement, part: string): MockElement | undefined {
  const shadow = (element as unknown as MockElement).shadowRoot;
  if (!shadow) {
    return undefined;
  }
  return shadow.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.attributes.get("part") === part
  );
}

function findSvg(element: HTMLElement): MockElement | undefined {
  const shadow = (element as unknown as MockElement).shadowRoot;
  if (!shadow) {
    return undefined;
  }
  return shadow.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "svg"
  );
}

function getShadowStyles(element: HTMLElement): string {
  const shadow = (element as unknown as MockElement).shadowRoot;
  if (!shadow) {
    return "";
  }
  const styleElement = shadow.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "style"
  );
  return styleElement?.textContent ?? "";
}

function findRects(svg: MockElement): MockElement[] {
  return svg.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "rect"
  );
}

function numberAttribute(element: MockElement, name: string): number {
  const value = element.getAttribute(name);
  assertTrue(value !== null, `Expected a ${name} attribute.`);
  return Number(value);
}

function tooltipOf(rect: MockElement): string {
  const tooltip = rect.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "title"
  );
  assertTrue(tooltip !== undefined, "Expected a title child on the rect.");
  return tooltip!.textContent;
}

/** Y coordinate of a value inside the svg's viewBox for the given tick range. */
function yOf(value: number, ticks: number[]): number {
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  return PLOT_BOTTOM - ((value - lo) / (hi - lo)) * (PLOT_BOTTOM - PLOT_TOP);
}

test("Three rows draw three rects with correct relative heights", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute(
    "data-bound-rows",
    '[{"label":"A","m":10},{"label":"B","m":20},{"label":"C","m":30}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  assertEqual(rects.length, 3, "Expected three rects.");

  const heights = rects.map((rect) => numberAttribute(rect, "height"));
  // niceTicks(0, 30) = [0, 10, 20, 30], so a value of 10 spans one third of
  // the plot height and the bars scale 1 : 2 : 3.
  const plotHeight = PLOT_BOTTOM - PLOT_TOP;
  assertClose(heights[0], plotHeight / 3, "Expected the first bar at 1/3.");
  assertClose(heights[1], (plotHeight * 2) / 3, "Expected the second at 2/3.");
  assertClose(heights[2], plotHeight, "Expected the third at full height.");

  // All bars hang from the shared baseline at 0 (the plot bottom here).
  const bottom = numberAttribute(rects[0], "y") + heights[0];
  for (let index = 1; index < rects.length; index++) {
    assertClose(
      numberAttribute(rects[index], "y") + heights[index],
      bottom,
      "Expected every bar to rest on the same baseline."
    );
  }
});

test("A negative value draws below the baseline", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute(
    "data-bound-rows",
    '[{"label":"A","m":5},{"label":"B","m":-8}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  assertEqual(rects.length, 2, "Expected two rects.");

  // niceTicks(-8, 5) = [-10, -5, 0, 5], so the baseline at 0 sits above the
  // bottom of the plot.
  const ticks = niceTicks(-8, 5);
  assertEqual(ticks.length, 4, "Test setup: expected four ticks.");
  const baselineY = yOf(0, ticks);

  const positive = rects[0];
  assertClose(
    numberAttribute(positive, "y"),
    yOf(5, ticks),
    "Expected the positive bar to rise from the baseline."
  );
  assertClose(
    numberAttribute(positive, "y") + numberAttribute(positive, "height"),
    baselineY,
    "Expected the positive bar to end at the baseline."
  );

  const negative = rects[1];
  assertClose(
    numberAttribute(negative, "y"),
    baselineY,
    "Expected the negative bar to start at the baseline."
  );
  assertTrue(
    numberAttribute(negative, "height") > 0,
    "Expected the negative bar to have height."
  );
  assertClose(
    numberAttribute(negative, "y") + numberAttribute(negative, "height"),
    yOf(-8, ticks),
    "Expected the negative bar to reach the value below the baseline."
  );
});

test("Non-numeric rows are skipped", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute(
    "data-bound-rows",
    '[{"label":"A","m":10},{"label":"B"},{"label":"C","m":null},{"label":"D","m":true},{"label":"E","m":"4"}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  // Missing, null and boolean values are skipped; the numeric string "4" is
  // kept, so only two rects remain in data order.
  assertEqual(rects.length, 2, "Expected two rects.");

  const labels = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "category-label"
  );
  assertEqual(labels.length, 2, "Expected two category labels.");
  assertEqual(labels[0].textContent, "A");
  assertEqual(labels[1].textContent, "E");
});

test("Empty status shows a placeholder instead of the chart", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":10}]');
  element.setAttribute("data-ds-status", "empty");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.children.length, 0, "Expected no chart content.");
  assertEqual(svg!.style.display, "none", "Expected the svg to be hidden.");
  const statusPart = findPart(element, "status");
  assertEqual(statusPart!.textContent, "\u2014");
  const errorPart = findPart(element, "error");
  assertEqual(errorPart!.textContent, "");
});

test("Error status shows the data-ds-error text instead of the chart", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":10}]');
  element.setAttribute("data-ds-status", "error");
  element.setAttribute("data-ds-error", "Request failed: 500");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.children.length, 0, "Expected no chart content.");
  const statusPart = findPart(element, "status");
  assertEqual(statusPart!.textContent, "\u2014");
  const errorPart = findPart(element, "error");
  assertEqual(errorPart!.textContent, "Request failed: 500");

  // Recovering to ready re-renders the chart.
  element.setAttribute("data-ds-status", "ready");
  const rects = findRects(svg!);
  assertEqual(rects.length, 1, "Expected the chart to render again.");
  assertEqual(findPart(element, "error")!.textContent, "");
});

test("Loading status shows an ellipsis instead of the chart", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-ds-status", "loading");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.children.length, 0, "Expected no chart content.");
  assertEqual(findPart(element, "status")!.textContent, "\u2026");
});

test("Tooltip text combines the category and formatted value", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-field", "amount");
  element.setAttribute("format", "currency");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"2026-03-01","amount":1234.5}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  assertEqual(rects.length, 1, "Expected one rect.");
  assertEqual(
    tooltipOf(rects[0]),
    "Mar 2026: $1,234.50",
    "Expected 'category: formatted value'."
  );
});

test("Category labels come from formatCategory of the x field", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "name");
  element.setAttribute("y-field", "m");
  element.setAttribute(
    "data-bound-rows",
    '[{"name":"Widgets","m":3},{"name":"Gadgets","m":6}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const labels = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "category-label"
  );
  assertEqual(labels.length, 2, "Expected one label per bar.");
  assertEqual(labels[0].textContent, "Widgets");
  assertEqual(labels[1].textContent, "Gadgets");
});

test("Only the first 24 rows are drawn with a Showing note", () => {
  const rows: Array<{ label: string; m: number }> = [];
  for (let index = 0; index < 30; index++) {
    rows.push({ label: `row ${index}`, m: index + 1 });
  }
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", JSON.stringify(rows));
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(findRects(svg!).length, 24, "Expected 24 rects.");
  const notes = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "note"
  );
  assertEqual(notes.length, 1, "Expected one note.");
  assertEqual(notes[0].textContent, "Showing 24 of 30");
});

test("The 24-row cap counts input rows, not numeric points", () => {
  // 30 rows where the first 6 have invalid values: the cap is applied to
  // the input rows, so no bar from row 25 or later is drawn.
  const rows: Array<{ label: string; m?: number | string }> = [];
  for (let index = 0; index < 30; index++) {
    rows.push(index < 6 ? { label: `row ${index}` } : { label: `row ${index}`, m: index });
  }
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", JSON.stringify(rows));
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  // Rows 0-5 are invalid; rows 6-23 are the first 24 input rows and all
  // numeric, so exactly 18 bars are drawn.
  assertEqual(rects.length, 18, "Expected 18 rects from the first 24 rows.");
  const notes = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "note"
  );
  assertEqual(notes.length, 1, "Expected one note.");
  assertEqual(notes[0].textContent, "Showing 24 of 30");
});

test("Grid lines and tick labels cover the value axis", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("format", "currency");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":30}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");

  const ticks = niceTicks(0, 30);
  assertEqual(ticks.length, 4, "Test setup: expected four ticks.");
  const lines = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "line"
  );
  assertEqual(lines.length, ticks.length, "Expected one line per tick.");

  const tickLabels = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "axis-label"
  );
  assertDeepEqual(
    tickLabels.map((label) => label.textContent),
    ticks.map((tick) => formatValue(tick, "currency", "USD", "compact")),
    "Expected a compact-formatted label per tick."
  );

  // The baseline is the line rendered at value 0.
  const baseline = lines.find(
    (line) => line.attributes.get("class") === "baseline"
  );
  assertTrue(baseline !== undefined, "Expected a baseline line.");
  assertEqual(
    numberAttribute(baseline!, "y1"),
    yOf(0, ticks),
    "Expected the baseline at value 0."
  );
  assertClose(
    numberAttribute(lines[0], "x1"),
    PLOT_LEFT,
    "Expected grid lines to start at the left margin."
  );
  assertClose(
    numberAttribute(lines[0], "x2"),
    PLOT_RIGHT,
    "Expected grid lines to end at the right margin."
  );
});

test("Large values draw compact tick labels but exact tooltips", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "amount");
  element.setAttribute("format", "currency");
  element.setAttribute(
    "data-bound-rows",
    '[{"label":"A","amount":18368749.06}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");

  const ticks = niceTicks(0, 18368749.06);
  assertTrue(ticks.includes(20000000), "Test setup: expected a 20M tick.");
  const axisLabels = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "axis-label"
  );
  assertDeepEqual(
    axisLabels.map((label) => label.textContent),
    ticks.map((tick) => formatValue(tick, "currency", "USD", "compact")),
    "Expected every axis label to use the compact style."
  );
  assertTrue(
    axisLabels.some((label) => label.textContent === "$20M"),
    "Expected compact notation like $20M on the axis."
  );

  const rects = findRects(svg!);
  assertEqual(rects.length, 1, "Expected one rect.");
  assertEqual(
    tooltipOf(rects[0]),
    "A: $18,368,749.06",
    "Expected the tooltip to show the exact value."
  );
});

test("Title part is shown above the chart and labels the svg", () => {
  const element = createBarChart();
  element.setAttribute("title", "Revenue by month");
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":10}]');
  const titlePart = findPart(element, "title");
  assertEqual(titlePart!.textContent, "Revenue by month");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.getAttribute("role"), "img");
  assertEqual(svg!.getAttribute("aria-label"), "Revenue by month");
  assertEqual(svg!.getAttribute("viewBox"), "0 0 600 300");
  assertEqual(svg!.getAttribute("width"), "100%");
});

test("Bars use the color attribute", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("color", "#16a34a");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":10}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  // The explicit color overrides the .bar rule through an inline style,
  // because SVG presentation attributes cannot hold var() chains.
  assertEqual(rects[0].getAttribute("class"), "bar");
  assertEqual(rects[0].getAttribute("style"), "fill: #16a34a");
});

test("Bars fall back to the chart-1 token without a color attribute", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":10}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const rects = findRects(svg!);
  assertEqual(rects[0].getAttribute("class"), "bar");
  assertEqual(
    rects[0].getAttribute("style"),
    null,
    "Expected no inline fill without a color attribute."
  );
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes("fill: var(--ui-chart-1, #18181b)"),
    "Expected the .bar rule to fall back to --ui-chart-1."
  );
});

test("Chart shadow styles fall back to theme tokens", () => {
  const element = createBarChart();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-title-color, var(--ui-color-foreground, #09090b))"
    ),
    "Expected the title to fall back to --ui-color-foreground."
  );
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-grid-color, var(--ui-color-border, #e4e4e7))"
    ),
    "Expected the grid lines to fall back to --ui-color-border."
  );
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-baseline-color, var(--ui-color-border, #e4e4e7))"
    ),
    "Expected the baseline to fall back to --ui-color-border."
  );
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-label-color, var(--ui-color-muted-foreground, #71717a))"
    ),
    "Expected the tick labels to fall back to --ui-color-muted-foreground."
  );
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-status-color, var(--ui-color-muted-foreground, #71717a))"
    ),
    "Expected the status text to fall back to --ui-color-muted-foreground."
  );
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-error-color, var(--ui-color-danger, #dc2626))"
    ),
    "Expected the error to fall back to --ui-color-danger."
  );
});

test("Changing attributes re-renders the chart", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "label");
  element.setAttribute("y-field", "m");
  element.setAttribute("data-bound-rows", '[{"label":"A","m":10}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(findRects(svg!).length, 1);

  element.setAttribute(
    "data-bound-rows",
    '[{"label":"A","m":10},{"label":"B","m":20}]'
  );
  assertEqual(findRects(svg!).length, 2, "Expected re-render with two rects.");
});

// Dates in the ISO YYYY-MM-DD form formatCategory turns into "Mar 2026" while
// the raw string stays available to point-click listeners for drill-downs.
const INTERACTIVE_ROWS =
  '[{"month":"2026-03-01","amount":1234.5},{"month":"2026-04-01","amount":2000}]';

function createInteractiveBarChart(): HTMLElement {
  const element = createBarChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-field", "amount");
  element.setAttribute("format", "currency");
  element.setAttribute("interactive", "");
  element.setAttribute("data-bound-rows", INTERACTIVE_ROWS);
  return element;
}

/** Attaches a point-click listener to the host and collects the events. */
function collectPointClicks(element: HTMLElement): MockEvent[] {
  const events: MockEvent[] = [];
  (element as unknown as MockNode).addEventListener("point-click", (event) => {
    events.push(event);
  });
  return events;
}

function interactiveBarRects(element: HTMLElement): MockElement[] {
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  return findRects(svg!);
}

test("Interactive bars are focusable buttons with an aria-label", () => {
  const element = createInteractiveBarChart();
  const rects = interactiveBarRects(element);
  assertEqual(rects.length, 2, "Test setup: expected two rects.");

  for (const rect of rects) {
    assertEqual(rect.getAttribute("tabindex"), "0", "Expected tabindex 0.");
    assertEqual(rect.getAttribute("role"), "button", "Expected role button.");
    // The accessible name mirrors the tooltip text.
    assertEqual(
      rect.getAttribute("aria-label"),
      tooltipOf(rect),
      "Expected the aria-label to equal the tooltip text."
    );
  }

  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes('svg [role="button"]'),
    "Expected cursor/hover/focus styles for interactive shapes."
  );
  assertTrue(
    styles.includes(
      "var(--ui-bar-chart-focus-color, var(--ui-color-ring, #a1a1aa))"
    ),
    "Expected the focus ring to fall back to the theme tokens."
  );
});

test("Clicking an interactive bar dispatches point-click with the raw category", () => {
  const element = createInteractiveBarChart();
  const events = collectPointClicks(element);
  const rects = interactiveBarRects(element);

  rects[0].dispatchEvent(new MockEvent("click"));
  assertEqual(events.length, 1, "Expected one point-click event.");
  const detail = events[0].detail;
  assertEqual(detail.category, "2026-03-01", "Expected the raw x value.");
  assertEqual(detail.label, "Mar 2026", "Expected the formatted category.");
  assertEqual(detail.field, "amount", "Expected the y field name.");
  assertEqual(detail.value, 1234.5, "Expected the numeric value.");
  assertEqual(detail.index, 0, "Expected the row index.");
  assertTrue(events[0].bubbles, "Expected the event to bubble.");
  assertTrue(events[0].composed, "Expected the event to be composed.");

  rects[1].dispatchEvent(new MockEvent("click"));
  assertEqual(events.length, 2, "Expected the second click to dispatch.");
  assertEqual(events[1].detail.category, "2026-04-01");
  assertEqual(events[1].detail.index, 1, "Expected the second row index.");
});

test("Enter and Space activate an interactive bar, other keys do not", () => {
  const element = createInteractiveBarChart();
  const events = collectPointClicks(element);
  const rects = interactiveBarRects(element);

  const enter = new MockEvent("keydown", { key: "Enter" });
  rects[0].dispatchEvent(enter);
  assertEqual(events.length, 1, "Expected Enter to dispatch point-click.");
  assertEqual(events[0].detail.value, 1234.5, "Expected the first bar value.");
  assertTrue(enter.defaultPrevented, "Expected Enter to be prevented.");

  const space = new MockEvent("keydown", { key: " " });
  rects[0].dispatchEvent(space);
  assertEqual(events.length, 2, "Expected Space to dispatch point-click.");
  assertTrue(space.defaultPrevented, "Expected Space to be prevented.");

  const other = new MockEvent("keydown", { key: "a" });
  rects[0].dispatchEvent(other);
  assertEqual(events.length, 2, "Expected other keys to dispatch nothing.");
  assertTrue(
    !other.defaultPrevented,
    "Expected other keys not to be prevented."
  );
});

test("Without interactive bars have no button semantics or events", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-field", "amount");
  element.setAttribute("data-bound-rows", INTERACTIVE_ROWS);
  const events = collectPointClicks(element);
  const rects = interactiveBarRects(element);
  assertEqual(rects.length, 2, "Test setup: expected two rects.");

  assertTrue(
    rects[0].getAttribute("tabindex") === null,
    "Expected no tabindex without interactive."
  );
  assertTrue(
    rects[0].getAttribute("role") === null,
    "Expected no role without interactive."
  );

  rects[0].dispatchEvent(new MockEvent("click"));
  rects[0].dispatchEvent(new MockEvent("keydown", { key: "Enter" }));
  assertEqual(events.length, 0, "Expected no events without interactive.");
});

test("Re-rendering an interactive chart replaces bars without duplicating listeners", () => {
  const element = createBarChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-field", "amount");
  element.setAttribute("interactive", "");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"2026-03-01","amount":1}]'
  );
  assertEqual(
    interactiveBarRects(element).length,
    1,
    "Test setup: expected one bar."
  );
  const events = collectPointClicks(element);

  element.setAttribute("data-bound-rows", INTERACTIVE_ROWS);
  const rects = interactiveBarRects(element);
  assertEqual(rects.length, 2, "Expected re-render with two rects.");

  // The re-rendered shape carries exactly one listener: replaceChildren drops
  // the old shapes together with theirs.
  rects[0].dispatchEvent(new MockEvent("click"));
  assertEqual(
    events.length,
    1,
    "Expected exactly one event from a re-rendered rect."
  );
});

test("registerUIBarChart defines the ui-bar-chart custom element", () => {
  registerUIBarChart();
  assertTrue(
    typeof customElements.get("ui-bar-chart") === "function",
    "Expected ui-bar-chart to be defined."
  );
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
