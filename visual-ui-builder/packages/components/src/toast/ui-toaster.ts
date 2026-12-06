// Every --ui-toaster-* variable keeps priority; each one falls back to a
// neutral theme token (--ui-color-*, --ui-radius, --ui-font-*) and then to a
// literal default, so toasts look neutral with or without the theme.
const toasterStyles = `
:host {
  position: fixed;
  right: var(--ui-toaster-offset, 1rem);
  bottom: var(--ui-toaster-offset, 1rem);
  box-sizing: border-box;
  width: var(--ui-toaster-width, 22rem);
  max-width: calc(100vw - 2 * var(--ui-toaster-offset, 1rem));
  z-index: var(--ui-toaster-z-index, 60);
  pointer-events: none;
}

/* Bottom-center on narrow screens: equal insets on both sides center the
   column and let every toast span the available width. */
@media (max-width: 640px) {
  :host {
    left: var(--ui-toaster-offset, 1rem);
    right: var(--ui-toaster-offset, 1rem);
    width: auto;
  }
}

[part="list"] {
  display: flex;
  flex-direction: column;
  gap: var(--ui-toaster-gap, 0.5rem);
  width: 100%;
}

[part="toast"] {
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  gap: var(--ui-toaster-toast-gap, 0.625rem);
  width: 100%;
  padding: var(--ui-toaster-toast-padding, 0.75rem 0.875rem);
  background: var(--ui-toaster-toast-background, var(--ui-color-background, #ffffff));
  border: 1px solid var(--ui-toaster-toast-border-color, var(--ui-color-border, #e4e4e7));
  border-radius: var(--ui-toaster-toast-radius, var(--ui-radius, 0.375rem));
  color: var(--ui-toaster-toast-color, var(--ui-color-foreground, #09090b));
  font-family: var(--ui-toaster-font-family, var(--ui-font-family, inherit));
  font-size: var(--ui-toaster-toast-font-size, var(--ui-font-size, 0.875rem));
  line-height: var(--ui-toaster-toast-line-height, 1.5);
  box-shadow: var(--ui-toaster-toast-shadow, var(--ui-shadow-sm, 0 1px 2px rgb(0 0 0 / 0.05)));
  animation: var(--ui-toaster-animation, ui-toaster-enter 0.15s ease-out);
  pointer-events: auto;
}

[part="marker"] {
  flex: none;
  align-self: stretch;
  width: var(--ui-toaster-marker-width, 0.25rem);
  border-radius: var(--ui-toaster-marker-radius, 9999px);
  background: var(--ui-toaster-neutral-marker-background, var(--ui-color-ring, #a1a1aa));
}

[part="toast"][data-tone="success"] [part="marker"] {
  background: var(--ui-toaster-success-marker-background, var(--ui-color-success, #16a34a));
}

[part="toast"][data-tone="warning"] [part="marker"] {
  background: var(--ui-toaster-warning-marker-background, var(--ui-color-warning, #d97706));
}

[part="toast"][data-tone="danger"] [part="marker"] {
  background: var(--ui-toaster-danger-marker-background, var(--ui-color-danger, #dc2626));
}

[part="toast"][data-tone="info"] [part="marker"] {
  background: var(--ui-toaster-info-marker-background, var(--ui-color-info, #2563eb));
}

[part="message"] {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

[part="close-button"] {
  box-sizing: border-box;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ui-toaster-close-size, 1.25rem);
  height: var(--ui-toaster-close-size, 1.25rem);
  margin: calc(var(--ui-toaster-toast-padding, 0.75rem 0.875rem) * 0);
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--ui-toaster-close-radius, var(--ui-radius, 0.375rem));
  background: transparent;
  color: var(--ui-toaster-close-color, var(--ui-color-muted-foreground, #71717a));
  font-family: inherit;
  font-size: var(--ui-toaster-close-font-size, 1rem);
  line-height: 1;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

[part="close-button"]:hover {
  color: var(--ui-toaster-close-hover-color, var(--ui-color-foreground, #09090b));
  background: var(--ui-toaster-close-hover-background, var(--ui-color-muted, #f4f4f5));
}

[part="close-button"]:focus-visible {
  outline: 2px solid var(--ui-toaster-focus-color, var(--ui-color-ring, #a1a1aa));
  outline-offset: 2px;
}

@keyframes ui-toaster-enter {
  from {
    opacity: 0;
    transform: translateY(0.25rem);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  [part="toast"] {
    animation: none;
  }
}
`;

