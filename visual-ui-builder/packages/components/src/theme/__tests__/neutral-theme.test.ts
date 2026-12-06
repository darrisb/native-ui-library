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

/** Hand-written fake DOM: just enough of Element/Document for the theme installer. */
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
  children: MockElement[] = [];
  private text: string = "";

  constructor(nodeName?: string) {
    this.nodeName = nodeName?.toLowerCase() ?? "element";
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name.toLowerCase(), String(value));
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name.toLowerCase()) ?? null;
  }

  appendChild(child: MockElement): MockElement {
    this.children.push(child);
    return child;
  }

  get textContent(): string {
    return this.text;
  }

  set textContent(value: string) {
    this.text = value;
  }

  /** Supports the simple "tag[attr="value"]" selector used by the installer. */
  querySelector(selector: string): MockElement | null {
    const match = /^([a-z]+)\[([a-z-]+)="([^"]*)"\]$/i.exec(selector);
    for (const child of this.children) {
      if (match) {
        if (
          child.nodeName === match[1].toLowerCase() &&
          child.attributes.get(match[2]) === match[3]
        ) {
          return child;
        }
      } else if (child.nodeName === selector.toLowerCase()) {
        return child;
      }
    }
    return null;
  }
}

class MockDocument {
  readonly head = new MockElement("head");
  readonly body = new MockElement("body");

  createElement(tagName: string): MockElement {
    return new MockElement(tagName);
  }
}

function createDocument(): MockDocument {
  return new MockDocument();
}

function themeStyleElements(doc: MockDocument): MockElement[] {
  return doc.head.children.filter(
    (child) =>
      child.nodeName === "style" &&
      child.getAttribute("data-ui-theme") === "neutral"
  );
}

/** Extracts the declarations of the first block following a selector. */
function extractBlock(css: string, selector: string): string {
  const start = css.indexOf(selector);
  assertTrue(start !== -1, `Expected the CSS to contain ${selector}.`);
  const braceStart = css.indexOf("{", start);
  const braceEnd = css.indexOf("}", braceStart);
  assertTrue(
    braceStart !== -1 && braceEnd !== -1,
    `Expected ${selector} to open and close a block.`
  );
  return css.slice(braceStart + 1, braceEnd);
}

function declarationLines(block: string): string[] {
  return block
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("--ui-"));
}

const LIGHT_DECLARATIONS: readonly string[] = [
  "--ui-color-background: #ffffff;",
  "--ui-color-foreground: #09090b;",
  "--ui-color-muted: #f4f4f5;",
  "--ui-color-muted-foreground: #71717a;",
  "--ui-color-border: #e4e4e7;",
  "--ui-color-input: #e4e4e7;",
  "--ui-color-ring: #a1a1aa;",
  "--ui-color-primary: #18181b;",
  "--ui-color-primary-foreground: #fafafa;",
  "--ui-color-secondary: #f4f4f5;",
  "--ui-color-secondary-foreground: #18181b;",
  "--ui-color-accent: #2563eb;",
  "--ui-color-accent-foreground: #fafafa;",
  "--ui-color-success: #16a34a;",
  "--ui-color-success-foreground: #ffffff;",
  "--ui-color-success-muted: #f0fdf4;",
  "--ui-color-warning: #d97706;",
  "--ui-color-warning-foreground: #ffffff;",
  "--ui-color-warning-muted: #fffbeb;",
  "--ui-color-danger: #dc2626;",
  "--ui-color-danger-foreground: #ffffff;",
  "--ui-color-danger-muted: #fef2f2;",
  "--ui-color-info: #2563eb;",
  "--ui-color-info-foreground: #ffffff;",
  "--ui-color-info-muted: #eff6ff;",
  "--ui-chart-1: #18181b;",
  "--ui-chart-2: #52525b;",
  "--ui-chart-3: #a1a1aa;",
  "--ui-chart-4: #2563eb;",
  "--ui-chart-5: #d4d4d8;",
  "--ui-radius: 0.375rem;",
  "--ui-font-family: Inter, system-ui, sans-serif;",
  "--ui-font-size: 0.875rem;",
  "--ui-shadow-sm: 0 1px 2px rgb(0 0 0 / 0.05);",
];

const DARK_DECLARATIONS: readonly string[] = [
  "--ui-color-background: #09090b;",
  "--ui-color-foreground: #fafafa;",
  "--ui-color-muted: #27272a;",
  "--ui-color-muted-foreground: #a1a1aa;",
  "--ui-color-border: #27272a;",
  "--ui-color-input: #27272a;",
  "--ui-color-ring: #52525b;",
  "--ui-color-primary: #fafafa;",
  "--ui-color-primary-foreground: #18181b;",
  "--ui-color-secondary: #27272a;",
  "--ui-color-secondary-foreground: #fafafa;",
  "--ui-color-success: #4ade80;",
  "--ui-color-success-muted: #052e16;",
  "--ui-color-warning: #fbbf24;",
  "--ui-color-warning-muted: #451a03;",
  "--ui-color-danger: #f87171;",
  "--ui-color-danger-muted: #450a0a;",
  "--ui-color-info: #60a5fa;",
  "--ui-color-info-muted: #172554;",
  "--ui-chart-1: #fafafa;",
  "--ui-chart-2: #a1a1aa;",
  "--ui-chart-3: #52525b;",
  "--ui-chart-4: #3b82f6;",
  "--ui-chart-5: #71717a;",
  "--ui-shadow-sm: 0 1px 2px rgb(0 0 0 / 0.3);",
];

