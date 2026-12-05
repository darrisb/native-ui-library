const textStyles = `
:host {
  display: block;
  width: 100%;
  --ui-text-align: left;
}

[part="text"] {
  display: block;
  width: 100%;
  color: var(--ui-text-color, var(--ui-color-foreground, #09090b));
  text-align: var(--ui-text-align, left);
  line-height: 1.5;
}
`;

const VALID_ALIGNMENTS = new Set(["left", "center", "right"]);

function isValidAlignment(value: string): boolean {
  return VALID_ALIGNMENTS.has(value);
}

/**
 * Native Web Component that renders static text content safely.
 *
 * Supported attributes:
 * - content: visible text (rendered with textContent, never as HTML)
 * - color:   text color; when unset the shadow CSS falls back to the
 *            --ui-color-foreground theme token (and then to #09090b)
 * - align:   text alignment, one of left, center, or right
 */
export class UIText extends HTMLElement {
  static get observedAttributes(): string[] {
    return ["content", "color", "align"];
  }

  private textElement: HTMLSpanElement;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = textStyles;
    shadow.appendChild(style);

    this.textElement = document.createElement("span");
    this.textElement.setAttribute("part", "text");
    shadow.appendChild(this.textElement);
  }

  attributeChangedCallback(
    name: string,
    _oldValue: string | null,
    _newValue: string | null,
  ): void {
    if (name === "content" || name === "color" || name === "align") {
      this.updateContent();
    }
  }

  connectedCallback(): void {
    this.updateContent();
  }

  private updateContent(): void {
    const content = this.getAttribute("content") ?? "";
    this.textElement.textContent = content;

    // Only set --ui-text-color when a color attribute is present; otherwise
    // remove it so the shadow CSS can fall back to the theme token
    // (--ui-color-foreground) and then to a literal default.
    const color = this.getAttribute("color");
    if (color !== null) {
      this.style.setProperty("--ui-text-color", color);
    } else {
      this.style.removeProperty("--ui-text-color");
    }

    const align = this.getAttribute("align") ?? "left";
    this.style.setProperty(
      "--ui-text-align",
      isValidAlignment(align) ? align : "left",
    );
  }
}

export function registerUIText(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-text")) {
    customElements.define("ui-text", UIText);
  }
}
