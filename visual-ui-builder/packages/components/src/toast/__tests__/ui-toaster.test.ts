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
  key = "";
  shiftKey = false;
  target: MockNode | null = null;
  defaultPrevented = false;
  propagationStopped = false;

  constructor(
    type: string,
    options: {
      bubbles?: boolean;
      composed?: boolean;
      detail?: Record<string, unknown>;
      key?: string;
      shiftKey?: boolean;
    } = {}
  ) {
    this.type = type;
    this.bubbles = options.bubbles ?? false;
    this.composed = options.composed ?? false;
    this.detail = options.detail ?? {};
    this.key = options.key ?? "";
    this.shiftKey = options.shiftKey ?? false;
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
  parentNode: MockNode | null = null;
  private listeners = new Map<string, Array<(event: MockEvent) => void>>();

  appendChild(child: MockNode): MockNode {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  remove(): void {
    const parent = this.parentNode;
    if (parent) {
      const index = parent.children.indexOf(this);
      if (index !== -1) {
        parent.children.splice(index, 1);
      }
      this.parentNode = null;
    }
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

  removeEventListener(
    type: string,
    listener: (event: MockEvent) => void
  ): void {
    const list = this.listeners.get(type);
    if (!list) {
      return;
    }
    const index = list.indexOf(listener);
    if (index !== -1) {
      list.splice(index, 1);
    }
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

class MockShadowRoot extends MockNode {
  activeElement: MockElement | null = null;
}

class MockElement extends MockNode {
  // Writable (unlike the dialog harness): the fake createElement below
  // upgrades defined custom tags and must stamp the resolved nodeName.
  nodeName: string;
  readonly attributes = new Map<string, string>();
  shadowRoot: MockShadowRoot | null = null;
  disabled = false;
  required = false;
  private _value: string = "";
  id: string = "";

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

  focus(): void {
    const documentMock = getDocument();
    const active = documentMock.activeElement;
    if (active && active.shadowRoot) {
      active.shadowRoot.activeElement = null;
    }
    const host = findShadowHost(this);
    if (host && host.shadowRoot) {
      documentMock.activeElement = host;
      host.shadowRoot.activeElement = this;
    } else {
      documentMock.activeElement = this;
    }
  }

  attachShadow(_init: { mode: string }): MockShadowRoot {
    const root = new MockShadowRoot();
    root.parentNode = this;
    this.shadowRoot = root;
    return root;
  }

  get value(): string {
    return this._value;
  }

  set value(val: string) {
    this._value = val;
  }
}

class MockHTMLElement extends MockElement {}

function findShadowHost(node: MockNode): MockElement | null {
  let current: MockNode | null = node.parentNode;
  while (current) {
    if (current instanceof MockShadowRoot) {
      return current.parentNode as MockElement | null;
    }
    current = current.parentNode;
  }
  return null;
}

interface MockDocument {
  createElement: (tagName: string) => MockElement;
  body: MockElement;
  activeElement: MockElement | null | undefined;
}

function getDocument(): MockDocument {
  return (globalThis as Record<string, unknown>)
    .document as unknown as MockDocument;
}

const definedElements = new Map<string, unknown>();

function installMockDom(): void {
  const globals = globalThis as Record<string, unknown>;
  globals.HTMLElement = MockHTMLElement;

  const documentMock: MockDocument = {
    // Unlike plain element mocks, createElement upgrades registered custom
    // tags so showToast() gets a real UIToaster from the registry.
    createElement: (tagName: string): MockElement => {
      const lower = tagName.toLowerCase();
      const constructor = definedElements.get(lower);
      if (typeof constructor === "function") {
        const instance = new (constructor as new () => MockElement)();
        instance.nodeName = lower;
        return instance;
      }
      return new MockElement(lower);
    },
    body: new MockElement("body"),
    activeElement: null,
  };
  globals.document = documentMock;

  globals.CustomEvent = MockEvent;

  globals.customElements = {
    get: (name: string): unknown => definedElements.get(name),
    define: (name: string, constructor: unknown): void => {
      definedElements.set(name, constructor);
    },
  };
}

installMockDom();

const { UIToaster, registerUIToaster, showToast } = await import(
  "../ui-toaster.js"
);

// Dynamic-import destructuring binds values only; re-declare the instance type.
type UIToaster = InstanceType<typeof UIToaster>;

type TestToastTone = "neutral" | "success" | "warning" | "danger" | "info";

function createToaster(): UIToaster {
  const element = new UIToaster();
  (element as unknown as CustomElementLike).connectedCallback?.();
  return element;
}

function findByPart(root: MockNode, part: string): MockElement | undefined {
  for (const child of root.children) {
    if (child instanceof MockElement) {
      if (child.attributes.get("part") === part) {
        return child;
      }
      const nested = findByPart(child, part);
      if (nested) {
        return nested;
      }
    }
  }
  return undefined;
}

function findPart(
  element: HTMLElement,
  part: string
): MockElement | undefined {
  const shadow = (element as unknown as MockElement).shadowRoot;
  return shadow ? findByPart(shadow, part) : undefined;
}

function listToasts(element: HTMLElement): MockElement[] {
  const list = findPart(element, "list");
  if (!list) {
    return [];
  }
  return list.children.filter(
    (child): child is MockElement => child instanceof MockElement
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

interface FakeTimerRecord {
  callback: () => void;
  due: number;
  cancelled: boolean;
}

/**
 * Clock-free timers matching the toaster's injectable timers contract.
 * setTimeout/clearTimeout/now are arrow fields so the component may detach
 * them from this instance when it merges timer overrides.
 */
class FakeTimers {
  private queue: FakeTimerRecord[] = [];
  private current = 0;

  readonly setTimeout = (callback: () => void, delay: number): unknown => {
    const record: FakeTimerRecord = {
      callback,
      due: this.current + delay,
      cancelled: false,
    };
    this.queue.push(record);
    return record;
  };

  readonly clearTimeout = (handle: unknown): void => {
    const record = handle as FakeTimerRecord | null;
    if (record) {
      record.cancelled = true;
    }
  };

  readonly now = (): number => this.current;

  advance(ms: number): void {
    const target = this.current + ms;
    for (;;) {
      let earliest: FakeTimerRecord | null = null;
      for (const record of this.queue) {
        if (
          !record.cancelled &&
          record.due <= target &&
          (earliest === null || record.due < earliest.due)
        ) {
          earliest = record;
        }
      }
      if (earliest === null) {
        break;
      }
      this.current = earliest.due;
      this.queue.splice(this.queue.indexOf(earliest), 1);
      earliest.callback();
    }
    this.current = target;
  }

  get pendingCount(): number {
    return this.queue.filter((record) => !record.cancelled).length;
  }
}

// === TESTS ===

test("show adds a toast with the message as text", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const id = toaster.show({ message: "Link saved", duration: 0, timers: fake });
  assertEqual(id, "ui-toast-1", "Expected a sequential toast id.");

  const toasts = listToasts(toaster);
  assertEqual(toasts.length, 1, "Expected one toast in the list.");
  assertEqual(toasts[0].getAttribute("data-toast-id"), id);
  assertEqual(toasts[0].getAttribute("part"), "toast");

  const message = findByPart(toasts[0], "message");
  assertTrue(message !== undefined, "Expected a message part.");
  assertEqual(message!.textContent, "Link saved");
  assertEqual(message!.children.length, 0, "Message must hold text only.");
});

test("Message with markup renders as text, not HTML", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const payload = '<script>alert("xss")</script>';
  toaster.show({ message: payload, duration: 0, timers: fake });
  const message = findPart(toaster, "message");
  assertEqual(message!.textContent, payload);
  assertEqual(message!.children.length, 0);
});

test("Each toast gets a unique id", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const first = toaster.show({ message: "a", duration: 0, timers: fake });
  const second = toaster.show({ message: "b", duration: 0, timers: fake });
  assertTrue(first !== second, "Expected distinct toast ids.");
  const toasts = listToasts(toaster);
  assertEqual(toasts[0].getAttribute("data-toast-id"), first);
  assertEqual(toasts[1].getAttribute("data-toast-id"), second);
});

test("Toast is removed after the injected duration, not before", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  toaster.show({ message: "Saved", duration: 1000, timers: fake });

  fake.advance(999);
  assertEqual(toaster.getVisibleIds().length, 1, "Toast must survive 999ms.");

  fake.advance(1);
  assertEqual(toaster.getVisibleIds().length, 0, "Toast must expire at 1000ms.");
  assertEqual(listToasts(toaster).length, 0, "Toast must leave the list.");
});

test("Default duration is 4000ms", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  toaster.show({ message: "Defaults", timers: fake });

  fake.advance(3999);
  assertEqual(toaster.getVisibleIds().length, 1);
  fake.advance(1);
  assertEqual(toaster.getVisibleIds().length, 0);
});

test("Duration 0 keeps the toast until dismissed", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const id = toaster.show({ message: "Sticky", duration: 0, timers: fake });
  assertEqual(fake.pendingCount, 0, "Sticky toasts must not arm a timer.");

  fake.advance(1_000_000);
  assertEqual(toaster.getVisibleIds().length, 1, "Expected the toast to persist.");
  assertEqual(toaster.getVisibleIds()[0], id);
});

