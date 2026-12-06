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

class MockEvent {
  readonly type: string;
  readonly bubbles: boolean;
  readonly composed: boolean;
  readonly detail: Record<string, unknown>;
  defaultPrevented = false;
  propagationStopped = false;

  constructor(
    type: string,
    options: { bubbles?: boolean; composed?: boolean; detail?: Record<string, unknown> } = {}
  ) {
    this.type = type;
    this.bubbles = options.bubbles ?? false;
    this.composed = options.composed ?? false;
    this.detail = options.detail ?? {};
  }

  stopPropagation(): void {
    this.propagationStopped = true;
  }
}

class MockNode {
  children: MockNode[] = [];
  private text: string = "";
  parentNode: MockNode | null = null;
  private listeners = new Map<string, Array<(event: MockEvent) => void>>();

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
}

class MockShadowRoot extends MockNode {}

class MockElement extends MockNode {
  readonly nodeName: string;
  readonly attributes = new Map<string, string>();
  shadowRoot: MockShadowRoot | null = null;
  disabled = false;
  colSpan = 0;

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
    const lowerName = name.toLowerCase();
    const oldValue = this.attributes.get(lowerName) ?? null;
    this.attributes.delete(lowerName);
    const customLike = this as unknown as CustomElementLike;
    if (
      typeof customLike.attributeChangedCallback === "function" &&
      oldValue !== null
    ) {
      customLike.attributeChangedCallback(lowerName, oldValue, null);
    }
  }

  attachShadow(_init: { mode: string }): MockShadowRoot {
    const root = new MockShadowRoot();
    root.parentNode = this;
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

  globals.CustomEvent = MockEvent;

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
  cellText,
  isNumericColumn,
  isSafeCellHref,
  buildCellHref,
  renderCellContent,
} = await import("../cells.js");
import type {
  CellDocument,
  TableRowRecord,
} from "../cells.js";
import type { TableColumn, TableCellType } from "@visual-ui/core";

const doc = globalThis.document as unknown as CellDocument;

function column(
  field: string,
  type?: TableCellType,
  options?: TableColumn["options"]
): TableColumn {
  return { field, label: field, type, options };
}

function asElement(content: Element | string): MockElement {
  assertTrue(typeof content !== "string", "Expected an element cell.");
  return content as unknown as MockElement;
}

// === TESTS ===

test("cellText maps null and undefined to empty text", () => {
  assertEqual(cellText(null), "");
  assertEqual(cellText(undefined), "");
  assertEqual(cellText(0), "0");
  assertEqual(cellText(false), "false");
  assertEqual(cellText("Alice"), "Alice");
});

test("text columns render the raw value as a string", () => {
  const row: TableRowRecord = { name: "Alice" };
  assertEqual(renderCellContent(doc, column("name", "text"), row), "Alice");
  assertEqual(renderCellContent(doc, column("name"), row), "Alice");
});

test("unknown column types fall back to text", () => {
  const row: TableRowRecord = { name: "Alice" };
  const bogus = column("name", "sparkline" as TableCellType);
  assertEqual(renderCellContent(doc, bogus, row), "Alice");
});

test("number columns use exact formatting", () => {
  assertEqual(
    renderCellContent(doc, column("amount", "number"), { amount: 1234.5 }),
    "1,234.5"
  );
  assertEqual(
    renderCellContent(doc, column("amount", "number"), { amount: "abc" }),
    "abc",
    "Expected a non-numeric value to fall back to text."
  );
  assertEqual(
    renderCellContent(doc, column("amount", "number"), { amount: null }),
    ""
  );
});

test("currency columns default to USD and honour options.currency", () => {
  assertEqual(
    renderCellContent(doc, column("amount", "currency"), { amount: 1234.5 }),
    "$1,234.50"
  );
  assertEqual(
    renderCellContent(
      doc,
      column("amount", "currency", { currency: "EUR" }),
      { amount: 1234.5 }
    ),
    "€1,234.50"
  );
  assertEqual(
    renderCellContent(doc, column("amount", "currency"), { amount: "abc" }),
    "abc"
  );
  assertEqual(
    renderCellContent(
      doc,
      column("amount", "currency", { currency: "NOPE" }),
      { amount: 1234.5 }
    ),
    "1234.5",
    "Expected an invalid currency code to fall back to plain text."
  );
});

test("percent columns render as percentages", () => {
  assertEqual(
    renderCellContent(doc, column("share", "percent"), { share: 0.1234 }),
    "12.3%"
  );
  assertEqual(
    renderCellContent(doc, column("share", "percent"), { share: "abc" }),
    "abc"
  );
});

test("date columns show calendar dates as Mar 5, 2026", () => {
  assertEqual(
    renderCellContent(doc, column("day", "date"), { day: "2026-03-05" }),
    "Mar 5, 2026"
  );
});

