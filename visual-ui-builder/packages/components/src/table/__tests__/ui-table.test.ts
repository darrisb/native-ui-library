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

const { UITable, registerUITable } = await import("../ui-table.js");

function createTableElement(): HTMLElement {
  const element = new UITable();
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

function findTable(element: HTMLElement): MockElement | undefined {
  return findPart(element, "table");
}

function findTableSection(
  element: HTMLElement,
  nodeName: string
): MockElement | undefined {
  const table = findTable(element);
  if (!table) {
    return undefined;
  }
  return table.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === nodeName
  );
}

function findHead(element: HTMLElement): MockElement | undefined {
  return findTableSection(element, "thead");
}

function findBody(element: HTMLElement): MockElement | undefined {
  return findTableSection(element, "tbody");
}

function getTableRows(section: MockElement | undefined): MockElement[] {
  if (!section) {
    return [];
  }
  return section.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "tr"
  );
}

function getHeaderCells(element: HTMLElement): MockElement[] {
  const rows = getTableRows(findHead(element));
  const cells: MockElement[] = [];
  for (const row of rows) {
    for (const cell of row.children) {
      if (cell instanceof MockElement && cell.nodeName === "th") {
        cells.push(cell);
      }
    }
  }
  return cells;
}

function getHeaderButton(th: MockElement): MockElement | undefined {
  return th.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.attributes.get("part") === "header-button"
  );
}

function getBodyRows(element: HTMLElement): MockElement[] {
  return getTableRows(findBody(element));
}

function getRowCells(row: MockElement): MockElement[] {
  return row.children.filter(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "td"
  );
}

function getBodyMessage(element: HTMLElement): string | null {
  for (const row of getBodyRows(element)) {
    for (const cell of getRowCells(row)) {
      if (cell.attributes.get("part") === "message") {
        return cell.textContent;
      }
    }
  }
  return null;
}

function findPagination(element: HTMLElement): MockElement | undefined {
  return findPart(element, "pagination");
}

function findPrevious(element: HTMLElement): MockElement | undefined {
  const pagination = findPagination(element);
  if (!pagination) {
    return undefined;
  }
  return pagination.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.attributes.get("part") === "previous"
  );
}

function findNext(element: HTMLElement): MockElement | undefined {
  const pagination = findPagination(element);
  if (!pagination) {
    return undefined;
  }
  return pagination.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.attributes.get("part") === "next"
  );
}

function findPageInfo(element: HTMLElement): MockElement | undefined {
  const pagination = findPagination(element);
  if (!pagination) {
    return undefined;
  }
  return pagination.children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.attributes.get("part") === "page-info"
  );
}

function findError(element: HTMLElement): MockElement | undefined {
  return findPart(element, "error");
}

/** Clicks the sortable header button at the given column index. */
function clickHeader(element: HTMLElement, index: number): void {
  const th = getHeaderCells(element)[index];
  assertTrue(th !== undefined, `Expected a header cell at index ${index}.`);
  const button = getHeaderButton(th!);
  assertTrue(button !== undefined, "Expected a sortable header button.");
  button!.dispatchEvent(
    new MockEvent("click", { bubbles: true, composed: true })
  );
}

// === TESTS ===

test("Renders rows with labelled headers from the columns attribute", () => {
  const element = createTableElement();
  element.setAttribute(
    "columns",
    JSON.stringify([
      { field: "name", label: "Name" },
      { field: "age", label: "Age" },
    ])
  );
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([
      { name: "Alice", age: 30 },
      { name: "Bob", age: null },
    ])
  );

  const headers = getHeaderCells(element);
  assertEqual(headers.length, 2, "Expected 2 header cells.");
  assertEqual(getHeaderButton(headers[0])!.textContent, "Name");
  assertEqual(getHeaderButton(headers[1])!.textContent, "Age");
  assertEqual(headers[0].getAttribute("aria-sort"), "none");

  const rows = getBodyRows(element);
  assertEqual(rows.length, 2, "Expected 2 body rows.");
  const firstCells = getRowCells(rows[0]);
  assertEqual(firstCells.length, 2, "Expected 2 cells in the first row.");
  assertEqual(firstCells[0].textContent, "Alice");
  assertEqual(firstCells[1].textContent, "30");
  const secondCells = getRowCells(rows[1]);
  assertEqual(secondCells[0].textContent, "Bob");
  assertEqual(
    secondCells[1].textContent,
    "",
    "Expected a null value to render as empty text."
  );
});