test("At most three toasts are visible, oldest removed first", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const first = toaster.show({ message: "1", duration: 1000, timers: fake });
  const second = toaster.show({ message: "2", duration: 1000, timers: fake });
  const third = toaster.show({ message: "3", duration: 1000, timers: fake });
  const fourth = toaster.show({ message: "4", duration: 1000, timers: fake });

  assertEqual(toaster.getVisibleIds().length, 3);
  assertEqual(toaster.getVisibleIds()[0], second, "Oldest must be evicted.");
  assertEqual(toaster.getVisibleIds()[1], third);
  assertEqual(toaster.getVisibleIds()[2], fourth);
  assertTrue(
    !toaster.getVisibleIds().includes(first),
    "Expected the first toast to be removed."
  );
  assertEqual(listToasts(toaster).length, 3, "Expected three toasts in the list.");
  assertEqual(fake.pendingCount, 3, "Evicted toasts must clear their timers.");
});

test("Close button dismisses the toast and clears its timer", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const id = toaster.show({ message: "Dismiss me", duration: 5000, timers: fake });

  const close = findPart(toaster, "close-button");
  assertTrue(close !== undefined, "Expected a close-button part.");
  assertEqual(close!.nodeName, "button");
  assertEqual(close!.getAttribute("aria-label"), "Close");
  assertEqual(close!.getAttribute("type"), "button");
  assertEqual(close!.textContent, "×");

  close!.dispatchEvent(new MockEvent("click"));
  assertTrue(
    !toaster.getVisibleIds().includes(id),
    "Expected the toast to be gone."
  );
  assertEqual(fake.pendingCount, 0, "Expected the timer to be cleared.");
});

