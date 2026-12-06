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

const { UILineChart, registerUILineChart } = await import("../ui-line-chart.js");

// Layout constants mirrored from ui-line-chart.ts: a fixed 600x300 viewBox
// with a left margin for value labels and a bottom margin for categories.
const VIEW_WIDTH = 600;
const MARGIN_LEFT = 72;
const MARGIN_RIGHT = 16;
const MARGIN_BOTTOM = 40;
const PLOT_LEFT = MARGIN_LEFT;
const PLOT_RIGHT = VIEW_WIDTH - MARGIN_RIGHT;
const PLOT_BOTTOM = 300 - MARGIN_BOTTOM;

function createLineChart(): HTMLElement {
  const element = new UILineChart();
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

function findPaths(svg: MockElement): MockElement[] {
  return svg.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "path"
  );
}

function findCircles(svg: MockElement): MockElement[] {
  return svg.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "circle"
  );
}

function numberAttribute(element: MockElement, name: string): number {
  const value = element.getAttribute(name);
  assertTrue(value !== null, `Expected a ${name} attribute.`);
  return Number(value);
}

function tooltipOf(circle: MockElement): string {
  const tooltip = circle.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "title"
  );
  assertTrue(tooltip !== undefined, "Expected a title child on the circle.");
  return tooltip!.textContent;
}

/** Y coordinate of a value inside the svg's viewBox for the given tick range. */
function yOf(value: number, ticks: number[]): number {
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  return PLOT_BOTTOM - ((value - lo) / (hi - lo)) * (PLOT_BOTTOM - 16);
}

test("Two y-fields draw two paths and a legend", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "thisYear,lastYear");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","thisYear":10,"lastYear":8},{"month":"Feb","thisYear":14,"lastYear":9},{"month":"Mar","thisYear":12,"lastYear":11}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const paths = findPaths(svg!);
  assertEqual(paths.length, 2, "Expected one path per y-field.");
  // Colors resolve through --ui-chart-N tokens via style attributes, because
  // SVG presentation attributes cannot hold var() chains.
  assertEqual(paths[0].getAttribute("style"), "stroke: var(--ui-chart-1, #2563eb)");
  assertEqual(paths[1].getAttribute("style"), "stroke: var(--ui-chart-2, #16a34a)");

  const legend = findPart(element, "legend");
  assertTrue(legend !== undefined, "Expected a legend part.");
  assertEqual(legend!.style.display, "", "Expected the legend to be visible.");
  const items = legend!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.attributes.get("part") === "legend-item"
  );
  assertEqual(items.length, 2, "Expected one legend item per y-field.");
  // Each item is a color swatch followed by the field name.
  const nameOf = (item: MockElement): string => {
    const name = item.children.find(
      (child): child is MockElement =>
        child instanceof MockElement &&
        child.attributes.get("class") !== "legend-swatch"
    );
    assertTrue(name !== undefined, "Expected a field name in the item.");
    return name!.textContent;
  };
  assertEqual(nameOf(items[0]), "thisYear");
  assertEqual(nameOf(items[1]), "lastYear");
  assertEqual(
    (items[0].children[0] as MockElement).getAttribute("style"),
    "background: var(--ui-chart-1, #2563eb)",
    "Expected the first line color in the legend."
  );
  assertEqual(
    (items[1].children[0] as MockElement).getAttribute("style"),
    "background: var(--ui-chart-2, #16a34a)",
    "Expected the second line color in the legend."
  );
});

test("Each point is a circle with a category, field: value tooltip", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("format", "currency");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"2026-03-01","m":1234.5},{"month":"2026-04-01","m":2}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const circles = findCircles(svg!);
  assertEqual(circles.length, 2, "Expected one circle per point.");
  assertEqual(tooltipOf(circles[0]), "Mar 2026, m: $1,234.50");
  assertEqual(tooltipOf(circles[1]), "Apr 2026, m: $2.00");

  // Points are evenly spaced along x across the full plot width.
  const ticks = niceTicks(0, 1234.5);
  assertClose(
    numberAttribute(circles[0], "cx"),
    PLOT_LEFT,
    "Expected the first point at the left edge."
  );
  assertClose(
    numberAttribute(circles[1], "cx"),
    PLOT_RIGHT,
    "Expected the last point at the right edge."
  );
  assertClose(
    numberAttribute(circles[0], "cy"),
    yOf(1234.5, ticks),
    "Expected the circle centered on its value."
  );
});