test("Derives columns from the first row when no columns attribute is given", () => {
  const element = createTableElement();
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([
      { name: "Alice", active: true },
      { name: "Bob", active: false },
    ])
  );

  const headers = getHeaderCells(element);
  assertEqual(headers.length, 2, "Expected 2 derived header cells.");
  assertEqual(getHeaderButton(headers[0])!.textContent, "name");
  assertEqual(getHeaderButton(headers[1])!.textContent, "active");

  const rows = getBodyRows(element);
  assertEqual(rows.length, 2, "Expected 2 body rows.");
  assertEqual(getRowCells(rows[0])[0].textContent, "Alice");
  assertEqual(getRowCells(rows[1])[1].textContent, "false");
});

test("Cell text containing <script> renders as text, not HTML", () => {
  const element = createTableElement();
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ html: '<script>alert("xss")</script>' }])
  );

  const rows = getBodyRows(element);
  assertEqual(rows.length, 1, "Expected 1 body row.");
  const cell = getRowCells(rows[0])[0];
  assertEqual(
    cell.textContent,
    '<script>alert("xss")</script>',
    "Expected the script tag to be rendered as text."
  );
  const scriptChild = cell.children.find(
    (child) =>
      child instanceof MockElement && child.nodeName === "script"
  );
  assertEqual(scriptChild, undefined, "Expected no script child element.");
});

test("Clicking a header fires a bubbling composed sort-change event", () => {
  const element = createTableElement();
  element.setAttribute(
    "columns",
    JSON.stringify([{ field: "name", label: "Name" }])
  );
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "Alice" }]));

  const events: MockEvent[] = [];
  (element as unknown as MockElement).addEventListener(
    "sort-change",
    (e: MockEvent) => events.push(e)
  );

  clickHeader(element, 0);

  assertEqual(events.length, 1, "Expected one sort-change event.");
  assertTrue(events[0].bubbles, "Expected sort-change to bubble.");
  assertTrue(events[0].composed, "Expected sort-change to be composed.");
  assertEqual(events[0].detail.sort, "name", "Expected first click to sort by field.");
});

test("Second click on the same header sorts by -field and toggles aria-sort", () => {
  const element = createTableElement();
  element.setAttribute(
    "columns",
    JSON.stringify([
      { field: "name", label: "Name" },
      { field: "age", label: "Age" },
    ])
  );
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "Alice", age: 30 }])
  );

  const events: MockEvent[] = [];
  (element as unknown as MockElement).addEventListener(
    "sort-change",
    (e: MockEvent) => events.push(e)
  );

  clickHeader(element, 0);
  assertEqual(events[0].detail.sort, "name");
  let headers = getHeaderCells(element);
  assertEqual(headers[0].getAttribute("aria-sort"), "ascending");
  assertEqual(headers[1].getAttribute("aria-sort"), "none");
  assertEqual(element.getAttribute("sort"), "name");

  clickHeader(element, 0);
  assertEqual(events[1].detail.sort, "-name");
  headers = getHeaderCells(element);
  assertEqual(headers[0].getAttribute("aria-sort"), "descending");
  assertEqual(element.getAttribute("sort"), "-name");

  // Clicking a different column sorts ascending by that field.
  clickHeader(element, 1);
  assertEqual(events[2].detail.sort, "age");
  headers = getHeaderCells(element);
  assertEqual(headers[0].getAttribute("aria-sort"), "none");
  assertEqual(headers[1].getAttribute("aria-sort"), "ascending");
});

