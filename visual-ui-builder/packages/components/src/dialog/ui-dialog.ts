// Every --ui-dialog-* variable keeps priority; each one falls back to a
// neutral theme token (--ui-color-*, --ui-radius, --ui-font-*) and then to a
// literal default, so the dialog looks neutral with or without the theme.
const dialogStyles = `
:host {
  display: none;
}

:host([open]) {
  display: block;
}

[part="backdrop"] {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  box-sizing: border-box;
  background: var(--ui-dialog-backdrop-background, rgb(0 0 0 / 0.5));
  z-index: var(--ui-dialog-z-index, 50);
}

[part="panel"] {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--ui-dialog-max-width, 28rem);
  padding: var(--ui-dialog-padding, 1.5rem);
  background: var(--ui-dialog-background, var(--ui-color-background, #ffffff));
  border: 1px solid var(--ui-dialog-border-color, var(--ui-color-border, #e4e4e7));
  border-radius: var(--ui-dialog-radius, calc(var(--ui-radius, 0.375rem) + 0.25rem));
  color: var(--ui-dialog-color, var(--ui-color-foreground, #09090b));
  font-family: var(--ui-dialog-font-family, var(--ui-font-family, inherit));
  box-shadow: var(--ui-dialog-shadow, var(--ui-shadow-sm, 0 1px 2px rgb(0 0 0 / 0.05)));
}

[part="heading"] {
  margin: 0;
  font-size: var(--ui-dialog-heading-font-size, 1.125rem);
  font-weight: var(--ui-dialog-heading-font-weight, 600);
  line-height: 1.4;
  color: var(--ui-dialog-heading-color, var(--ui-color-foreground, #09090b));
}

[part="message"] {
  margin: 0.5rem 0 0;
  font-size: var(--ui-dialog-message-font-size, var(--ui-font-size, 0.875rem));
  line-height: 1.5;
  color: var(--ui-dialog-message-color, var(--ui-color-muted-foreground, #71717a));
}

[part="content"] {
  margin-top: var(--ui-dialog-content-margin, 1rem);
  font-size: var(--ui-dialog-message-font-size, var(--ui-font-size, 0.875rem));
  color: var(--ui-dialog-content-color, var(--ui-color-foreground, #09090b));
}

[part="footer"] {
  display: flex;
  justify-content: flex-end;
  gap: var(--ui-dialog-footer-gap, 0.5rem);
  margin-top: var(--ui-dialog-footer-margin, 1.5rem);
}

[part="cancel-button"],
[part="confirm-button"] {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.25rem;
  padding: var(--ui-dialog-button-padding, var(--ui-button-padding, 0.5rem 1rem));
  border: 1px solid transparent;
  border-radius: var(--ui-dialog-button-radius, var(--ui-button-radius, var(--ui-radius, 0.375rem)));
  font-family: var(--ui-dialog-font-family, var(--ui-font-family, inherit));
  font-size: var(--ui-dialog-button-font-size, var(--ui-button-font-size, var(--ui-font-size, 0.875rem)));
  font-weight: var(--ui-dialog-button-font-weight, 500);
  line-height: 1.5;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

[part="confirm-button"] {
  background: var(--ui-dialog-confirm-background, var(--ui-button-primary-background, var(--ui-color-primary, #18181b)));
  color: var(--ui-dialog-confirm-color, var(--ui-button-primary-color, var(--ui-color-primary-foreground, #fafafa)));
  border-color: var(--ui-dialog-confirm-border, transparent);
}

:host([tone="danger"]) [part="confirm-button"] {
  background: var(--ui-dialog-danger-background, var(--ui-color-danger, #dc2626));
  color: var(--ui-dialog-danger-color, var(--ui-color-danger-foreground, #ffffff));
  border-color: var(--ui-dialog-danger-border, transparent);
}

[part="cancel-button"] {
  background: var(--ui-dialog-cancel-background, var(--ui-button-secondary-background, var(--ui-color-background, #ffffff)));
  color: var(--ui-dialog-cancel-color, var(--ui-button-secondary-color, var(--ui-color-foreground, #09090b)));
  border-color: var(--ui-dialog-cancel-border, var(--ui-button-secondary-border, var(--ui-color-input, #e4e4e7)));
}

[part="cancel-button"]:hover,
[part="confirm-button"]:hover {
  opacity: 0.9;
}

[part="cancel-button"]:focus-visible,
[part="confirm-button"]:focus-visible {
  outline: 2px solid var(--ui-dialog-focus-color, var(--ui-color-ring, #a1a1aa));
  outline-offset: 2px;
}
`;

const DEFAULT_CONFIRM_LABEL = "Confirm";
const DEFAULT_CANCEL_LABEL = "Cancel";