test("dismiss(id) removes the toast and reports success", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  const id = toaster.show({ message: "Peek", duration: 0, timers: fake });

  assertTrue(toaster.dismiss(id), "Expected dismiss to report true.");
  assertEqual(toaster.getVisibleIds().length, 0);
  assertEqual(listToasts(toaster).length, 0);
  assertEqual(
    toaster.dismiss(id),
    false,
    "Expected dismissing a gone toast to report false."
  );
  assertEqual(toaster.dismiss("ui-toast-unknown"), false);
});

test("Tones map to data-tone, unknown tones fall back to neutral", () => {
  const success = createToaster();
  const danger = createToaster();
  const bogus = createToaster();
  const fake = new FakeTimers();

  success.show({ message: "ok", tone: "success", duration: 0, timers: fake });
  danger.show({ message: "bad", tone: "danger", duration: 0, timers: fake });
  bogus.show({
    message: "?",
    tone: "bogus" as TestToastTone,
    duration: 0,
    timers: fake,
  });

  assertEqual(findPart(success, "toast")!.getAttribute("data-tone"), "success");
  assertEqual(findPart(danger, "toast")!.getAttribute("data-tone"), "danger");
  assertEqual(findPart(bogus, "toast")!.getAttribute("data-tone"), "neutral");

  const marker = findPart(success, "marker");
  assertTrue(marker !== undefined, "Expected a marker part.");
  assertEqual(marker!.getAttribute("aria-hidden"), "true");
});

test("Host is a labelled region with a polite live list", () => {
  const toaster = createToaster();
  const host = toaster as unknown as MockElement;
  assertEqual(host.getAttribute("role"), "region");
  assertEqual(host.getAttribute("aria-label"), "Notifications");

  const list = findPart(toaster, "list");
  assertTrue(list !== undefined, "Expected a list part.");
  assertEqual(list!.getAttribute("aria-live"), "polite");

  const fake = new FakeTimers();
  const fresh = new UIToaster();
  fresh.show({ message: "Also labelled", duration: 0, timers: fake });
  const freshHost = fresh as unknown as MockElement;
  assertEqual(
    freshHost.getAttribute("role"),
    "region",
    "show() must set the region role even before connected."
  );
  assertEqual(freshHost.getAttribute("aria-label"), "Notifications");
});