test("A missing value breaks the line into two segments", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","m":1},{"month":"Feb"},{"month":"Mar","m":3}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");

  // The gap is skipped: one path with two M commands, and only two circles.
  const paths = findPaths(svg!);
  assertEqual(paths.length, 1, "Expected one path for the field.");
  const d = paths[0].getAttribute("d");
  assertTrue(d !== null, "Expected a d attribute on the path.");
  assertEqual(
    d!.split("M").length - 1,
    2,
    "Expected the missing value to break the line into two segments."
  );
  assertEqual(findCircles(svg!).length, 2, "Expected circles only at points.");

  // The empty row still takes its x slot, keeping the spacing even.
  const circles = findCircles(svg!);
  const firstX = numberAttribute(circles[0], "cx");
  const lastX = numberAttribute(circles[1], "cx");
  assertClose(
    firstX + (lastX - firstX) / 2,
    PLOT_LEFT + (PLOT_RIGHT - PLOT_LEFT) / 2,
    "Expected the middle row to keep its x slot."
  );
});

test("A field with no numeric values still draws its path", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "thisYear,lastYear");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","thisYear":10,"lastYear":null},{"month":"Feb","thisYear":14,"lastYear":"n/a"}]'
  );
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const paths = findPaths(svg!);
  assertEqual(paths.length, 2, "Expected one path per y-field.");
  assertEqual(
    paths[1].getAttribute("d"),
    "",
    "Expected the missing field to keep empty path data."
  );
  assertEqual(
    paths[1].getAttribute("style"),
    "stroke: var(--ui-chart-2, #16a34a)",
    "Expected the missing field's path to keep its line color."
  );
  assertEqual(findCircles(svg!).length, 2, "Expected circles only for points.");
});

test("A single y-field shows no legend", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("data-bound-rows", '[{"month":"Jan","m":1}]');
  const legend = findPart(element, "legend");
  assertTrue(legend !== undefined, "Expected a legend part to exist.");
  assertEqual(legend!.style.display, "none", "Expected the legend hidden.");
  assertEqual(legend!.children.length, 0, "Expected no legend items.");

  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(findPaths(svg!).length, 1, "Expected one path.");
});

test("No y-fields draws no lines or legend", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "");
  element.setAttribute("data-bound-rows", '[{"month":"Jan","m":1}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(findPaths(svg!).length, 0, "Expected no paths.");
  assertEqual(findCircles(svg!).length, 0, "Expected no circles.");
  const legend = findPart(element, "legend");
  assertEqual(legend!.style.display, "none");
});

test("At most 12 category labels are drawn on the x axis", () => {
  const rows: Array<{ month: string; m: number }> = [];
  for (let index = 0; index < 30; index++) {
    rows.push({ month: `row ${index}`, m: index + 1 });
  }
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("data-bound-rows", JSON.stringify(rows));
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  const labels = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.nodeName === "text" &&
      child.attributes.get("class") === "category-label"
  );
  assertTrue(
    labels.length <= 12,
    `Expected at most 12 labels, got ${labels.length}.`
  );
  assertEqual(labels.length, 10, "Expected every third label for 30 rows.");
  // All 30 rows are still drawn as circles even though labels thin out.
  assertEqual(findCircles(svg!).length, 30, "Expected a circle per row.");
});

test("Empty status shows a placeholder instead of the chart", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("data-bound-rows", '[{"month":"Jan","m":10}]');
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
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("data-bound-rows", '[{"month":"Jan","m":10}]');
  element.setAttribute("data-ds-status", "error");
  element.setAttribute("data-ds-error", "Request failed: 500");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.children.length, 0, "Expected no chart content.");
  assertEqual(findPart(element, "status")!.textContent, "\u2014");
  assertEqual(findPart(element, "error")!.textContent, "Request failed: 500");

  // Recovering to ready re-renders the chart.
  element.setAttribute("data-ds-status", "ready");
  assertEqual(findPaths(svg!).length, 1, "Expected the chart to render again.");
  assertEqual(findPart(element, "error")!.textContent, "");
});