test("date columns include the time for date-time values", () => {
  assertEqual(
    renderCellContent(doc, column("at", "date"), {
      at: "2026-03-05T14:30:00Z",
    }),
    "Mar 5, 2026, 2:30 PM"
  );
  const local = renderCellContent(doc, column("at", "date"), {
    at: "2026-03-05T14:30:00",
  });
  assertTrue(typeof local === "string", "Expected a string cell.");
  assertTrue(
    (local as string).includes("Mar 5, 2026"),
    `Expected the date part in "${String(local)}".`
  );
  assertTrue(
    /\d{1,2}:\d{2}/.test(local as string),
    "Expected a time-of-day in the formatted date-time."
  );
});

test("non-parseable dates fall back to text", () => {
  assertEqual(
    renderCellContent(doc, column("day", "date"), { day: "not a date" }),
    "not a date"
  );
  assertEqual(
    renderCellContent(doc, column("day", "date"), { day: "2026-02-30" }),
    "2026-02-30",
    "Expected an impossible calendar date to fall back to text."
  );
  assertEqual(renderCellContent(doc, column("day", "date"), {}), "");
});

// Must run before ui-badge is registered: the registry persists per file.
test("badge cells fall back to text when ui-badge is not registered", () => {
  assertEqual(
    renderCellContent(doc, column("status", "badge"), { status: "Active" }),
    "Active",
    "Expected plain text while <ui-badge> is unknown."
  );
});

test("badge cells render a ui-badge with the value as label", () => {
  customElements.define(
    "ui-badge",
    class {} as unknown as CustomElementConstructor
  );
  const badge = asElement(
    renderCellContent(doc, column("status", "badge"), { status: "Active" })
  );
  assertEqual(badge.nodeName, "ui-badge");
  assertEqual(badge.attributes.get("label"), "Active");
  assertEqual(
    badge.attributes.get("tone"),
    "neutral",
    "Expected the default tone to be neutral."
  );
});

test("badge tones map values to tones, defaulting to neutral", () => {
  const col = column("status", "badge", {
    tones: { Active: "success", Offline: "danger" },
  });
  const active = asElement(renderCellContent(doc, col, { status: "Active" }));
  assertEqual(active.attributes.get("tone"), "success");
  const unknown = asElement(renderCellContent(doc, col, { status: "Other" }));
  assertEqual(unknown.attributes.get("tone"), "neutral");
  // A value colliding with Object.prototype members must not leak a tone.
  const sneaky = asElement(
    renderCellContent(doc, col, { status: "constructor" })
  );
  assertEqual(
    sneaky.attributes.get("tone"),
    "neutral",
    "Expected prototype members not to be used as tones."
  );
});

test("link cells build URLs with encoded placeholders", () => {
  const col = column("url", "link", {
    href: "https://x.test/{slug}/q/{query}",
  });
  const row: TableRowRecord = {
    url: "Profile",
    slug: "a b",
    query: "c&d=1",
  };
  const link = asElement(renderCellContent(doc, col, row));
  assertEqual(link.nodeName, "a");
  assertEqual(
    link.attributes.get("href"),
    "https://x.test/a%20b/q/c%26d%3D1",
    "Expected {field} values to be URL-encoded."
  );
  assertEqual(link.textContent, "Profile");
});

test("missing placeholder fields become the empty string", () => {
  const col = column("url", "link", { href: "https://x.test/{id}" });
  const link = asElement(renderCellContent(doc, col, { url: "x" }));
  assertEqual(link.attributes.get("href"), "https://x.test/");
});

test("target _blank adds rel=noopener noreferrer, _self adds nothing", () => {
  const blank = asElement(
    renderCellContent(
      doc,
      column("url", "link", { href: "https://x.test/{id}", target: "_blank" }),
      { url: "x", id: "1" }
    )
  );
  assertEqual(blank.attributes.get("target"), "_blank");
  assertEqual(blank.attributes.get("rel"), "noopener noreferrer");

  const self = asElement(
    renderCellContent(
      doc,
      column("url", "link", { href: "https://x.test/{id}", target: "_self" }),
      { url: "x", id: "1" }
    )
  );
  // MockElement.attributes is a Map: absent keys read back as undefined.
  assertEqual(self.attributes.get("target"), undefined);
  assertEqual(self.attributes.get("rel"), undefined);
});

test("javascript: and data: links render as text", () => {
  const row: TableRowRecord = { url: "click me" };
  assertEqual(
    renderCellContent(
      doc,
      column("url", "link", { href: "javascript:alert(1)" }),
      row
    ),
    "click me"
  );
  assertEqual(
    renderCellContent(
      doc,
      column("url", "link", { href: "data:text/html,<b>x</b>" }),
      row
    ),
    "click me"
  );
  assertEqual(
    renderCellContent(
      doc,
      column("url", "link", { href: "JaVaScRiPt:alert(1)" }),
      row
    ),
    "click me",
    "Expected scheme matching to be case-insensitive."
  );
  assertEqual(
    renderCellContent(
      doc,
      column("url", "link", { href: "java\nscript:alert(1)" }),
      row
    ),
    "click me",
    "Expected whitespace-obfuscated schemes to be rejected."
  );
  assertEqual(
    renderCellContent(
      doc,
      column("url", "link", { href: "tel:+1234567890" }),
      row
    ),
    "click me",
    "Expected tel: to be outside the allowed schemes."
  );
});