test("sort-change bubbles to a parent container", () => {
  const element = createTableElement();
  element.setAttribute(
    "columns",
    JSON.stringify([{ field: "name", label: "Name" }])
  );

  const parent = new MockElement("div");
  parent.appendChild(element as unknown as MockElement);

  let parentCount = 0;
  parent.addEventListener("sort-change", () => {
    parentCount += 1;
  });

  clickHeader(element, 0);
  assertEqual(parentCount, 1, "Expected parent to receive sort-change.");
});

test("Clicking Next/Previous fires page-change with detail {offset, limit}", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([
      { name: "a" },
      { name: "b" },
      { name: "c" },
      { name: "d" },
    ])
  );

  const events: MockEvent[] = [];
  (element as unknown as MockElement).addEventListener(
    "page-change",
    (e: MockEvent) => events.push(e)
  );

  const next = findNext(element);
  assertTrue(next !== undefined, "Expected a Next button.");
  assertTrue(!next!.disabled, "Expected Next to be enabled with a full page.");
  const previous = findPrevious(element);
  assertTrue(previous!.disabled, "Expected Previous to be disabled at offset 0.");

  next!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertEqual(events.length, 1, "Expected one page-change event.");
  assertTrue(events[0].bubbles, "Expected page-change to bubble.");
  assertTrue(events[0].composed, "Expected page-change to be composed.");
  assertEqual(events[0].detail.offset, 2, "Expected offset to advance by the page size.");
  assertEqual(events[0].detail.limit, 2, "Expected limit to equal the page size.");

  // After requesting page 1, Previous becomes enabled and goes back to 0.
  assertTrue(!findPrevious(element)!.disabled, "Expected Previous to be enabled.");
  findPrevious(element)!.dispatchEvent(
    new MockEvent("click", { bubbles: true, composed: true })
  );
  assertEqual(events.length, 2, "Expected a second page-change event.");
  assertEqual(events[1].detail.offset, 0);
  assertEqual(events[1].detail.limit, 2);
});

test("Next is disabled when fewer rows than page-size arrived", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "10");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([
      { name: "a" },
      { name: "b" },
      { name: "c" },
    ])
  );

  assertTrue(findNext(element)!.disabled, "Expected Next to be disabled on a short page.");
  assertTrue(findPrevious(element)!.disabled, "Expected Previous to be disabled at offset 0.");
});

test("Page info shows the range and total with thousands separators", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-total", "8860");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  const info = findPageInfo(element);
  assertTrue(info !== undefined, "Expected a page-info element.");
  assertEqual(info!.getAttribute("aria-live"), "polite", "Expected aria-live=polite.");
  assertEqual(
    info!.textContent,
    "Showing 1\u20132 of 8,860",
    "Expected the range and total with separators."
  );

  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 3\u20134 of 8,860",
    "Expected the info line to follow the page change."
  );
});

test("Page info shows the range only when no total is known", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20132",
    "Expected the range without a total."
  );
});

test("Page info is blank while loading and in the empty state", () => {
  const element = createTableElement();
  element.setAttribute("data-ds-status", "loading");
  element.setAttribute("data-bound-total", "8860");
  assertEqual(findPageInfo(element)!.textContent, "", "Expected a blank line while loading.");

  element.setAttribute("data-ds-status", "empty");
  assertEqual(findPageInfo(element)!.textContent, "", "Expected a blank line when empty.");
});

test("data-bound-total wins over a plain total attribute", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("total", "5");
  element.setAttribute("data-bound-total", "8860");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20132 of 8,860",
    "Expected data-bound-total to win over total."
  );
});

test("Next is disabled on the last page when the total is known", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-total", "4");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  assertTrue(!findNext(element)!.disabled, "Expected Next enabled before the last page.");
  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 3\u20134 of 4",
    "Expected the last page's range and total."
  );
  assertTrue(
    findNext(element)!.disabled,
    "Expected Next disabled when offset + rows reaches the total."
  );
});