const DEFAULT_DURATION = 4000;
const MAX_VISIBLE_TOASTS = 3;
const CLOSE_LABEL = "Close";
const CLOSE_GLYPH = "\u00d7";

const VALID_TONES: ReadonlySet<string> = new Set<string>([
  "neutral",
  "success",
  "warning",
  "danger",
  "info",
]);

/** Semantic color of a toast; unknown values fall back to neutral. */
export type ToastTone = "neutral" | "success" | "warning" | "danger" | "info";

/** Opaque handle returned by an injected setTimeout. */
export type ToastTimerHandle = unknown;

/**
 * Timer functions used to auto-dismiss toasts. Injecting them keeps the
 * component testable without real clocks.
 */
export type ToastTimers = {
  setTimeout: (callback: () => void, delay: number) => ToastTimerHandle;
  clearTimeout: (handle: ToastTimerHandle) => void;
  now: () => number;
};

export type ToastOptions = {
  /** Visible text; rendered with textContent, never as HTML. */
  message?: string;
  /** Semantic marker color (default "neutral"). */
  tone?: ToastTone;
  /** Milliseconds before the toast is removed; 0 keeps it until dismissed. */
  duration?: number;
};

export type ShowToastOptions = ToastOptions & {
  /** Per-call timer override, merged over the toaster's own timers. */
  timers?: Partial<ToastTimers>;
};

type ToastRecord = {
  readonly id: string;
  readonly element: HTMLDivElement;
  readonly duration: number;
  readonly timers: ToastTimers;
  timer: ToastTimerHandle | null;
  remaining: number;
  startedAt: number;
};

const GLOBAL_TIMERS: ToastTimers = {
  setTimeout: (callback: () => void, delay: number): ToastTimerHandle =>
    setTimeout(callback, delay),
  clearTimeout: (handle: ToastTimerHandle): void => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
  now: (): number => Date.now(),
};

function resolveTimers(overrides?: Partial<ToastTimers>): ToastTimers {
  return {
    setTimeout: overrides?.setTimeout ?? GLOBAL_TIMERS.setTimeout,
    clearTimeout: overrides?.clearTimeout ?? GLOBAL_TIMERS.clearTimeout,
    now: overrides?.now ?? GLOBAL_TIMERS.now,
  };
}

function resolveTone(tone: ToastTone | string | undefined): ToastTone {
  return tone !== undefined && VALID_TONES.has(tone)
    ? (tone as ToastTone)
    : "neutral";
}

function resolveDuration(duration: number | undefined): number {
  if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 0) {
    return DEFAULT_DURATION;
  }
  return duration;
}

/**
 * Native Web Component that stacks short confirmation notifications, such as
 * "Link saved", in a corner of the viewport.
 *
 * Structure:
 * - the host is a fixed region labelled "Notifications";
 * - an inner list part carries aria-live="polite" so new toasts are announced;
 * - every toast is a card-like panel with a colored left marker, the message,
 *   and a close button labelled "Close".
 *
 * API:
 * - show({ message, tone = "neutral", duration = 4000, timers }) adds a toast
 *   and returns its id. duration 0 keeps the toast until it is dismissed.
 * - dismiss(id) removes a toast; returns whether one was removed.
 *
 * At most three toasts stay visible; showing a fourth removes the oldest one.
 * Hovering a toast pauses its countdown and leaving resumes it. Timers are
 * injectable so tests never depend on real time.
 */
export class UIToaster extends HTMLElement {
  /** Timer overrides for every toast shown by this toaster. */
  timers: Partial<ToastTimers> = {};

  private listElement: HTMLDivElement;
  private records: ToastRecord[] = [];
  private counter = 0;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = toasterStyles;
    shadow.appendChild(style);

