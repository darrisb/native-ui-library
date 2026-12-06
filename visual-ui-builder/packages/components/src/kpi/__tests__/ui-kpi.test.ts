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

interface CustomElementLike {
  attributeChangedCallback?(
    name: string,
    oldValue: string | null,
    newValue: string | null
  ): void;
  connectedCallback?(): void;
}

class MockNode {
  children: MockNode[] = [];
  private text: string = "";
  parentNode: MockNode | null = null;

  appendChild(child: MockNode): MockNode {
    child.parentNode = this;
    this.children.push(child);
    return child;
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

  globals.document = {
    createElement: (tagName: string): MockElement => new MockElement(tagName),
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

const { UIKpi, registerUIKpi } = await import("../ui-kpi.js");

function createKpiElement(): HTMLElement {
  const element = new UIKpi();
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

function findLabelPart(element: HTMLElement): MockElement | undefined {
  return findPart(element, "label");
}

function findValuePart(element: HTMLElement): MockElement | undefined {
  return findPart(element, "value");
}

function findErrorPart(element: HTMLElement): MockElement | undefined {
  return findPart(element, "error");
}

test("Static value renders the value attribute as given", () => {
  const element = createKpiElement();
  element.setAttribute("label", "Revenue");
  element.setAttribute("value", "42,000 units");
  const labelPart = findLabelPart(element);
  const valuePart = findValuePart(element);
  assertTrue(labelPart !== undefined, "Expected a label part element.");
  assertTrue(valuePart !== undefined, "Expected a value part element.");
  assertEqual(labelPart!.textContent, "Revenue");
  assertEqual(valuePart!.textContent, "42,000 units");
});

test("Value comes from the first bound row with a currency format", () => {
  const element = createKpiElement();
  element.setAttribute("label", "Revenue");
  element.setAttribute("value-field", "amount");
  element.setAttribute("format", "currency");
  element.setAttribute("data-bound-rows", '[{"amount":1234.5},{"amount":9}]');
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, "$1,234.50");
});

test("Bound values show the exact figure by default", () => {
  const element = createKpiElement();
  element.setAttribute("label", "Revenue");
  element.setAttribute("value-field", "amount");
  element.setAttribute("format", "currency");
  element.setAttribute("data-bound-rows", '[{"amount":18368749.06}]');
  const valuePart = findValuePart(element);
  assertEqual(
    valuePart!.textContent,
    "$18,368,749.06",
    "Expected the exact value without compact abbreviation."
  );
});

test("The boolean compact attribute abbreviates large values", () => {
  const element = createKpiElement();
  element.setAttribute("label", "Revenue");
  element.setAttribute("value-field", "amount");
  element.setAttribute("format", "currency");
  element.setAttribute("compact", "");
  element.setAttribute("data-bound-rows", '[{"amount":18368749.06}]');
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, "$18.4M");
});

test("Compact keeps small values plain and honors the number format", () => {
  const element = createKpiElement();
  element.setAttribute("value-field", "count");
  element.setAttribute("compact", "");
  element.setAttribute("data-bound-rows", '[{"count":18400}]');
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, "18.4K");

  const small = createKpiElement();
  small.setAttribute("value-field", "count");
  small.setAttribute("compact", "");
  small.setAttribute("data-bound-rows", '[{"count":999}]');
  const smallValue = findValuePart(small);
  assertEqual(smallValue!.textContent, "999");
});

test("Value attribute is shown when value-field is set but no rows exist", () => {
  const element = createKpiElement();
  element.setAttribute("value-field", "amount");
  element.setAttribute("value", "fallback");
  element.setAttribute("data-bound-rows", "[]");
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, "fallback");
});

test("Loading status shows an ellipsis in the value part", () => {
  const element = createKpiElement();
  element.setAttribute("value", "stale");
  element.setAttribute("data-ds-status", "loading");
  const valuePart = findValuePart(element);
  const errorPart = findErrorPart(element);
  assertEqual(valuePart!.textContent, "\u2026");
  assertEqual(errorPart!.textContent, "");
});

test("Empty status shows an em dash placeholder", () => {
  const element = createKpiElement();
  element.setAttribute("data-ds-status", "empty");
  element.setAttribute("data-bound-rows", "[]");
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, "\u2014");
});