test("A sort change resets the page info to the first page", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-total", "4");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertEqual(findPageInfo(element)!.textContent, "Showing 3\u20134 of 4");

  clickHeader(element, 0);
  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20132 of 4",
    "Expected the info line back to the first page after a sort change."
  );
  assertTrue(findPrevious(element)!.disabled, "Expected Previous disabled back at offset 0.");
});

test("A plain total attribute is used when data-bound-total is absent", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("total", "8860");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20132 of 8,860",
    "Expected the plain total attribute to feed the info line."
  );
  assertTrue(
    !findNext(element)!.disabled,
    "Expected Next enabled while the plain total is far ahead."
  );

  const lastPage = createTableElement();
  lastPage.setAttribute("page-size", "2");
  lastPage.setAttribute("total", "2");
  lastPage.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );
  assertTrue(
    findNext(lastPage)!.disabled,
    "Expected Next disabled on the last page of the plain total."
  );
});

test("A malformed total attribute counts as unknown, not as a wrong total", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-total", "1,000");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20132",
    "Expected a pre-formatted total to be treated as unknown."
  );
  assertTrue(
    !findNext(element)!.disabled,
    "Expected Next not disabled by a malformed total."
  );
});

test("A malformed data-bound-total suppresses a valid plain total attribute", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("total", "5");
  element.setAttribute("data-bound-total", "1,000");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20132",
    "Expected a broken data-bound-total to count as unknown, not to fall back to total."
  );
});

test("A host-driven rows reload resets the tracked offset to the first page", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-total", "8860");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertEqual(findPageInfo(element)!.textContent, "Showing 3\u20134 of 8,860");

  // The host answers the page request with page-2 rows: the tracked
  // offset is kept and the pending request is settled.
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "c" }, { name: "d" }])
  );
  assertEqual(findPageInfo(element)!.textContent, "Showing 3\u20134 of 8,860");

  // A filter re-fetch replaces the rows without a page request from the
  // component: the host restarted from offset 0, so the pager follows.
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "a" }]));
  element.setAttribute("data-bound-total", "12");

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20131 of 12",
    "Expected the range to restart from the first page after a host-driven reload."
  );
  assertTrue(
    findPrevious(element)!.disabled,
    "Expected Previous disabled back at offset 0."
  );
});

test("Rows replaced while the offset exceeds the total show a sane range", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-total", "4");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "a" }, { name: "b" }])
  );

  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertEqual(findPageInfo(element)!.textContent, "Showing 3\u20134 of 4");

  // The page response shrinks the dataset below the tracked offset; the
  // line must never print a range beyond the total.
  element.setAttribute("data-bound-total", "1");
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "a" }]));

  assertEqual(
    findPageInfo(element)!.textContent,
    "Showing 1\u20131 of 1",
    "Expected the range clamped to the total."
  );
  assertTrue(
    findNext(element)!.disabled,
    "Expected Next disabled once the offset passes the total."
  );
});

test("Loading state sets aria-busy and renders a loading row", () => {
  const element = createTableElement();
  element.setAttribute("data-ds-status", "loading");

  assertEqual(findTable(element)!.getAttribute("aria-busy"), "true");
  assertEqual(getBodyMessage(element), "Loading\u2026");
  assertTrue(findNext(element)!.disabled, "Expected Next to be disabled while loading.");
  assertTrue(findPrevious(element)!.disabled, "Expected Previous to be disabled while loading.");
});

test("Empty state renders a 'No rows' message", () => {
  const element = createTableElement();
  element.setAttribute("data-ds-status", "empty");
  assertEqual(getBodyMessage(element), "No rows");
});