test("Hover pauses the countdown and leaving resumes it", () => {
  const toaster = createToaster();
  const fake = new FakeTimers();
  toaster.timers = fake;
  toaster.show({ message: "Hover me", duration: 1000 });

  fake.advance(400);
  const toast = listToasts(toaster)[0];
  toast.dispatchEvent(new MockEvent("mouseenter"));
  assertEqual(fake.pendingCount, 0, "Hover must clear the pending timer.");

  fake.advance(1000);
  assertEqual(
    toaster.getVisibleIds().length,
    1,
    "A paused toast must outlive its original deadline."
  );

  toast.dispatchEvent(new MockEvent("mouseleave"));
  assertEqual(fake.pendingCount, 1, "Leaving must re-arm the timer.");
  fake.advance(599);
  assertEqual(toaster.getVisibleIds().length, 1, "Only 600ms remained.");
  fake.advance(1);
  assertEqual(toaster.getVisibleIds().length, 0);
});

test("Shadow styles fall back to theme tokens", () => {
  const toaster = createToaster();
  const styles = getShadowStyles(toaster);
  assertTrue(
    styles.includes("position: fixed"),
    "Expected the toaster region to be fixed."
  );
  assertTrue(
    styles.includes("right: var(--ui-toaster-offset, 1rem)"),
    "Expected the bottom-right offset token."
  );
  assertTrue(
    styles.includes("@media (max-width: 640px)"),
    "Expected a narrow-screen bottom-center breakpoint."
  );
  assertTrue(
    styles.includes("var(--ui-toaster-z-index, 60)"),
    "Expected the z-index token."
  );
  assertTrue(
    styles.includes(
      "var(--ui-toaster-toast-background, var(--ui-color-background, #ffffff))"
    ),
    "Expected the toast background to fall back to --ui-color-background."
  );
  assertTrue(
    styles.includes(
      "var(--ui-toaster-toast-border-color, var(--ui-color-border, #e4e4e7))"
    ),
    "Expected the toast border to fall back to --ui-color-border."
  );
  assertTrue(
    styles.includes(
      "var(--ui-toaster-success-marker-background, var(--ui-color-success, #16a34a))"
    ),
    "Expected the success marker to fall back to --ui-color-success."
  );
  assertTrue(
    styles.includes(
      "var(--ui-toaster-warning-marker-background, var(--ui-color-warning, #d97706))"
    ),
    "Expected the warning marker to fall back to --ui-color-warning."
  );
  assertTrue(
    styles.includes(
      "var(--ui-toaster-danger-marker-background, var(--ui-color-danger, #dc2626))"
    ),
    "Expected the danger marker to fall back to --ui-color-danger."
  );
  assertTrue(
    styles.includes(
      "var(--ui-toaster-info-marker-background, var(--ui-color-info, #2563eb))"
    ),
    "Expected the info marker to fall back to --ui-color-info."
  );
});

test("registerUIToaster defines ui-toaster and is idempotent", () => {
  registerUIToaster();
  registerUIToaster();
  assertTrue(
    typeof customElements.get("ui-toaster") === "function",
    "Expected ui-toaster to be defined."
  );
});

test("showToast reuses a single toaster on document.body", () => {
  const body = getDocument().body;
  const fake = new FakeTimers();

  const first = showToast("First", {
    tone: "success",
    duration: 0,
    timers: fake,
  });
  const second = showToast("Second", { duration: 0, timers: fake });

  const toasters = body.children.filter(
    (child) => child instanceof MockElement && child.nodeName === "ui-toaster"
  ) as MockElement[];
  assertEqual(toasters.length, 1, "Expected exactly one toaster on the body.");

  const toaster = toasters[0] as unknown as UIToaster;
  assertTrue(toaster instanceof UIToaster, "Expected a real UIToaster.");
  assertEqual(toaster.getVisibleIds().length, 2, "Expected both toasts visible.");
  assertEqual(toaster.getVisibleIds()[0], first);
  assertEqual(toaster.getVisibleIds()[1], second);
  assertTrue(first !== second, "Expected distinct toast ids.");

  const toasts = listToasts(toaster);
  assertEqual(toasts.length, 2);
  assertEqual(toasts[0].getAttribute("data-tone"), "success");
  const message = findByPart(toasts[0], "message");
  assertEqual(message!.textContent, "First");

  const host = toasters[0];
  assertEqual(host.getAttribute("role"), "region");
  assertEqual(host.getAttribute("aria-label"), "Notifications");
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