test("Missing value attribute shows an em dash placeholder", () => {
  const element = createKpiElement();
  element.setAttribute("label", "Sessions");
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, "\u2014");
});

test("Error status shows the data-ds-error text in the error part", () => {
  const element = createKpiElement();
  element.setAttribute("data-ds-status", "error");
  element.setAttribute("data-ds-error", "Request failed: 500");
  const valuePart = findValuePart(element);
  const errorPart = findErrorPart(element);
  assertEqual(valuePart!.textContent, "\u2014");
  assertEqual(errorPart!.textContent, "Request failed: 500");
});

test("Error part is cleared once the status recovers", () => {
  const element = createKpiElement();
  element.setAttribute("data-ds-status", "error");
  element.setAttribute("data-ds-error", "Request failed: 500");
  element.setAttribute("data-ds-status", "ready");
  element.setAttribute("value", "12");
  const errorPart = findErrorPart(element);
  const valuePart = findValuePart(element);
  assertEqual(errorPart!.textContent, "");
  assertEqual(valuePart!.textContent, "12");
});

test("Label text is treated as literal text rather than HTML", () => {
  const element = createKpiElement();
  const malicious = "<img src=x onerror=alert(1)>";
  element.setAttribute("label", malicious);
  const labelPart = findLabelPart(element);
  assertEqual(labelPart!.textContent, malicious);
  const htmlChild = labelPart!.children.find(
    (child) => child instanceof MockElement && child.nodeName === "img"
  );
  assertEqual(htmlChild, undefined, "Expected no img child element.");
});

test("Value text is treated as literal text rather than HTML", () => {
  const element = createKpiElement();
  const malicious = "<script>alert(1)</script>";
  element.setAttribute("value", malicious);
  const valuePart = findValuePart(element);
  assertEqual(valuePart!.textContent, malicious);
  const htmlChild = valuePart!.children.find(
    (child) => child instanceof MockElement && child.nodeName === "script"
  );
  assertEqual(htmlChild, undefined, "Expected no script child element.");
});

test("Multiple KPI instances remain independent", () => {
  const first = createKpiElement();
  first.setAttribute("label", "Revenue");
  first.setAttribute("value", "$1,000");

  const second = createKpiElement();
  second.setAttribute("label", "Users");
  second.setAttribute("value-field", "count");
  second.setAttribute("data-bound-rows", '[{"count":5}]');

  const firstValue = findValuePart(first);
  const secondValue = findValuePart(second);
  assertEqual(firstValue!.textContent, "$1,000");
  assertEqual(secondValue!.textContent, "5");
});

test("Host CSS makes the component a block-level tile", () => {
  const element = createKpiElement();
  const shadow = (element as unknown as MockElement).shadowRoot;
  const styleElement = shadow!.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "style"
  );
  const styles = styleElement?.textContent ?? "";
  assertTrue(
    styles.includes(":host {") && styles.includes("display: block"),
    "Expected :host to use display: block."
  );
  assertTrue(
    styles.includes('[part="label"]') && styles.includes('[part="value"]'),
    "Expected label and value parts to be styled."
  );
});

test("KPI shadow styles fall back to theme tokens", () => {
  const element = createKpiElement();
  const shadow = (element as unknown as MockElement).shadowRoot;
  const styleElement = shadow!.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "style"
  );
  const styles = styleElement?.textContent ?? "";
  assertTrue(
    styles.includes(
      "var(--ui-kpi-label-color, var(--ui-color-muted-foreground, #71717a))"
    ),
    "Expected the label to fall back to --ui-color-muted-foreground."
  );
  assertTrue(
    styles.includes(
      "var(--ui-kpi-value-color, var(--ui-color-foreground, #09090b))"
    ),
    "Expected the value to fall back to --ui-color-foreground."
  );
  assertTrue(
    styles.includes(
      "var(--ui-kpi-error-color, var(--ui-color-danger, #dc2626))"
    ),
    "Expected the error to fall back to --ui-color-danger."
  );
});

test("registerUIKpi defines the ui-kpi custom element", () => {
  registerUIKpi();
  assertTrue(
    typeof customElements.get("ui-kpi") === "function",
    "Expected ui-kpi to be defined."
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
