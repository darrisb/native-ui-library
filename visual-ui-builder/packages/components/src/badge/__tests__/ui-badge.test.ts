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

class MockStyle {
  readonly properties = new Map<string, string>();

  setProperty(name: string, value: string): void {
    this.properties.set(name, value);
  }

  getPropertyValue(name: string): string {
    return this.properties.get(name) ?? "";
  }

  removeProperty(name: string): void {
    this.properties.delete(name);
  }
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

  removeAttribute(name: string): void {
    this.attributes.delete(name.toLowerCase());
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

const {
  ComponentRegistry,
  badgeDefinition,
} = await import("@visual-ui/core");

const { UIBadge, registerUIBadge } = await import("../ui-badge.js");
const { registerBadge } = await import("../register-badge.js");
const {
  NativeComponentRegistry,
} = await import("../../registry/native-component-registry.js");

function createBadgeElement(): HTMLElement {
  const element = new UIBadge();
  (element as unknown as CustomElementLike).connectedCallback?.();
  return element;
}

function findBadgePart(element: HTMLElement): MockElement | undefined {
  const shadow = (element as unknown as MockElement).shadowRoot;
  if (!shadow) {
    return undefined;
  }
  return shadow.children.find(
    (child): child is MockElement =>
      child instanceof MockElement &&
      child.attributes.get("part") === "badge"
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

test("Default badge renders an empty label", () => {
  const element = createBadgeElement();
  const badgePart = findBadgePart(element);
  assertTrue(badgePart !== undefined, "Expected a badge part element.");
  assertEqual(badgePart!.textContent, "");
});

test("Label attribute is rendered via textContent", () => {
  const element = createBadgeElement();
  element.setAttribute("label", "Paid");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.textContent, "Paid");
});

test("Label is treated as literal text rather than HTML", () => {
  const element = createBadgeElement();
  const malicious = '<script>alert("test")</script>';
  element.setAttribute("label", malicious);
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.textContent, malicious);
  const htmlChild = badgePart!.children.find(
    (child) => child instanceof MockElement && child.nodeName === "script"
  );
  assertEqual(htmlChild, undefined, "Expected no script child element.");
});

test("Default tone and variant are neutral and soft", () => {
  const element = createBadgeElement();
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "neutral");
  assertEqual(badgePart!.attributes.get("data-variant"), "soft");
});

test("Tone success sets data-tone to success", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "success");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "success");
});

test("Tone warning sets data-tone to warning", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "warning");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "warning");
});

test("Tone danger sets data-tone to danger", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "danger");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "danger");
});

test("Tone info sets data-tone to info", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "info");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "info");
});

test("Tone neutral sets data-tone to neutral", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "neutral");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "neutral");
});

test("Variant soft sets data-variant to soft", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "danger");
  element.setAttribute("variant", "soft");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-variant"), "soft");
});

test("Variant solid sets data-variant to solid", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "danger");
  element.setAttribute("variant", "solid");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-variant"), "solid");
});

test("Variant outline sets data-variant to outline", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "danger");
  element.setAttribute("variant", "outline");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-variant"), "outline");
});

test("Unknown tone falls back to neutral", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "purple");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "neutral");
});

test("Unknown variant falls back to soft", () => {
  const element = createBadgeElement();
  element.setAttribute("variant", "gradient");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-variant"), "soft");
});

test("Changing the tone attribute updates data-tone", () => {
  const element = createBadgeElement();
  element.setAttribute("tone", "success");
  element.setAttribute("tone", "danger");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-tone"), "danger");
});

test("Changing the variant attribute updates data-variant", () => {
  const element = createBadgeElement();
  element.setAttribute("variant", "solid");
  element.setAttribute("variant", "outline");
  const badgePart = findBadgePart(element);
  assertEqual(badgePart!.attributes.get("data-variant"), "outline");
});

test("Host CSS makes the badge an inline-flex container", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(":host {") && styles.includes("display: inline-flex"),
    "Expected :host to use display: inline-flex."
  );
});

test("Badge part CSS applies the pill shape", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes("border-radius: var(--ui-badge-radius, 9999px)"),
    "Expected the badge part to use a 9999px border radius via --ui-badge-radius."
  );
});

test("Badge part CSS applies the compact padding", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes("padding: var(--ui-badge-padding, 0.125rem 0.5rem)"),
    "Expected the badge part to use compact padding via --ui-badge-padding."
  );
});

test("Badge part CSS applies the small font size and weight", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes("font-size: var(--ui-badge-font-size, 0.75rem)"),
    "Expected the badge part to use a 0.75rem font size via --ui-badge-font-size."
  );
  assertTrue(
    styles.includes("font-weight: var(--ui-badge-font-weight, 500)"),
    "Expected the badge part to use font weight 500 via --ui-badge-font-weight."
  );
});

