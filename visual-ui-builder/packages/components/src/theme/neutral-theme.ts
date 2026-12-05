/**
 * Neutral black-and-white theme tokens in the style of shadcn/ui:
 * near-black on white, light gray borders, small corners, almost no shadow,
 * and color only where it means something.
 *
 * The tokens are plain CSS custom properties on :root. Because custom
 * properties inherit into shadow roots, every component can fall back to a
 * token (and then to a literal default) without importing anything:
 *
 *   var(--ui-button-primary-background, var(--ui-color-primary, #18181b))
 *
 * Dark values apply under [data-theme="dark"] and, when the page has not
 * opted out with [data-theme="light"], under
 * @media (prefers-color-scheme: dark).
 */

const LIGHT_TOKENS = `
  --ui-color-background: #ffffff;
  --ui-color-foreground: #09090b;
  --ui-color-muted: #f4f4f5;
  --ui-color-muted-foreground: #71717a;
  --ui-color-border: #e4e4e7;
  --ui-color-input: #e4e4e7;
  --ui-color-ring: #a1a1aa;
  --ui-color-primary: #18181b;
  --ui-color-primary-foreground: #fafafa;
  --ui-color-secondary: #f4f4f5;
  --ui-color-secondary-foreground: #18181b;
  --ui-color-accent: #2563eb;
  --ui-color-accent-foreground: #fafafa;
  --ui-color-success: #16a34a;
  --ui-color-success-foreground: #ffffff;
  --ui-color-success-muted: #f0fdf4;
  --ui-color-warning: #d97706;
  --ui-color-warning-foreground: #ffffff;
  --ui-color-warning-muted: #fffbeb;
  --ui-color-danger: #dc2626;
  --ui-color-danger-foreground: #ffffff;
  --ui-color-danger-muted: #fef2f2;
  --ui-color-info: #2563eb;
  --ui-color-info-foreground: #ffffff;
  --ui-color-info-muted: #eff6ff;
  --ui-chart-1: #18181b;
  --ui-chart-2: #52525b;
  --ui-chart-3: #a1a1aa;
  --ui-chart-4: #2563eb;
  --ui-chart-5: #d4d4d8;
  --ui-radius: 0.375rem;
  --ui-font-family: Inter, system-ui, sans-serif;
  --ui-font-size: 0.875rem;
  --ui-shadow-sm: 0 1px 2px rgb(0 0 0 / 0.05);
`;

const DARK_TOKENS = `
  --ui-color-background: #09090b;
  --ui-color-foreground: #fafafa;
  --ui-color-muted: #27272a;
  --ui-color-muted-foreground: #a1a1aa;
  --ui-color-border: #27272a;
  --ui-color-input: #27272a;
  --ui-color-ring: #52525b;
  --ui-color-primary: #fafafa;
  --ui-color-primary-foreground: #18181b;
  --ui-color-secondary: #27272a;
  --ui-color-secondary-foreground: #fafafa;
  --ui-color-accent: #3b82f6;
  --ui-color-accent-foreground: #ffffff;
  --ui-color-success: #4ade80;
  --ui-color-success-foreground: #052e16;
  --ui-color-success-muted: #052e16;
  --ui-color-warning: #fbbf24;
  --ui-color-warning-foreground: #451a03;
  --ui-color-warning-muted: #451a03;
  --ui-color-danger: #f87171;
  --ui-color-danger-foreground: #450a0a;
  --ui-color-danger-muted: #450a0a;
  --ui-color-info: #60a5fa;
  --ui-color-info-foreground: #172554;
  --ui-color-info-muted: #172554;
  --ui-chart-1: #fafafa;
  --ui-chart-2: #a1a1aa;
  --ui-chart-3: #52525b;
  --ui-chart-4: #3b82f6;
  --ui-chart-5: #71717a;
  --ui-shadow-sm: 0 1px 2px rgb(0 0 0 / 0.3);
`;

/**
 * The complete neutral theme as a CSS string: light tokens on :root, dark
 * tokens under [data-theme="dark"], and the same dark tokens under
 * @media (prefers-color-scheme: dark) for pages that have not set
 * data-theme="light". Install it once per page with installNeutralTheme().
 */
export const NEUTRAL_THEME_CSS = `:root {
${LIGHT_TOKENS}}

[data-theme="dark"] {
${DARK_TOKENS}}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${DARK_TOKENS}  }
}
`;

const THEME_STYLE_SELECTOR = 'style[data-ui-theme="neutral"]';
const THEME_STYLE_ATTRIBUTE = "data-ui-theme";
const THEME_STYLE_VALUE = "neutral";

/**
 * Installs the neutral theme into a document, once.
 *
 * Appends a single <style data-ui-theme="neutral"> element to doc.head
 * (calling this twice does not duplicate it) and sets the body background
 * and text color from the theme tokens so the page itself follows the theme,
 * including when data-theme switches between "light" and "dark".
 */
export function installNeutralTheme(doc: Document = document): void {
  const head = doc.head;
  if (head) {
    let style = head.querySelector(THEME_STYLE_SELECTOR) as
      | HTMLStyleElement
      | null;
    if (!style) {
      style = doc.createElement("style");
      style.setAttribute(THEME_STYLE_ATTRIBUTE, THEME_STYLE_VALUE);
      head.appendChild(style);
    }
    style.textContent = NEUTRAL_THEME_CSS;
  }

  const body = doc.body;
  if (body) {
    body.style.setProperty(
      "background-color",
      "var(--ui-color-background, #ffffff)"
    );
    body.style.setProperty("color", "var(--ui-color-foreground, #09090b)");
  }
}