const FOCUSABLE_NODE_NAMES = new Set([
  "button",
  "input",
  "select",
  "textarea",
  "a",
]);

function parseBooleanAttribute(value: string | null): boolean {
  if (value === null) {
    return false;
  }
  return value.toLowerCase() !== "false";
}

export type DialogTone = "default" | "danger";

export type ConfirmDialogOptions = {
  heading?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
};

/**
 * Native Web Component that renders an accessible modal dialog, intended as a
 * replacement for window.confirm.
 *
 * Supported attributes:
 * - open:          boolean attribute; when present the dialog is displayed
 * - heading:       dialog title text (rendered with textContent)
 * - message:       body text below the heading (rendered with textContent)
 * - confirm-label: label for the confirm button (default "Confirm")
 * - cancel-label:  label for the cancel button (default "Cancel")
 * - tone:          "default" or "danger"; "danger" styles the confirm button
 *                  with the danger tokens
 *
 * Behaviour:
 * - Opening moves focus to the cancel button and remembers the previously
 *   focused element; closing restores focus to it.
 * - Tab and Shift+Tab cycle between the panel's focusable elements and wrap
 *   at the first and last one so focus cannot escape the modal, even when it
 *   sits on slotted content or the host itself.
 * - Escape and a backdrop click cancel.
 * - Confirm and cancel set open=false and dispatch "dialog-confirm" or
 *   "dialog-cancel" (bubbling, composed) on the host.
 *
 * A default slot below the message allows extra content in the panel.
 */
export class UIDialog extends HTMLElement {
  static get observedAttributes(): string[] {
    return [
      "open",
      "heading",
      "message",
      "confirm-label",
      "cancel-label",
      "tone",
    ];
  }

  private backdropEl: HTMLDivElement;
  private panelEl: HTMLDivElement;
  private headingEl: HTMLHeadingElement;
  private messageEl: HTMLParagraphElement;
  private contentEl: HTMLDivElement;
  private footerEl: HTMLDivElement;
  private cancelEl: HTMLButtonElement;
  private confirmEl: HTMLButtonElement;
  private headingId: string;
  private wasOpen = false;
  private previouslyFocused: HTMLElement | null = null;

  constructor() {
    super();

    const counter = Date.now() + Math.floor(Math.random() * 10000);
    this.headingId = `ui-dialog-heading-${counter}`;

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = dialogStyles;
    shadow.appendChild(style);

    this.backdropEl = document.createElement("div");
    this.backdropEl.setAttribute("part", "backdrop");
    shadow.appendChild(this.backdropEl);

    this.panelEl = document.createElement("div");
    this.panelEl.setAttribute("part", "panel");
    this.panelEl.setAttribute("role", "dialog");
    this.panelEl.setAttribute("aria-modal", "true");
    this.panelEl.setAttribute("aria-labelledby", this.headingId);
    this.backdropEl.appendChild(this.panelEl);

    this.headingEl = document.createElement("h2");
    this.headingEl.setAttribute("part", "heading");
    this.headingEl.setAttribute("id", this.headingId);
    this.panelEl.appendChild(this.headingEl);

    this.messageEl = document.createElement("p");
    this.messageEl.setAttribute("part", "message");
    this.panelEl.appendChild(this.messageEl);

    this.contentEl = document.createElement("div");
    this.contentEl.setAttribute("part", "content");
    const slot = document.createElement("slot");
    this.contentEl.appendChild(slot);
    this.panelEl.appendChild(this.contentEl);

    this.footerEl = document.createElement("div");
    this.footerEl.setAttribute("part", "footer");
    this.panelEl.appendChild(this.footerEl);

    this.cancelEl = document.createElement("button");
    this.cancelEl.setAttribute("part", "cancel-button");
    this.cancelEl.setAttribute("type", "button");
    this.footerEl.appendChild(this.cancelEl);

    this.confirmEl = document.createElement("button");
    this.confirmEl.setAttribute("part", "confirm-button");
    this.confirmEl.setAttribute("type", "button");
    this.footerEl.appendChild(this.confirmEl);

    this.backdropEl.addEventListener("click", (event: MouseEvent) => {
      if (event.target === this.backdropEl) {
        this.cancel();
      }
    });

    this.panelEl.addEventListener("keydown", (event: KeyboardEvent) => {
      this.handleKeyDown(event);
    });

    this.cancelEl.addEventListener("click", () => {
      this.cancel();
    });

    this.confirmEl.addEventListener("click", () => {
      this.confirm();
    });
  }

  attributeChangedCallback(
    _name: string,
    _oldValue: string | null,
    _newValue: string | null,
  ): void {
    this.update();
  }

  connectedCallback(): void {
    this.update();
  }