test("Loading status shows an ellipsis instead of the chart", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("data-ds-status", "loading");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.children.length, 0, "Expected no chart content.");
  assertEqual(findPart(element, "status")!.textContent, "\u2026");
});

test("Title part is shown above the chart and labels the svg", () => {
  const element = createLineChart();
  element.setAttribute("title", "Revenue this year and last");
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "thisYear,lastYear");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","thisYear":10,"lastYear":8}]'
  );
  const titlePart = findPart(element, "title");
  assertEqual(titlePart!.textContent, "Revenue this year and last");
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(svg!.getAttribute("role"), "img");
  assertEqual(svg!.getAttribute("aria-label"), "Revenue this year and last");
  assertEqual(svg!.getAttribute("viewBox"), "0 0 600 300");
  assertEqual(svg!.getAttribute("width"), "100%");
});

test("Grid lines and tick labels cover the value axis", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("format", "currency");
  element.setAttribute("data-bound-rows", '[{"month":"Jan","m":30}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");

  const ticks = niceTicks(0, 30);
  assertEqual(ticks.length, 4, "Test setup: expected four ticks.");
  const lines = svg!.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "line"
  );
  assertEqual(lines.length, ticks.length, "Expected one line per tick.");
  const baseline = lines.find(
    (line) => line.attributes.get("class") === "baseline"
  );
  assertTrue(baseline !== undefined, "Expected a baseline line.");
  assertEqual(numberAttribute(baseline!, "y1"), yOf(0, ticks));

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
});

test("Large values draw compact tick labels but exact tooltips", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "revenue");
  element.setAttribute("format", "currency");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","revenue":18368749.06}]'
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

  const circles = findCircles(svg!);
  assertEqual(circles.length, 1, "Expected one circle.");
  assertEqual(
    tooltipOf(circles[0]),
    "Jan, revenue: $18,368,749.06",
    "Expected the tooltip to show the exact value."
  );
});

test("Changing attributes re-renders the chart", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "m");
  element.setAttribute("data-bound-rows", '[{"month":"Jan","m":10}]');
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  assertEqual(findPaths(svg!).length, 1);

  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","m":10,"n":5},{"month":"Feb","m":12,"n":7}]'
  );
  assertEqual(findPaths(svg!).length, 1, "Expected one path after re-render.");

  element.setAttribute("y-fields", "m,n");
  assertEqual(findPaths(svg!).length, 2, "Expected two paths after re-render.");
});

// Two fields over plain (non-date) categories: the raw category equals the
// label, and points are appended field-by-field (two per row, thisYear first).
const INTERACTIVE_ROWS =
  '[{"month":"Jan","thisYear":10,"lastYear":8},{"month":"Feb","thisYear":12,"lastYear":9}]';

function createInteractiveLineChart(): HTMLElement {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "thisYear,lastYear");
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

function interactiveLineCircles(element: HTMLElement): MockElement[] {
  const svg = findSvg(element);
  assertTrue(svg !== undefined, "Expected an svg element.");
  return findCircles(svg!);
}

test("Interactive points are focusable buttons with an aria-label", () => {
  const element = createInteractiveLineChart();
  const circles = interactiveLineCircles(element);
  assertEqual(circles.length, 4, "Test setup: expected four circles.");

  for (const circle of circles) {
    assertEqual(circle.getAttribute("tabindex"), "0", "Expected tabindex 0.");
    assertEqual(
      circle.getAttribute("role"),
      "button",
      "Expected role button."
    );
    // The accessible name mirrors the tooltip text.
    assertEqual(
      circle.getAttribute("aria-label"),
      tooltipOf(circle),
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
      "var(--ui-line-chart-focus-color, var(--ui-color-ring, #a1a1aa))"
    ),
    "Expected the focus ring to fall back to the theme tokens."
  );
});