test("Soft variants fall back to muted tone tokens and tone text", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-success-soft-background, var(--ui-color-success-muted, #f0fdf4))"
    ),
    "Expected soft success background to fall back to --ui-color-success-muted, then #f0fdf4."
  );
  assertTrue(
    styles.includes(
      "color: var(--ui-badge-success-soft-color, var(--ui-color-success, #16a34a))"
    ),
    "Expected soft success text to fall back to --ui-color-success, then #16a34a."
  );
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-warning-soft-background, var(--ui-color-warning-muted, #fffbeb))"
    ),
    "Expected soft warning background to fall back to --ui-color-warning-muted, then #fffbeb."
  );
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-danger-soft-background, var(--ui-color-danger-muted, #fef2f2))"
    ),
    "Expected soft danger background to fall back to --ui-color-danger-muted, then #fef2f2."
  );
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-info-soft-background, var(--ui-color-info-muted, #eff6ff))"
    ),
    "Expected soft info background to fall back to --ui-color-info-muted, then #eff6ff."
  );
});

test("Solid variants fall back to tone tokens with foreground text", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-danger-solid-background, var(--ui-color-danger, #dc2626))"
    ),
    "Expected solid danger background to fall back to --ui-color-danger, then #dc2626."
  );
  assertTrue(
    styles.includes(
      "color: var(--ui-badge-danger-solid-color, var(--ui-color-danger-foreground, #ffffff))"
    ),
    "Expected solid danger text to fall back to --ui-color-danger-foreground, then #ffffff."
  );
  assertTrue(
    styles.includes(
      "color: var(--ui-badge-info-solid-color, var(--ui-color-info-foreground, #ffffff))"
    ),
    "Expected solid info text to fall back to --ui-color-info-foreground, then #ffffff."
  );
});

test("Outline variants use a transparent background with tone border and text", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      '[part="badge"][data-tone="warning"][data-variant="outline"]'
    ),
    "Expected an outline rule for the warning tone."
  );
  assertTrue(
    styles.includes(
      "border-color: var(--ui-badge-warning-outline-border, var(--ui-color-warning, #d97706))"
    ),
    "Expected outline warning border to fall back to --ui-color-warning, then #d97706."
  );
  assertTrue(
    styles.includes(
      "color: var(--ui-badge-warning-outline-color, var(--ui-color-warning, #d97706))"
    ),
    "Expected outline warning text to fall back to --ui-color-warning, then #d97706."
  );
  const outlineRule = styles.slice(
    styles.indexOf('[part="badge"][data-tone="warning"][data-variant="outline"]')
  );
  const outlineBlock = outlineRule.slice(
    0,
    outlineRule.indexOf("}")
  );
  assertTrue(
    outlineBlock.includes("background: transparent"),
    "Expected the outline variant to use a transparent background."
  );
});

test("Neutral soft uses the muted and foreground tokens", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-neutral-soft-background, var(--ui-color-muted, #f4f4f5))"
    ),
    "Expected neutral soft background to fall back to --ui-color-muted, then #f4f4f5."
  );
  assertTrue(
    styles.includes(
      "color: var(--ui-badge-neutral-soft-color, var(--ui-color-foreground, #09090b))"
    ),
    "Expected neutral soft text to fall back to --ui-color-foreground, then #09090b."
  );
});

test("Neutral solid inverts the foreground and background tokens", () => {
  const element = createBadgeElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "background: var(--ui-badge-neutral-solid-background, var(--ui-color-foreground, #09090b))"
    ),
    "Expected neutral solid background to fall back to --ui-color-foreground, then #09090b."
  );
  assertTrue(
    styles.includes(
      "color: var(--ui-badge-neutral-solid-color, var(--ui-color-background, #ffffff))"
    ),
    "Expected neutral solid text to fall back to --ui-color-background, then #ffffff."
  );
});

test("registerUIBadge defines the ui-badge custom element", () => {
  registerUIBadge();
  assertTrue(
    typeof customElements.get("ui-badge") === "function",
    "Expected ui-badge to be defined."
  );
});

test("registerUIBadge is idempotent", () => {
  const first = customElements.get("ui-badge");
  registerUIBadge();
  registerUIBadge();
  const second = customElements.get("ui-badge");
  assertEqual(
    second,
    first,
    "Expected repeated registration to keep the same element constructor."
  );
});

test("badgeDefinition describes the badge component", () => {
  assertEqual(badgeDefinition.type, "badge");
  assertEqual(badgeDefinition.category, "content");
  const propertyNames = badgeDefinition.properties.map(
    (property) => property.name
  );
  assertTrue(
    propertyNames.includes("label") &&
      propertyNames.includes("tone") &&
      propertyNames.includes("variant"),
    "Expected label, tone, and variant properties."
  );
});

test("registerBadge registers metadata and the native tag mapping", () => {
  const metadataRegistry = new ComponentRegistry();
  const nativeRegistry = new NativeComponentRegistry();
  registerBadge(metadataRegistry, nativeRegistry);
  assertEqual(metadataRegistry.lookup("badge")?.type, "badge");
  assertEqual(nativeRegistry.lookupTag("badge"), "ui-badge");
});

test("registerBadge is idempotent", () => {
  const metadataRegistry = new ComponentRegistry();
  const nativeRegistry = new NativeComponentRegistry();
  registerBadge(metadataRegistry, nativeRegistry);
  registerBadge(metadataRegistry, nativeRegistry);
  assertEqual(metadataRegistry.list().length, 1);
  assertEqual(nativeRegistry.list().length, 1);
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