test("Error state shows the data-ds-error message in part=error", () => {
  const element = createTableElement();
  element.setAttribute("data-ds-status", "error");
  element.setAttribute("data-ds-error", "Failed to load rows");

  const errorEl = findError(element);
  assertTrue(errorEl !== undefined, "Expected an error element.");
  assertEqual(errorEl!.textContent, "Failed to load rows");
  assertEqual(
    findTable(element)!.getAttribute("aria-busy"),
    null,
    "Expected no aria-busy in the error state."
  );
});

test("part=error is hidden when there is no error and cleared after recovery", () => {
  const element = createTableElement();
  const errorEl = findError(element)!;
  assertEqual(errorEl.getAttribute("hidden"), "", "Expected part=error hidden initially.");

  element.setAttribute("data-ds-error", "Failed to load rows");
  element.setAttribute("data-ds-status", "error");
  assertEqual(errorEl.getAttribute("hidden"), null, "Expected part=error visible on error.");

  element.removeAttribute("data-ds-status");
  assertEqual(errorEl.textContent, "", "Expected the error text to clear.");
  assertEqual(errorEl.getAttribute("hidden"), "", "Expected part=error hidden again.");
});

test("Sort clicks keep the same header buttons so focus is not lost", () => {
  const element = createTableElement();
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "a", age: 1 }]));

  const before = getHeaderButton(getHeaderCells(element)[0]);
  clickHeader(element, 0);
  const after = getHeaderButton(getHeaderCells(element)[0]);
  assertTrue(before === after, "Expected the header button to be reused after sorting.");
  assertEqual(getHeaderCells(element)[0].getAttribute("aria-sort"), "ascending");

  element.setAttribute("columns", JSON.stringify([{ field: "age", label: "Age" }]));
  assertEqual(getHeaderCells(element).length, 1, "Expected header rebuilt for new columns.");
  assertEqual(getHeaderButton(getHeaderCells(element)[0])!.textContent, "Age");
});

test("Header row uses part=header-row, not the body row part", () => {
  const element = createTableElement();
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "a" }]));
  const headRow = getTableRows(findHead(element))[0];
  assertEqual(headRow.getAttribute("part"), "header-row");
});

test("Changing the sort resets the tracked offset to the first page", () => {
  const element = createTableElement();
  element.setAttribute("page-size", "2");
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "a" }, { name: "b" }]));

  const events: MockEvent[] = [];
  (element as unknown as MockElement).addEventListener(
    "page-change",
    (e: MockEvent) => events.push(e)
  );

  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertTrue(!findPrevious(element)!.disabled, "Expected Previous enabled at offset 2.");

  clickHeader(element, 0);
  assertTrue(findPrevious(element)!.disabled, "Expected Previous disabled after a sort change.");

  findNext(element)!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));
  assertEqual(events[events.length - 1].detail.offset, 2, "Expected paging to restart from 0.");
});

test("Invalid data-bound-rows JSON renders no rows without throwing", () => {
  const element = createTableElement();
  element.setAttribute("data-bound-rows", "not valid json {{{");
  assertEqual(getBodyRows(element).length, 0, "Expected no rows for invalid JSON.");
});

test("Invalid columns JSON falls back to derived columns without throwing", () => {
  const element = createTableElement();
  element.setAttribute("columns", "{oops");
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([{ name: "Alice" }])
  );

  const headers = getHeaderCells(element);
  assertEqual(headers.length, 1, "Expected a derived header cell.");
  assertEqual(getHeaderButton(headers[0])!.textContent, "name");
  assertEqual(getBodyRows(element).length, 1, "Expected 1 body row.");
});