  private update(): void {
    this.headingEl.textContent = this.getAttribute("heading") ?? "";
    this.messageEl.textContent = this.getAttribute("message") ?? "";
    this.confirmEl.textContent =
      this.getAttribute("confirm-label") ?? DEFAULT_CONFIRM_LABEL;
    this.cancelEl.textContent =
      this.getAttribute("cancel-label") ?? DEFAULT_CANCEL_LABEL;

    this.syncOpen();
  }

  private syncOpen(): void {
    const open = parseBooleanAttribute(this.getAttribute("open"));
    if (open === this.wasOpen) {
      return;
    }
    this.wasOpen = open;

    if (open) {
      this.previouslyFocused =
        (document.activeElement as HTMLElement | null) ?? null;
      this.cancelEl.focus();
    } else {
      const restoreTarget = this.previouslyFocused;
      this.previouslyFocused = null;
      if (restoreTarget && typeof restoreTarget.focus === "function") {
        restoreTarget.focus();
      }
    }
  }

  private setOpen(open: boolean): void {
    if (open) {
      this.setAttribute("open", "");
    } else {
      this.removeAttribute("open");
    }
    // The fake DOM used in tests only fires attributeChangedCallback from
    // setAttribute, so run the open/close bookkeeping directly as well.
    // syncOpen() is idempotent via the wasOpen guard.
    this.syncOpen();
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      this.cancel();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const focusable = this.getFocusableElements();
    if (focusable.length === 0) {
      return;
    }

    // While focus is inside the shadow tree a browser reports
    // document.activeElement as this host, never a shadow-internal node, so
    // read the shadow root first and fall back to the document for slotted
    // light-DOM content or host-level focus.
    const active = (this.shadowRoot?.activeElement ??
      document.activeElement) as HTMLElement | null;
    const index = active ? focusable.indexOf(active) : -1;
    if (index === -1) {
      // Focus is on slotted light-DOM content or the host itself. Shift+Tab
      // from there walks out of the modal, so wrap to the last panel control.
      // Forward Tab from slotted content reaches the panel's own controls
      // through the native order, but forward Tab from the host itself would
      // escape the dialog, so wrap to the first panel control.
      if (event.shiftKey) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (active === this) {
        event.preventDefault();
        focusable[0].focus();
      }
      return;
    }

    const nextIndex = event.shiftKey ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= focusable.length) {
      event.preventDefault();
      focusable[(nextIndex + focusable.length) % focusable.length].focus();
    }
  }

  /** Panel's own focusable elements, in document order (shadow tree only). */
  private getFocusableElements(): HTMLElement[] {
    const focusable: HTMLElement[] = [];

    const visit = (parent: Element): void => {
      for (const child of Array.from(parent.children)) {
        const element = child as HTMLElement;
        const nodeName = element.nodeName.toLowerCase();
        if (
          FOCUSABLE_NODE_NAMES.has(nodeName) ||
          element.getAttribute("tabindex") !== null
        ) {
          if (typeof element.focus === "function") {
            focusable.push(element);
          }
        }
        visit(element);
      }
    };

    visit(this.panelEl);
    return focusable;
  }

  private confirm(): void {
    this.setOpen(false);
    this.dispatchEvent(
      new CustomEvent("dialog-confirm", { bubbles: true, composed: true }),
    );
  }

  private cancel(): void {
    this.setOpen(false);
    this.dispatchEvent(
      new CustomEvent("dialog-cancel", { bubbles: true, composed: true }),
    );
  }
}

export function registerUIDialog(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-dialog")) {
    customElements.define("ui-dialog", UIDialog);
  }
}

/**
 * Opens a ui-dialog on document.body and resolves true when it is confirmed,
 * false when it is cancelled. The dialog element is removed afterwards.
 */
export function confirmDialog(
  options: ConfirmDialogOptions = {},
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const dialog = document.createElement("ui-dialog");

    if (options.heading !== undefined) {
      dialog.setAttribute("heading", options.heading);
    }
    if (options.message !== undefined) {
      dialog.setAttribute("message", options.message);
    }
    if (options.confirmLabel !== undefined) {
      dialog.setAttribute("confirm-label", options.confirmLabel);
    }
    if (options.cancelLabel !== undefined) {
      dialog.setAttribute("cancel-label", options.cancelLabel);
    }
    if (options.tone !== undefined) {
      dialog.setAttribute("tone", options.tone);
    }

    const onConfirm = (): void => settle(true);
    const onCancel = (): void => settle(false);

    const settle = (result: boolean): void => {
      dialog.removeEventListener("dialog-confirm", onConfirm);
      dialog.removeEventListener("dialog-cancel", onCancel);
      dialog.remove();
      resolve(result);
    };

    dialog.addEventListener("dialog-confirm", onConfirm);
    dialog.addEventListener("dialog-cancel", onCancel);

    document.body.appendChild(dialog);
    dialog.setAttribute("open", "");
  });
}