test("Clicking an interactive point dispatches point-click with its field", () => {
  const element = createInteractiveLineChart();
  const events = collectPointClicks(element);
  const circles = interactiveLineCircles(element);

  circles[0].dispatchEvent(new MockEvent("click"));
  assertEqual(events.length, 1, "Expected one point-click event.");
  const detail = events[0].detail;
  assertEqual(detail.category, "Jan", "Expected the raw x value.");
  assertEqual(detail.label, "Jan", "Expected the formatted category.");
  assertEqual(detail.field, "thisYear", "Expected the series field name.");
  assertEqual(detail.value, 10, "Expected the numeric value.");
  assertEqual(detail.index, 0, "Expected the row index.");
  assertTrue(events[0].bubbles, "Expected the event to bubble.");
  assertTrue(events[0].composed, "Expected the event to be composed.");

  // Circles render field-by-field, so index 2 is the first lastYear point.
  circles[2].dispatchEvent(new MockEvent("click"));
  assertEqual(events.length, 2, "Expected the second click to dispatch.");
  assertEqual(events[1].detail.field, "lastYear");
  assertEqual(events[1].detail.value, 8);
  assertEqual(events[1].detail.index, 0, "Expected the first row index.");
});

test("Enter and Space activate an interactive point, other keys do not", () => {
  const element = createInteractiveLineChart();
  const events = collectPointClicks(element);
  const circles = interactiveLineCircles(element);

  const enter = new MockEvent("keydown", { key: "Enter" });
  circles[0].dispatchEvent(enter);
  assertEqual(events.length, 1, "Expected Enter to dispatch point-click.");
  assertEqual(events[0].detail.value, 10, "Expected the first point value.");
  assertTrue(enter.defaultPrevented, "Expected Enter to be prevented.");

  const space = new MockEvent("keydown", { key: " " });
  circles[1].dispatchEvent(space);
  assertEqual(events.length, 2, "Expected Space to dispatch point-click.");
  assertEqual(events[1].detail.index, 1, "Expected the second row index.");
  assertTrue(space.defaultPrevented, "Expected Space to be prevented.");

  const other = new MockEvent("keydown", { key: "a" });
  circles[0].dispatchEvent(other);
  assertEqual(events.length, 2, "Expected other keys to dispatch nothing.");
  assertTrue(
    !other.defaultPrevented,
    "Expected other keys not to be prevented."
  );
});

test("Without interactive points have no button semantics or events", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "thisYear,lastYear");
  element.setAttribute("data-bound-rows", INTERACTIVE_ROWS);
  const events = collectPointClicks(element);
  const circles = interactiveLineCircles(element);
  assertEqual(circles.length, 4, "Test setup: expected four circles.");

  assertTrue(
    circles[0].getAttribute("tabindex") === null,
    "Expected no tabindex without interactive."
  );
  assertTrue(
    circles[0].getAttribute("role") === null,
    "Expected no role without interactive."
  );

  circles[0].dispatchEvent(new MockEvent("click"));
  circles[0].dispatchEvent(new MockEvent("keydown", { key: "Enter" }));
  assertEqual(events.length, 0, "Expected no events without interactive.");
});

test("Re-rendering an interactive chart replaces points without duplicating listeners", () => {
  const element = createLineChart();
  element.setAttribute("x-field", "month");
  element.setAttribute("y-fields", "thisYear");
  element.setAttribute("interactive", "");
  element.setAttribute(
    "data-bound-rows",
    '[{"month":"Jan","thisYear":10}]'
  );
  assertEqual(
    interactiveLineCircles(element).length,
    1,
    "Test setup: expected one circle."
  );
  const events = collectPointClicks(element);

  element.setAttribute("y-fields", "thisYear,lastYear");
  element.setAttribute("data-bound-rows", INTERACTIVE_ROWS);
  const circles = interactiveLineCircles(element);
  assertEqual(circles.length, 4, "Expected re-render with four circles.");

  // The re-rendered shape carries exactly one listener: replaceChildren drops
  // the old shapes together with theirs.
  circles[0].dispatchEvent(new MockEvent("click"));
  assertEqual(
    events.length,
    1,
    "Expected exactly one event from a re-rendered circle."
  );
});

test("registerUILineChart defines the ui-line-chart custom element", () => {
  registerUILineChart();
  assertTrue(
    typeof customElements.get("ui-line-chart") === "function",
    "Expected ui-line-chart to be defined."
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