test("Typed columns render rich cells in the body", () => {
  // The badge stub must exist before the table renders, so the badge cell
  // renders an element instead of falling back to text.
  customElements.define("ui-badge", class {} as unknown as CustomElementConstructor);

  const element = createTableElement();
  element.setAttribute(
    "columns",
    JSON.stringify([
      { field: "name", label: "Name" },
      {
        field: "status",
        label: "Status",
        type: "badge",
        options: { tones: { Active: "success" } },
      },
      { field: "amount", label: "Amount", type: "currency" },
      {
        field: "url",
        label: "Url",
        type: "link",
        options: { href: "https://x.test/{url}", target: "_blank" },
      },
      {
        field: "edit",
        label: "Edit",
        type: "button",
        options: { label: "Edit", action: "edit-row" },
      },
    ])
  );
  element.setAttribute(
    "data-bound-rows",
    JSON.stringify([
      { name: "Alice", status: "Active", amount: 1234.5, url: "profile", edit: "x" },
    ])
  );

  const cells = getRowCells(getBodyRows(element)[0]);
  assertEqual(cells.length, 5, "Expected one cell per column.");

  assertEqual(cells[0].textContent, "Alice", "Expected plain text in the first cell.");
  assertEqual(
    cells[0].getAttribute("data-align"),
    null,
    "Expected no alignment on a text cell."
  );

  const badge = cells[1].children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "ui-badge"
  );
  assertTrue(badge !== undefined, "Expected a ui-badge element in the status cell.");
  assertEqual(badge!.getAttribute("label"), "Active");
  assertEqual(badge!.getAttribute("tone"), "success");

  assertEqual(cells[2].textContent, "$1,234.50", "Expected the formatted currency value.");
  assertEqual(
    cells[2].getAttribute("data-align"),
    "right",
    "Expected right alignment on a currency cell."
  );

  const link = cells[3].children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "a"
  );
  assertTrue(link !== undefined, "Expected an anchor element in the url cell.");
  assertEqual(link!.getAttribute("href"), "https://x.test/profile");
  assertEqual(link!.getAttribute("target"), "_blank");
  assertEqual(link!.getAttribute("rel"), "noopener noreferrer");
  assertEqual(link!.textContent, "profile");

  const button = cells[4].children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "ui-button"
  );
  assertTrue(button !== undefined, "Expected a ui-button element in the edit cell.");
  assertEqual(button!.getAttribute("label"), "Edit");
  assertEqual(button!.getAttribute("variant"), "secondary");
});

test("Button cell click dispatches cell-action to the host without bubbling the click", () => {
  const element = createTableElement();
  element.setAttribute(
    "columns",
    JSON.stringify([
      { field: "name", label: "Name" },
      { field: "edit", label: "Edit", type: "button", options: { action: "edit-row" } },
    ])
  );
  element.setAttribute("data-bound-rows", JSON.stringify([{ name: "Alice", edit: "x" }]));

  const cellActions: MockEvent[] = [];
  const clicks: MockEvent[] = [];
  const host = element as unknown as MockElement;
  host.addEventListener("cell-action", (event: MockEvent) => cellActions.push(event));
  host.addEventListener("click", (event: MockEvent) => clicks.push(event));

  const cells = getRowCells(getBodyRows(element)[0]);
  const button = cells[1].children.find(
    (child): child is MockElement =>
      child instanceof MockElement && child.nodeName === "ui-button"
  );
  assertTrue(button !== undefined, "Expected a ui-button element in the edit cell.");

  button!.dispatchEvent(new MockEvent("click", { bubbles: true, composed: true }));

  assertEqual(cellActions.length, 1, "Expected cell-action to bubble up to the host.");
  assertEqual(clicks.length, 0, "Expected the click to stop at the cell.");

  const actionEvent = cellActions[0];
  assertEqual(actionEvent.type, "cell-action");
  assertEqual(actionEvent.bubbles, true);
  assertEqual(actionEvent.composed, true);
  assertEqual(actionEvent.detail.action, "edit-row");
  assertEqual(actionEvent.detail.field, "edit");
  const row = actionEvent.detail.row as Record<string, unknown>;
  assertEqual(row.name, "Alice", "Expected the event detail to carry the row record.");
});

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