    this.listElement = document.createElement("div");
    this.listElement.setAttribute("part", "list");
    this.listElement.setAttribute("aria-live", "polite");
    shadow.appendChild(this.listElement);
  }

  connectedCallback(): void {
    this.syncAccessibility();
  }

  /**
   * Adds a toast to the list and returns its id. Only textContent is used for
   * the message, so markup in consumer data renders as text.
   */
  show(options: ShowToastOptions = {}): string {
    this.syncAccessibility();

    const id = `ui-toast-${(this.counter += 1)}`;
    const tone = resolveTone(options.tone);
    const duration = resolveDuration(options.duration);
    const timers = resolveTimers({ ...this.timers, ...options.timers });

    const element = document.createElement("div");
    element.setAttribute("part", "toast");
    element.setAttribute("data-tone", tone);
    element.setAttribute("data-toast-id", id);

    const marker = document.createElement("span");
    marker.setAttribute("part", "marker");
    marker.setAttribute("aria-hidden", "true");
    element.appendChild(marker);

    const message = document.createElement("div");
    message.setAttribute("part", "message");
    message.textContent = options.message ?? "";
    element.appendChild(message);

    const close = document.createElement("button");
    close.setAttribute("part", "close-button");
    close.setAttribute("type", "button");
    close.setAttribute("aria-label", CLOSE_LABEL);
    close.textContent = CLOSE_GLYPH;
    element.appendChild(close);

    const record: ToastRecord = {
      id,
      element,
      duration,
      timers,
      timer: null,
      remaining: duration,
      startedAt: 0,
    };

    close.addEventListener("click", () => {
      this.dismiss(id);
    });

    element.addEventListener("mouseenter", () => {
      this.pauseToast(record);
    });

    element.addEventListener("mouseleave", () => {
      this.resumeToast(record);
    });

    this.records.push(record);
    this.listElement.appendChild(element);

    if (duration > 0) {
      this.armToast(record, duration);
    }

    while (this.records.length > MAX_VISIBLE_TOASTS) {
      this.removeRecord(this.records[0]);
    }

    return id;
  }

  /** Removes the toast with this id; returns whether one was removed. */
  dismiss(id: string): boolean {
    const record = this.records.find((candidate) => candidate.id === id);
    if (!record) {
      return false;
    }
    this.removeRecord(record);
    return true;
  }

  /** Ids of the visible toasts, oldest first. */
  getVisibleIds(): string[] {
    return this.records.map((record) => record.id);
  }

  private syncAccessibility(): void {
    this.setAttribute("role", "region");
    this.setAttribute("aria-label", "Notifications");
  }

  private armToast(record: ToastRecord, delay: number): void {
    record.startedAt = record.timers.now();
    record.remaining = delay;
    record.timer = record.timers.setTimeout(() => {
      record.timer = null;
      this.dismiss(record.id);
    }, delay);
  }

  private pauseToast(record: ToastRecord): void {
    if (record.timer === null) {
      return;
    }
    record.timers.clearTimeout(record.timer);
    record.timer = null;
    const elapsed = record.timers.now() - record.startedAt;
    record.remaining = Math.max(0, record.remaining - elapsed);
  }

  private resumeToast(record: ToastRecord): void {
    if (record.duration <= 0 || record.timer !== null) {
      return;
    }
    if (record.remaining <= 0) {
      this.dismiss(record.id);
      return;
    }
    this.armToast(record, record.remaining);
  }

  private removeRecord(record: ToastRecord): void {
    if (record.timer !== null) {
      record.timers.clearTimeout(record.timer);
      record.timer = null;
    }
    const index = this.records.indexOf(record);
    if (index !== -1) {
      this.records.splice(index, 1);
    }
    record.element.remove();
  }
}

export function registerUIToaster(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-toaster")) {
    customElements.define("ui-toaster", UIToaster);
  }
}

function findToaster(): UIToaster | null {
  const body = document.body;
  if (!body) {
    return null;
  }

  for (const child of Array.from(body.children)) {
    if (child instanceof UIToaster) {
      return child;
    }
  }

  return null;
}

/**
 * Shows a toast through a single ui-toaster on document.body, creating that
 * toaster the first time it is called. Returns the toast id.
 */
export function showToast(
  message: string,
  options: ShowToastOptions = {},
): string {
  registerUIToaster();

  const toaster = findToaster();
  if (toaster) {
    return toaster.show({
      message,
      tone: options.tone,
      duration: options.duration,
      timers: options.timers,
    });
  }

  const created = document.createElement("ui-toaster") as unknown as UIToaster;
  document.body.appendChild(created);

  return created.show({
    message,
    tone: options.tone,
    duration: options.duration,
    timers: options.timers,
  });
}