test("relative and mailto links are allowed", () => {
  const relative = asElement(
    renderCellContent(doc, column("url", "link", { href: "/docs/{id}" }), {
      url: "Doc",
      id: 7,
    })
  );
  assertEqual(relative.nodeName, "a");
  assertEqual(relative.attributes.get("href"), "/docs/7");

  const mail = asElement(
    renderCellContent(
      doc,
      column("url", "link", { href: "mailto:team@x.test" }),
      { url: "Email" }
    )
  );
  assertEqual(mail.attributes.get("href"), "mailto:team@x.test");
});

test("link cells without an href template render as text", () => {
  const row: TableRowRecord = { url: "x" };
  assertEqual(renderCellContent(doc, column("url", "link"), row), "x");
  assertEqual(
    renderCellContent(doc, column("url", "link", { href: "" }), row),
    "x"
  );
});

test("button cells render a secondary ui-button", () => {
  const col = column("edit", "button", {
    label: "Edit",
    action: "edit-row",
  });
  const button = asElement(renderCellContent(doc, col, { edit: "x" }));
  assertEqual(button.nodeName, "ui-button");
  assertEqual(button.attributes.get("label"), "Edit");
  assertEqual(button.attributes.get("variant"), "secondary");
});

test("button label falls back to the column label", () => {
  const col: TableColumn = { field: "edit", label: "Open", type: "button" };
  const button = asElement(renderCellContent(doc, col, { edit: "x" }));
  assertEqual(button.attributes.get("label"), "Open");
});

test("button clicks fire cell-action without bubbling the click", () => {
  const col = column("edit", "button", {
    label: "Edit",
    action: "edit-row",
  });
  const row: TableRowRecord = { name: "Alice" };
  const button = asElement(renderCellContent(doc, col, row));

  const parent = new MockElement("td");
  parent.appendChild(button);

  const actions: MockEvent[] = [];
  let clicks = 0;
  parent.addEventListener("cell-action", (e) => actions.push(e));
  parent.addEventListener("click", () => {
    clicks += 1;
  });

  button.dispatchEvent(new MockEvent("click", { bubbles: true }));

  assertEqual(clicks, 0, "Expected the row not to see the button click.");
  assertEqual(actions.length, 1, "Expected one cell-action event.");
  assertTrue(actions[0].bubbles, "Expected cell-action to bubble.");
  assertTrue(actions[0].composed, "Expected cell-action to be composed.");
  assertEqual(actions[0].detail.action, "edit-row");
  assertEqual(actions[0].detail.field, "edit");
  assertEqual(
    (actions[0].detail.row as TableRowRecord).name,
    "Alice",
    "Expected the row record in the event detail."
  );
});

test("button action defaults to the column field", () => {
  const col: TableColumn = { field: "edit", label: "Edit", type: "button" };
  const button = asElement(renderCellContent(doc, col, {}));
  button.dispatchEvent(new MockEvent("click", { bubbles: true }));
  // No parent listener; instead re-render and inspect through a capturing parent.
  const parent = new MockElement("td");
  const fresh = asElement(renderCellContent(doc, col, {}));
  parent.appendChild(fresh);
  const actions: MockEvent[] = [];
  parent.addEventListener("cell-action", (e) => actions.push(e));
  fresh.dispatchEvent(new MockEvent("click", { bubbles: true }));
  assertEqual(actions[0].detail.action, "edit");
});

test("isNumericColumn flags number, currency, and percent only", () => {
  assertTrue(isNumericColumn(column("a", "number")));
  assertTrue(isNumericColumn(column("a", "currency")));
  assertTrue(isNumericColumn(column("a", "percent")));
  assertTrue(!isNumericColumn(column("a", "text")));
  assertTrue(!isNumericColumn(column("a", "date")));
  assertTrue(!isNumericColumn(column("a", "badge")));
  assertTrue(!isNumericColumn(column("a", "link")));
  assertTrue(!isNumericColumn(column("a", "button")));
  assertTrue(!isNumericColumn(column("a")));
});

test("isSafeCellHref allowlists http, https, mailto, and relative URLs", () => {
  assertTrue(isSafeCellHref("https://x.test/a"));
  assertTrue(isSafeCellHref("http://x.test"));
  assertTrue(isSafeCellHref("mailto:team@x.test"));
  assertTrue(isSafeCellHref("/relative/path"));
  assertTrue(isSafeCellHref("page.html"));
  assertTrue(isSafeCellHref(""));
  assertTrue(!isSafeCellHref("javascript:alert(1)"));
  assertTrue(!isSafeCellHref("JaVaScRiPt:alert(1)"));
  assertTrue(!isSafeCellHref("data:text/html,x"));
  assertTrue(!isSafeCellHref(" java\nscript:alert(1)"));
  assertTrue(!isSafeCellHref("tel:+1234567890"));
});

test("buildCellHref encodes placeholder values", () => {
  assertEqual(
    buildCellHref("https://x.test/{name}", { name: "a b&c" }),
    "https://x.test/a%20b%26c"
  );
  assertEqual(buildCellHref("https://x.test/{id}", {}), "https://x.test/");
});

// === REPORT ===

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