test("Table host scrolls horizontally for wide tables", () => {
  const element = createTableElement();
  const styles = getShadowStyles(element);
  const hostBlock = styles.match(/:host\s*\{([^}]*)\}/);
  assertTrue(hostBlock !== null, "Expected a :host rule in the shadow styles.");
  assertTrue(
    hostBlock![1].includes("overflow-x: auto"),
    "Expected the :host rule to set overflow-x: auto so wide tables scroll."
  );
  assertTrue(
    hostBlock![1].includes("display: block"),
    "Expected the :host rule to keep display: block."
  );
});

test("Button cells render as small ui-buttons via cell-button tokens", () => {
  const element = createTableElement();
  const styles = getShadowStyles(element);
  const block = styles.match(/\[part="cell"\] ui-button\s*\{([^}]*)\}/);
  assertTrue(
    block !== null,
    'Expected a [part="cell"] ui-button rule so button cells render small.'
  );
  assertTrue(
    block![1].includes("--ui-button-padding") &&
      block![1].includes("var(--ui-table-cell-button-padding"),
    "Expected the cell button to override --ui-button-padding via a token."
  );
  assertTrue(
    block![1].includes("--ui-button-font-size") &&
      block![1].includes("var(--ui-table-cell-button-font-size"),
    "Expected the cell button to override --ui-button-font-size via a token."
  );
});

test("Table shadow styles fall back to theme tokens", () => {
  const element = createTableElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "var(--ui-table-border-color, var(--ui-color-border, #e4e4e7))"
    ),
    "Expected borders to fall back to --ui-color-border."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-background, var(--ui-color-background, #ffffff))"
    ),
    "Expected the background to fall back to --ui-color-background."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-color, var(--ui-color-foreground, #09090b))"
    ),
    "Expected the cell text to fall back to --ui-color-foreground."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-header-background, transparent)"
    ),
    "Expected the header background to default to transparent."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-header-color, var(--ui-color-muted-foreground, #71717a))"
    ),
    "Expected the header text to fall back to --ui-color-muted-foreground."
  );
  assertTrue(
    styles.includes("var(--ui-table-header-font-weight, 500)"),
    "Expected the header weight to default to 500."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-row-hover-background, var(--ui-color-muted, #f4f4f5))"
    ),
    "Expected the row hover to fall back to --ui-color-muted."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-focus-color, var(--ui-color-ring, #a1a1aa))"
    ),
    "Expected the focus ring to fall back to --ui-color-ring."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-message-color, var(--ui-color-muted-foreground, #71717a))"
    ),
    "Expected the message text to fall back to --ui-color-muted-foreground."
  );
});

test("Table pager and error styles use theme tokens", () => {
  const element = createTableElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes(
      "var(--ui-table-border-radius, var(--ui-radius, 0.375rem))"
    ),
    "Expected the pager radius to fall back to --ui-radius."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-error-background, var(--ui-color-danger-muted, #fef2f2))"
    ),
    "Expected the error background to fall back to --ui-color-danger-muted."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-error-color, var(--ui-color-danger, #dc2626))"
    ),
    "Expected the error text to fall back to --ui-color-danger."
  );
  assertTrue(
    styles.includes(
      "var(--ui-table-page-info-color, var(--ui-color-muted-foreground, #71717a))"
    ),
    "Expected the page info text to fall back to --ui-color-muted-foreground."
  );
});

test("Table shadow styles no longer reference the old blue palette", () => {
  const element = createTableElement();
  const styles = getShadowStyles(element);
  assertTrue(
    !styles.includes("#2563eb"),
    "Expected the old blue #2563eb to be gone from table styles."
  );
  assertTrue(
    !styles.includes("#d1d5db") && !styles.includes("#f9fafb"),
    "Expected the old gray palette to be gone from table styles."
  );
});

test("registerUITable defines the ui-table custom element", () => {
  registerUITable();
  assertTrue(
    typeof customElements.get("ui-table") === "function",
    "Expected ui-table to be defined."
  );
});

test("registerUITable is idempotent", () => {
  registerUITable();
  registerUITable();
  assertTrue(
    typeof customElements.get("ui-table") === "function",
    "Expected ui-table to remain defined."
  );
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