const { NEUTRAL_THEME_CSS, installNeutralTheme } = await import(
  "../neutral-theme.js"
);

test("NEUTRAL_THEME_CSS defines every light token on :root", () => {
  const rootBlock = extractBlock(NEUTRAL_THEME_CSS, ":root {");
  for (const declaration of LIGHT_DECLARATIONS) {
    assertTrue(
      rootBlock.includes(declaration),
      `Expected the light theme to define ${declaration}`
    );
  }
  assertEqual(
    declarationLines(rootBlock).length,
    LIGHT_DECLARATIONS.length,
    "Expected the light block to define exactly the shared tokens."
  );
});

test("NEUTRAL_THEME_CSS defines the dark tokens under [data-theme=dark]", () => {
  const darkBlock = extractBlock(
    NEUTRAL_THEME_CSS,
    '[data-theme="dark"] {'
  );
  for (const declaration of DARK_DECLARATIONS) {
    assertTrue(
      darkBlock.includes(declaration),
      `Expected the dark theme to define ${declaration}`
    );
  }
});

test("Dark tokens are scoped to the prefers-color-scheme media query", () => {
  assertTrue(
    NEUTRAL_THEME_CSS.includes("@media (prefers-color-scheme: dark)"),
    "Expected a prefers-color-scheme dark media query."
  );
  assertTrue(
    NEUTRAL_THEME_CSS.includes(':root:not([data-theme="light"])'),
    "Expected the dark media query to target :root:not([data-theme=light])."
  );
  const mediaBlock = extractBlock(
    NEUTRAL_THEME_CSS,
    ':root:not([data-theme="light"]) {'
  );
  for (const declaration of DARK_DECLARATIONS) {
    assertTrue(
      mediaBlock.includes(declaration),
      `Expected the media query to define ${declaration}`
    );
  }
  const backgroundOccurrences = NEUTRAL_THEME_CSS.split(
    "--ui-color-background: #09090b;"
  ).length - 1;
  assertEqual(
    backgroundOccurrences,
    2,
    "Expected the dark background token in both dark scopes."
  );
});

test("installNeutralTheme adds exactly one style element", () => {
  const doc = createDocument();
  installNeutralTheme(doc as unknown as Document);
  const styleElements = doc.head.children.filter(
    (child) => child.nodeName === "style"
  );
  assertEqual(styleElements.length, 1);
  const themeStyle = themeStyleElements(doc)[0];
  assertTrue(themeStyle !== undefined, "Expected a theme style element.");
  assertEqual(themeStyle!.getAttribute("data-ui-theme"), "neutral");
  assertEqual(themeStyle!.textContent, NEUTRAL_THEME_CSS);
});

test("installNeutralTheme is idempotent when called twice", () => {
  const doc = createDocument();
  installNeutralTheme(doc as unknown as Document);
  installNeutralTheme(doc as unknown as Document);
  const styleElements = doc.head.children.filter(
    (child) => child.nodeName === "style"
  );
  assertEqual(styleElements.length, 1, "Expected exactly one style element.");
  assertEqual(themeStyleElements(doc).length, 1);
});

test("installNeutralTheme keeps unrelated head elements", () => {
  const doc = createDocument();
  const unrelated = doc.createElement("script");
  doc.head.appendChild(unrelated);
  installNeutralTheme(doc as unknown as Document);
  assertEqual(doc.head.children.length, 2);
  assertTrue(doc.head.children.includes(unrelated));
  assertEqual(themeStyleElements(doc).length, 1);
});

test("installNeutralTheme sets body background and color from the tokens", () => {
  const doc = createDocument();
  installNeutralTheme(doc as unknown as Document);
  assertEqual(
    doc.body.style.getPropertyValue("background-color"),
    "var(--ui-color-background, #ffffff)"
  );
  assertEqual(
    doc.body.style.getPropertyValue("color"),
    "var(--ui-color-foreground, #09090b)"
  );
});

test("installNeutralTheme defaults to the global document", () => {
  const doc = createDocument();
  const globals = globalThis as Record<string, unknown>;
  globals.document = doc;
  try {
    installNeutralTheme();
    assertEqual(themeStyleElements(doc).length, 1);
    assertEqual(
      doc.body.style.getPropertyValue("background-color"),
      "var(--ui-color-background, #ffffff)"
    );
  } finally {
    delete globals.document;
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