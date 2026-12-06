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

const pending: Promise<void>[] = [];

function testAsync(name: string, fn: () => Promise<void>): void {
  pending.push(
    fn().then(
      () => {
        results.push({ name, passed: true });
      },
      (error: unknown) => {
        results.push({
          name,
          passed: false,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    )
  );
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
  readonly nodeName: string;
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

  // Real browsers report document.activeElement as the shadow host when
  // focus is inside a shadow tree, with the focused node reachable through
  // host.shadowRoot.activeElement. The mock models the same contract.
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

function installMockDom(): void {
  const globals = globalThis as Record<string, unknown>;
  globals.HTMLElement = MockHTMLElement;

  const documentMock: MockDocument = {
    createElement: (tagName: string): MockElement => new MockElement(tagName),
    body: new MockElement("body"),
    activeElement: null,
  };
  globals.document = documentMock;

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

const { UIDialog, registerUIDialog, confirmDialog } = await import(
  "../ui-dialog.js"
);

function createDialogElement(): HTMLElement {
  const element = new UIDialog();
  (element as unknown as CustomElementLike).connectedCallback?.();
  return element;
}

function openDialogElement(): HTMLElement {
  const trigger = new MockElement("button");
  getDocument().activeElement = trigger;
  const element = createDialogElement();
  element.setAttribute("heading", "Delete record");
  element.setAttribute("message", "This cannot be undone.");
  element.setAttribute("open", "");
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

// The element a browser would consider focused: the node inside the host's
// shadow tree, or the document-level active element when focus is outside.
function getFocusedElement(): MockElement | null {
  const active = getDocument().activeElement;
  return active?.shadowRoot?.activeElement ?? active ?? null;
}

// === TESTS ===

test("Open renders heading and message as text", () => {
  const element = createDialogElement();
  element.setAttribute("heading", "Delete record");
  element.setAttribute("message", "This cannot be undone.");
  const heading = findPart(element, "heading");
  const message = findPart(element, "message");
  assertTrue(heading !== undefined, "Expected a heading part.");
  assertTrue(message !== undefined, "Expected a message part.");
  assertEqual(heading!.textContent, "Delete record");
  assertEqual(message!.textContent, "This cannot be undone.");
  assertEqual(heading!.children.length, 0, "Heading must hold text only.");
  assertEqual(message!.children.length, 0, "Message must hold text only.");
});

test("Heading and message with markup render as text, not HTML", () => {
  const element = createDialogElement();
  const payload = '<script>alert("xss")</script>';
  element.setAttribute("heading", payload);
  element.setAttribute("message", payload);
  const heading = findPart(element, "heading");
  const message = findPart(element, "message");
  assertEqual(heading!.textContent, payload);
  assertEqual(message!.textContent, payload);
  assertEqual(heading!.children.length, 0);
  assertEqual(message!.children.length, 0);
});

test("Panel is an accessible modal labelled by the heading", () => {
  const element = openDialogElement();
  const panel = findPart(element, "panel");
  const heading = findPart(element, "heading");
  assertTrue(panel !== undefined, "Expected a panel part.");
  assertEqual(panel!.getAttribute("role"), "dialog");
  assertEqual(panel!.getAttribute("aria-modal"), "true");
  const labelledBy = panel!.getAttribute("aria-labelledby");
  assertTrue(
    labelledBy !== null && labelledBy.length > 0,
    "Expected aria-labelledby on the panel."
  );
  assertEqual(heading!.getAttribute("id"), labelledBy);
});

test("Panel has a default slot below the message", () => {
  const element = createDialogElement();
  const content = findPart(element, "content");
  assertTrue(content !== undefined, "Expected a content part.");
  const slot = content!.children.find(
    (child) =>
      child instanceof MockElement && child.nodeName === "slot"
  );
  assertTrue(slot !== undefined, "Expected a slot in the content part.");
});

test("Confirm and cancel buttons use default labels", () => {
  const element = createDialogElement();
  const confirmBtn = findPart(element, "confirm-button");
  const cancelBtn = findPart(element, "cancel-button");
  assertEqual(confirmBtn!.textContent, "Confirm");
  assertEqual(cancelBtn!.textContent, "Cancel");
  assertEqual(confirmBtn!.getAttribute("type"), "button");
  assertEqual(cancelBtn!.getAttribute("type"), "button");
});

test("confirm-label and cancel-label override the defaults", () => {
  const element = createDialogElement();
  element.setAttribute("confirm-label", "Delete");
  element.setAttribute("cancel-label", "Keep");
  assertEqual(findPart(element, "confirm-button")!.textContent, "Delete");
  assertEqual(findPart(element, "cancel-button")!.textContent, "Keep");
});

test("Escape dispatches dialog-cancel and closes the dialog", () => {
  const element = openDialogElement();
  const host = element as unknown as MockElement;

  let cancelCount = 0;
  let confirmCount = 0;
  host.addEventListener("dialog-cancel", () => {
    cancelCount += 1;
  });
  host.addEventListener("dialog-confirm", () => {
    confirmCount += 1;
  });

  const panel = findPart(element, "panel");
  const escape = new MockEvent("keydown", { key: "Escape" });
  panel!.dispatchEvent(escape);

  assertEqual(cancelCount, 1, "Expected exactly one dialog-cancel event.");
  assertEqual(confirmCount, 0, "Confirm must not fire on Escape.");
  assertEqual(element.getAttribute("open"), null, "Expected open removed.");
  assertTrue(escape.defaultPrevented, "Escape should be preventDefault-ed.");
});

test("Backdrop click dispatches dialog-cancel and closes the dialog", () => {
  const element = openDialogElement();
  const host = element as unknown as MockElement;

  let cancelCount = 0;
  host.addEventListener("dialog-cancel", () => {
    cancelCount += 1;
  });

  const backdrop = findPart(element, "backdrop");
  assertTrue(backdrop !== undefined, "Expected a backdrop part.");
  const click = new MockEvent("click");
  click.target = backdrop!;
  backdrop!.dispatchEvent(click);

  assertEqual(cancelCount, 1, "Expected one dialog-cancel from backdrop.");
  assertEqual(element.getAttribute("open"), null);
});

test("Clicks inside the panel do not cancel", () => {
  const element = openDialogElement();
  const host = element as unknown as MockElement;

  let cancelCount = 0;
  host.addEventListener("dialog-cancel", () => {
    cancelCount += 1;
  });

  const panel = findPart(element, "panel");
  const panelClick = new MockEvent("click");
  panelClick.target = panel!;
  panel!.dispatchEvent(panelClick);

  const backdrop = findPart(element, "backdrop");
  const bareClick = new MockEvent("click");
  backdrop!.dispatchEvent(bareClick);

  assertEqual(cancelCount, 0, "Panel clicks must not cancel.");
  assertTrue(
    element.getAttribute("open") !== null,
    "Dialog should remain open after panel click."
  );
});

test("Confirm button dispatches dialog-confirm and closes the dialog", () => {
  const element = openDialogElement();
  const host = element as unknown as MockElement;

  let confirmCount = 0;
  let cancelCount = 0;
  host.addEventListener("dialog-confirm", (event: MockEvent) => {
    confirmCount += 1;
    assertTrue(event.bubbles, "dialog-confirm must bubble.");
    assertTrue(event.composed, "dialog-confirm must be composed.");
  });
  host.addEventListener("dialog-cancel", () => {
    cancelCount += 1;
  });

  const confirmBtn = findPart(element, "confirm-button");
  const click = new MockEvent("click");
  click.target = confirmBtn!;
  confirmBtn!.dispatchEvent(click);

  assertEqual(confirmCount, 1, "Expected exactly one dialog-confirm event.");
  assertEqual(cancelCount, 0, "Cancel must not fire on confirm.");
  assertEqual(element.getAttribute("open"), null, "Expected open removed.");
});

test("Cancel button dispatches dialog-cancel and closes the dialog", () => {
  const element = openDialogElement();
  const host = element as unknown as MockElement;

  let cancelCount = 0;
  host.addEventListener("dialog-cancel", () => {
    cancelCount += 1;
  });

  const cancelBtn = findPart(element, "cancel-button");
  const click = new MockEvent("click");
  click.target = cancelBtn!;
  cancelBtn!.dispatchEvent(click);

  assertEqual(cancelCount, 1, "Expected exactly one dialog-cancel event.");
  assertEqual(element.getAttribute("open"), null);
});

test("Opening moves focus to the cancel button", () => {
  const trigger = new MockElement("button");
  getDocument().activeElement = trigger;
  const element = createDialogElement();
  element.setAttribute("open", "");

  const cancelBtn = findPart(element, "cancel-button");
  assertEqual(
    getDocument().activeElement,
    element as unknown as MockElement,
    "Browsers report the shadow host as document.activeElement."
  );
  assertEqual(getFocusedElement(), cancelBtn);

  // Later attribute updates must not steal focus again.
  element.setAttribute("heading", "Still open");
  assertEqual(getFocusedElement(), cancelBtn);
});

test("Closing restores focus to the previously focused element", () => {
  const trigger = new MockElement("button");
  getDocument().activeElement = trigger;
  const element = createDialogElement();
  element.setAttribute("heading", "H");
  element.setAttribute("open", "");
  assertTrue(getDocument().activeElement !== trigger, "Focus moved on open.");

  const panel = findPart(element, "panel");
  panel!.dispatchEvent(new MockEvent("keydown", { key: "Escape" }));
  assertEqual(
    getDocument().activeElement,
    trigger,
    "Expected focus back on the trigger."
  );
});

test("Tab and Shift+Tab cycle between the panel's focusable elements", () => {
  const element = openDialogElement();
  const panel = findPart(element, "panel");
  const cancelBtn = findPart(element, "cancel-button");
  const confirmBtn = findPart(element, "confirm-button");

  // Tab from the last focusable wraps to the first. The fake DOM models
  // browser focus: document.activeElement stays on the host and the focused
  // node is exposed through the host's shadow root.
  confirmBtn!.focus();
  assertEqual(
    getDocument().activeElement,
    element as unknown as MockElement,
    "Browsers report the shadow host, not the shadow button."
  );
  const forward = new MockEvent("keydown", { key: "Tab" });
  panel!.dispatchEvent(forward);
  assertTrue(forward.defaultPrevented, "Wrap should prevent default Tab.");
  assertEqual(getFocusedElement(), cancelBtn);

  // Shift+Tab from the first focusable wraps to the last.
  cancelBtn!.focus();
  const backward = new MockEvent("keydown", {
    key: "Tab",
    shiftKey: true,
  });
  panel!.dispatchEvent(backward);
  assertTrue(
    backward.defaultPrevented,
    "Wrap should prevent default Shift+Tab."
  );
  assertEqual(getFocusedElement(), confirmBtn);

  // Tab in the middle moves forward without intercepting.
  cancelBtn!.focus();
  const middle = new MockEvent("keydown", { key: "Tab" });
  panel!.dispatchEvent(middle);
  assertEqual(
    middle.defaultPrevented,
    false,
    "Middle Tab must not be prevented."
  );

  // Focus on slotted content keeps the native forward tab order, but
  // Shift+Tab must wrap to the last control instead of escaping the modal.
  const slotted = new MockElement("input");
  (element as unknown as MockElement).appendChild(slotted);
  slotted.focus();
  const slottedTab = new MockEvent("keydown", { key: "Tab" });
  panel!.dispatchEvent(slottedTab);
  assertEqual(
    slottedTab.defaultPrevented,
    false,
    "Slotted content must keep the native tab order."
  );

  const slottedBackward = new MockEvent("keydown", {
    key: "Tab",
    shiftKey: true,
  });
  panel!.dispatchEvent(slottedBackward);
  assertTrue(
    slottedBackward.defaultPrevented,
    "Shift+Tab from slotted content must be clamped to the modal."
  );
  assertEqual(getFocusedElement(), confirmBtn);

  // Focus on the host itself: both directions clamp to the panel controls.
  element.focus();
  const hostTab = new MockEvent("keydown", { key: "Tab" });
  panel!.dispatchEvent(hostTab);
  assertTrue(
    hostTab.defaultPrevented,
    "Tab from the host must be clamped to the modal."
  );
  assertEqual(getFocusedElement(), cancelBtn);

  element.focus();
  const hostBackward = new MockEvent("keydown", {
    key: "Tab",
    shiftKey: true,
  });
  panel!.dispatchEvent(hostBackward);
  assertTrue(
    hostBackward.defaultPrevented,
    "Shift+Tab from the host must be clamped to the modal."
  );
  assertEqual(getFocusedElement(), confirmBtn);
});

test("Shadow styles fall back to theme tokens", () => {
  const element = createDialogElement();
  const styles = getShadowStyles(element);
  assertTrue(
    styles.includes("var(--ui-dialog-backdrop-background, rgb(0 0 0 / 0.5))"),
    "Expected the backdrop to fall back to a black/50 overlay."
  );
  assertTrue(
    styles.includes("var(--ui-dialog-max-width, 28rem)"),
    "Expected the panel max-width token."
  );
  assertTrue(
    styles.includes("var(--ui-dialog-padding, 1.5rem)"),
    "Expected the panel padding token."
  );
  assertTrue(
    styles.includes(
      "var(--ui-dialog-radius, calc(var(--ui-radius, 0.375rem) + 0.25rem))"
    ),
    "Expected the panel radius to fall back to --ui-radius."
  );
  assertTrue(
    styles.includes(
      "var(--ui-dialog-background, var(--ui-color-background, #ffffff))"
    ),
    "Expected the panel background to fall back to --ui-color-background."
  );
  assertTrue(
    styles.includes("var(--ui-color-border, #e4e4e7)"),
    "Expected the panel border to fall back to --ui-color-border."
  );
  assertTrue(
    styles.includes(
      "var(--ui-dialog-danger-background, var(--ui-color-danger, #dc2626))"
    ),
    "Expected the danger confirm button to fall back to --ui-color-danger."
  );
  assertTrue(
    styles.includes(':host([tone="danger"]) [part="confirm-button"]'),
    "Expected the danger tone selector."
  );
  assertTrue(
    styles.includes(
      "var(--ui-dialog-focus-color, var(--ui-color-ring, #a1a1aa))"
    ),
    "Expected the focus outline to fall back to --ui-color-ring."
  );
  assertTrue(
    styles.includes("position: fixed") && styles.includes("inset: 0"),
    "Expected a fixed full-screen backdrop."
  );
});

test("registerUIDialog defines the ui-dialog custom element", () => {
  registerUIDialog();
  assertTrue(
    typeof customElements.get("ui-dialog") === "function",
    "Expected ui-dialog to be defined."
  );
});

test("registerUIDialog is idempotent", () => {
  registerUIDialog();
  registerUIDialog();
  assertTrue(
    typeof customElements.get("ui-dialog") === "function",
    "Expected ui-dialog to remain defined."
  );
});

testAsync("confirmDialog resolves true on confirm and removes the element", async () => {
  const body = getDocument().body;
  let settled: boolean | undefined;
  const promise = confirmDialog({
    heading: "Delete record",
    message: "This cannot be undone.",
    confirmLabel: "Delete",
    tone: "danger",
  }).then((value: boolean) => {
    settled = value;
  });

  const dialogs = body.children.filter(
    (child) =>
      child instanceof MockElement && child.nodeName === "ui-dialog"
  ) as MockElement[];
  assertEqual(dialogs.length, 1, "Expected one dialog on the body.");
  const dialog = dialogs[0];
  assertEqual(dialog.getAttribute("heading"), "Delete record");
  assertEqual(dialog.getAttribute("message"), "This cannot be undone.");
  assertEqual(dialog.getAttribute("confirm-label"), "Delete");
  assertEqual(dialog.getAttribute("tone"), "danger");
  assertTrue(
    dialog.attributes.has("open"),
    "Expected the dialog to be opened."
  );

  dialog.dispatchEvent(new MockEvent("dialog-confirm"));
  await promise;

  assertEqual(settled, true, "Expected confirmDialog to resolve true.");
  assertEqual(
    body.children.indexOf(dialog),
    -1,
    "Expected the dialog to be removed from the body."
  );
});

testAsync("confirmDialog resolves false on cancel and removes the element", async () => {
  const body = getDocument().body;
  let settled: boolean | undefined;
  const promise = confirmDialog({ heading: "Leave page?" }).then(
    (value: boolean) => {
      settled = value;
    }
  );

  const dialogs = body.children.filter(
    (child) =>
      child instanceof MockElement && child.nodeName === "ui-dialog"
  ) as MockElement[];
  assertEqual(dialogs.length, 1, "Expected one dialog on the body.");
  const dialog = dialogs[0];

  dialog.dispatchEvent(new MockEvent("dialog-cancel"));
  await promise;

  assertEqual(settled, false, "Expected confirmDialog to resolve false.");
  assertEqual(
    body.children.indexOf(dialog),
    -1,
    "Expected the dialog to be removed from the body."
  );
});

await Promise.all(pending);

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
