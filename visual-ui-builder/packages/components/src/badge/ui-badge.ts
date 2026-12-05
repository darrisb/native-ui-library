const badgeStyles = `
:host {
  display: inline-flex;
}

[part="badge"] {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  border: 1px solid transparent;
  border-radius: var(--ui-badge-radius, 9999px);
  padding: var(--ui-badge-padding, 0.125rem 0.5rem);
  font-family: var(--ui-badge-font-family, var(--ui-font-family, inherit));
  font-size: var(--ui-badge-font-size, 0.75rem);
  font-weight: var(--ui-badge-font-weight, 500);
  line-height: var(--ui-badge-line-height, 1.5);
  white-space: nowrap;
}

[part="badge"][data-tone="neutral"][data-variant="soft"] {
  background: var(--ui-badge-neutral-soft-background, var(--ui-color-muted, #f4f4f5));
  color: var(--ui-badge-neutral-soft-color, var(--ui-color-foreground, #09090b));
}

[part="badge"][data-tone="neutral"][data-variant="solid"] {
  background: var(--ui-badge-neutral-solid-background, var(--ui-color-foreground, #09090b));
  color: var(--ui-badge-neutral-solid-color, var(--ui-color-background, #ffffff));
}

[part="badge"][data-tone="neutral"][data-variant="outline"] {
  background: transparent;
  border-color: var(--ui-badge-neutral-outline-border, var(--ui-color-foreground, #09090b));
  color: var(--ui-badge-neutral-outline-color, var(--ui-color-foreground, #09090b));
}

[part="badge"][data-tone="success"][data-variant="soft"] {
  background: var(--ui-badge-success-soft-background, var(--ui-color-success-muted, #f0fdf4));
  color: var(--ui-badge-success-soft-color, var(--ui-color-success, #16a34a));
}

[part="badge"][data-tone="success"][data-variant="solid"] {
  background: var(--ui-badge-success-solid-background, var(--ui-color-success, #16a34a));
  color: var(--ui-badge-success-solid-color, var(--ui-color-success-foreground, #ffffff));
}

[part="badge"][data-tone="success"][data-variant="outline"] {
  background: transparent;
  border-color: var(--ui-badge-success-outline-border, var(--ui-color-success, #16a34a));
  color: var(--ui-badge-success-outline-color, var(--ui-color-success, #16a34a));
}

[part="badge"][data-tone="warning"][data-variant="soft"] {
  background: var(--ui-badge-warning-soft-background, var(--ui-color-warning-muted, #fffbeb));
  color: var(--ui-badge-warning-soft-color, var(--ui-color-warning, #d97706));
}

[part="badge"][data-tone="warning"][data-variant="solid"] {
  background: var(--ui-badge-warning-solid-background, var(--ui-color-warning, #d97706));
  color: var(--ui-badge-warning-solid-color, var(--ui-color-warning-foreground, #ffffff));
}

[part="badge"][data-tone="warning"][data-variant="outline"] {
  background: transparent;
  border-color: var(--ui-badge-warning-outline-border, var(--ui-color-warning, #d97706));
  color: var(--ui-badge-warning-outline-color, var(--ui-color-warning, #d97706));
}

[part="badge"][data-tone="danger"][data-variant="soft"] {
  background: var(--ui-badge-danger-soft-background, var(--ui-color-danger-muted, #fef2f2));
  color: var(--ui-badge-danger-soft-color, var(--ui-color-danger, #dc2626));
}

[part="badge"][data-tone="danger"][data-variant="solid"] {
  background: var(--ui-badge-danger-solid-background, var(--ui-color-danger, #dc2626));
  color: var(--ui-badge-danger-solid-color, var(--ui-color-danger-foreground, #ffffff));
}

[part="badge"][data-tone="danger"][data-variant="outline"] {
  background: transparent;
  border-color: var(--ui-badge-danger-outline-border, var(--ui-color-danger, #dc2626));
  color: var(--ui-badge-danger-outline-color, var(--ui-color-danger, #dc2626));
}

[part="badge"][data-tone="info"][data-variant="soft"] {
  background: var(--ui-badge-info-soft-background, var(--ui-color-info-muted, #eff6ff));
  color: var(--ui-badge-info-soft-color, var(--ui-color-info, #2563eb));
}

[part="badge"][data-tone="info"][data-variant="solid"] {
  background: var(--ui-badge-info-solid-background, var(--ui-color-info, #2563eb));
  color: var(--ui-badge-info-solid-color, var(--ui-color-info-foreground, #ffffff));
}

[part="badge"][data-tone="info"][data-variant="outline"] {
  background: transparent;
  border-color: var(--ui-badge-info-outline-border, var(--ui-color-info, #2563eb));
  color: var(--ui-badge-info-outline-color, var(--ui-color-info, #2563eb));
}
`;

const VALID_TONES = new Set(["neutral", "success", "warning", "danger", "info"]);
const VALID_VARIANTS = new Set(["soft", "solid", "outline"]);

/**
 * Native Web Component that renders a small status pill, such as proposed,
 * confirmed, paid, or overdue.
 *
 * Supported attributes:
 * - label:   visible text (rendered with textContent, never as HTML)
 * - tone:    semantic color, one of neutral, success, warning, danger, or
 *            info; unknown values fall back to neutral
 * - variant: visual style, one of soft, solid, or outline; unknown values
 *            fall back to soft
 *
 * Colors resolve through the consumer-settable
 * --ui-badge-<tone>-<variant>-background/-color/-border custom properties,
 * then the theme tokens (--ui-color-<tone>*, --ui-color-muted, ...), and
 * finally literal defaults, so the badge follows the page theme.
 */
export class UIBadge extends HTMLElement {
  static get observedAttributes(): string[] {
    return ["label", "tone", "variant"];
  }

  private badgeElement: HTMLSpanElement;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = badgeStyles;
    shadow.appendChild(style);

    this.badgeElement = document.createElement("span");
    this.badgeElement.setAttribute("part", "badge");
    shadow.appendChild(this.badgeElement);
  }

  attributeChangedCallback(
    name: string,
    _oldValue: string | null,
    _newValue: string | null,
  ): void {
    if (name === "label" || name === "tone" || name === "variant") {
      this.updateBadge();
    }
  }

  connectedCallback(): void {
    this.updateBadge();
  }

  private updateBadge(): void {
    this.badgeElement.textContent = this.getAttribute("label") ?? "";

    const tone = this.getAttribute("tone") ?? "";
    this.badgeElement.setAttribute(
      "data-tone",
      VALID_TONES.has(tone) ? tone : "neutral",
    );

    const variant = this.getAttribute("variant") ?? "";
    this.badgeElement.setAttribute(
      "data-variant",
      VALID_VARIANTS.has(variant) ? variant : "soft",
    );
  }
}

export function registerUIBadge(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-badge")) {
    customElements.define("ui-badge", UIBadge);
  }
}