/**
 * Neutral theme showcase entry point.
 *
 * Shows every themed component working together on one page without the
 * builder application or the JSON renderer: the neutral black-and-white theme
 * installed by `installNeutralTheme()`, a light/dark toggle that sets
 * `data-theme` on `<html>`, `<ui-button>` in every variant, a `<ui-card>`
 * holding an `<ui-input>` and an `<ui-dropdown>`, `<ui-badge>` in every tone
 * and variant, a `<ui-table>` using all eight cell types, an interactive
 * `<ui-bar-chart>` that toasts on `point-click`, and a button that opens a
 * `confirmDialog()`.
 *
 * The components never fetch: table rows and chart rows are written directly
 * into `data-bound-rows` exactly as the renderer's "rows" binding adapter
 * would, together with `data-ds-status="ready"`. All DOM is built with
 * createElement/setAttribute/textContent — consumer data never becomes
 * markup.
 */

import { ComponentRegistry } from "@visual-ui/core";
import {
  confirmDialog,
  installNeutralTheme,
  registerNativeComponents,
  showToast,
} from "@visual-ui/components";

/** Detail carried by the charts' `point-click` event (see chart/interactive.ts). */
interface ChartPointDetail {
  readonly category: string;
  readonly label: string;
  readonly field: string;
  readonly value: number;
  readonly index: number;
}

/** Detail carried by table button-cell `cell-action` events (see table/cells.ts). */
interface CellActionDetail {
  readonly action: string;
  readonly row: Record<string, unknown>;
  readonly field: string;
}

/** The public value surface of UIInput (read without importing the class). */
interface InputValueElement extends HTMLElement {
  readonly value: string;
}

/** Sample rows for the table, one per column type exercised by `columns`. */
const TABLE_ROWS: readonly Record<string, unknown>[] = [
  {
    name: "Northwind",
    seats: 12,
    revenue: 48250,
    growth: 0.12,
    opened_on: "2026-01-15",
    status: "Active",
    slug: "northwind",
    website: "northwind.example.com",
  },
  {
    name: "Globex",
    seats: 48,
    revenue: 91480.5,
    growth: 0.043,
    opened_on: "2025-11-02",
    status: "Pending",
    slug: "globex",
    website: "globex.example.com",
  },
  {
    name: "Initech",
    seats: 5,
    revenue: 12990,
    growth: 0.31,
    opened_on: "2026-03-21",
    status: "Active",
    slug: "initech",
    website: "initech.example.com",
  },
  {
    name: "Umbrella",
    seats: 230,
    revenue: 5310,
    growth: 0.008,
    opened_on: "2026-02-28",
    status: "Overdue",
    slug: "umbrella",
    website: "umbrella.example.com",
  },
  {
    name: "Stark Industries",
    seats: 1750,
    revenue: 187400,
    growth: 0.215,
    opened_on: "2025-08-09",
    status: "Draft",
    slug: "stark",
    website: "stark.example.com",
  },
];

/** Column definitions covering every cell type the table supports. */
const TABLE_COLUMNS: readonly Record<string, unknown>[] = [
  { field: "name", label: "Account", type: "text" },
  { field: "seats", label: "Seats", type: "number" },
  {
    field: "revenue",
    label: "Revenue",
    type: "currency",
    options: { currency: "USD" },
  },
  { field: "growth", label: "Growth", type: "percent" },
  { field: "opened_on", label: "Opened", type: "date" },
  {
    field: "status",
    label: "Status",
    type: "badge",
    options: {
      tones: {
        Active: "success",
        Pending: "warning",
        Overdue: "danger",
        Draft: "info",
      },
    },
  },
  {
    field: "website",
    label: "Website",
    type: "link",
    options: { href: "https://{website}", target: "_blank" },
  },
  {
    field: "slug",
    label: "Actions",
    type: "button",
    options: { label: "View", action: "open-account" },
  },
];

/** Monthly revenue rows for the interactive bar chart. */
const CHART_ROWS: readonly Record<string, unknown>[] = [
  { month: "Jul", revenue: 38120 },
  { month: "Aug", revenue: 41755 },
  { month: "Sep", revenue: 46210 },
  { month: "Oct", revenue: 44892 },
  { month: "Nov", revenue: 51034 },
  { month: "Dec", revenue: 55418 },
];

/** Dropdown plan options, passed to the component as a JSON string. */
const PLAN_OPTIONS = [
  { value: "starter", label: "Starter" },
  { value: "growth", label: "Growth" },
  { value: "scale", label: "Scale" },
];

const BADGE_TONES: readonly string[] = [
  "neutral",
  "success",
  "warning",
  "danger",
  "info",
];

/** Creates an element and sets the given attributes, in order. */
function create(
  tag: string,
  attrs: Record<string, string> = {},
  text?: string
): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    element.setAttribute(name, value);
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

/** Builds a themed section: heading, muted description, then the body nodes. */
function section(
  heading: string,
  description: string,
  ...body: readonly HTMLElement[]
): HTMLElement {
  const wrapper = create("section", { class: "theme-section" });
  wrapper.appendChild(create("h2", {}, heading));
  wrapper.appendChild(create("p", {}, description));
  for (const child of body) {
    wrapper.appendChild(child);
  }
  return wrapper;
}

/** Wraps child elements in a simple flex row. */
function row(className: string, ...children: readonly HTMLElement[]): HTMLElement {
  const wrapper = create("div", { class: className });
  for (const child of children) {
    wrapper.appendChild(child);
  }
  return wrapper;
}

/**
 * Applies the initial theme: an explicit data-theme attribute on <html> wins,
 * otherwise the operating-system preference. The toggle button then flips
 * between "light" and "dark" on every click.
 */
function setupThemeToggle(header: HTMLElement): void {
  const root = document.documentElement;
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const initial = root.getAttribute("data-theme") ?? (prefersDark ? "dark" : "light");
  root.setAttribute("data-theme", initial);

  const toggle = create("ui-button", {
    id: "theme-toggle",
    label: initial === "dark" ? "Switch to light" : "Switch to dark",
    variant: "secondary",
  });

  toggle.addEventListener("click", () => {
    const current = root.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    toggle.setAttribute("label", next === "dark" ? "Switch to light" : "Switch to dark");
  });

  header.appendChild(toggle);
}

function renderButtonsSection(): HTMLElement {
  const primary = create("ui-button", { label: "Primary", variant: "primary" });
  primary.addEventListener("click", () =>
    showToast("Primary action performed", { tone: "success" })
  );

  const secondary = create("ui-button", {
    label: "Secondary",
    variant: "secondary",
  });
  secondary.addEventListener("click", () =>
    showToast("Secondary action performed", { tone: "info" })
  );

  const ghost = create("ui-button", { label: "Ghost", variant: "ghost" });
  ghost.addEventListener("click", () =>
    showToast("Ghost action performed", { tone: "neutral" })
  );

  const disabled = create("ui-button", {
    label: "Disabled",
    variant: "primary",
    disabled: "",
  });

  return section(
    "Buttons",
    "ui-button renders primary, secondary and ghost variants; color is reserved for meaning, and disabled state reads as inert.",
    row(
      "button-row",
      primary,
      secondary,
      ghost,
      disabled
    )
  );
}

function renderCardSection(): HTMLElement {
  const card = create("ui-card", {
    title: "Workspace settings",
    description: "A ui-card slots arbitrary content, including other components.",
  });

  const nameInput = create("ui-input", {
    label: "Workspace name",
    placeholder: "Acme Inc.",
    name: "workspace-name",
    "input-type": "text",
  });

  const planDropdown = create("ui-dropdown", {
    label: "Plan",
    placeholder: "Choose a plan",
    name: "plan",
    options: JSON.stringify(PLAN_OPTIONS),
  });

  const save = create("ui-button", { label: "Save changes", variant: "primary" });
  save.addEventListener("click", () => {
    const name = (nameInput as InputValueElement).value;
    showToast(
      name.length > 0 ? `Saved “${name}”` : "Saved workspace settings",
      { tone: "success" }
    );
  });

  card.appendChild(nameInput);
  card.appendChild(planDropdown);
  card.appendChild(save);

  return section(
    "Card and form controls",
    "Input, dropdown and buttons share the same border, ring and radius tokens, so a form built from separate components looks like one surface.",
    card
  );
}

function renderBadgesSection(): HTMLElement {
  const variants: readonly string[] = ["soft", "solid", "outline"];
  const rows = variants.map((variant) => {
    const caption = create("span", { class: "badge-caption" }, variant);
    const badges = BADGE_TONES.map((tone) =>
      create("ui-badge", {
        label: tone.charAt(0).toUpperCase() + tone.slice(1),
        tone,
        variant,
      })
    );
    return row("badge-row", caption, ...badges);
  });

  return section(
    "Badges",
    "ui-badge comes in five tones (neutral, success, warning, danger, info) and three variants; only status-carrying elements get color.",
    ...rows
  );
}

function renderTableSection(): HTMLElement {
  const table = create("ui-table", {
    columns: JSON.stringify(TABLE_COLUMNS),
    "data-bound-rows": JSON.stringify(TABLE_ROWS),
    "data-ds-status": "ready",
    "page-size": "5",
  });

  table.addEventListener("cell-action", (event: Event) => {
    const detail = (event as CustomEvent<CellActionDetail>).detail;
    const account = String(detail.row.name ?? detail.row[detail.field] ?? "");
    showToast(`${detail.action}: ${account}`, { tone: "info" });
  });

  return section(
    "Table with rich cells",
    "ui-table renders every cell type: text, number, currency, percent, date, badge, link and a button column that emits cell-action.",
    table
  );
}

function renderChartSection(): HTMLElement {
  const chart = create("ui-bar-chart", {
    title: "Revenue by month",
    "x-field": "month",
    "y-field": "revenue",
    format: "currency",
    interactive: "",
    "data-bound-rows": JSON.stringify(CHART_ROWS),
    "data-ds-status": "ready",
  });

  chart.addEventListener("point-click", (event: Event) => {
    const detail = (event as CustomEvent<ChartPointDetail>).detail;
    showToast(`${detail.label}: ${detail.value.toLocaleString("en-US")}`, {
      tone: "info",
    });
  });

  return section(
    "Interactive chart",
    "Setting interactive on a chart makes every bar (or point) focusable and clickable; activating it fires a point-click event with the row data, toasted here.",
    chart
  );
}

function renderDialogSection(): HTMLElement {
  const trigger = create("ui-button", {
    label: "Delete workspace",
    variant: "primary",
  });

  trigger.addEventListener("click", () => {
    void confirmDialog({
      heading: "Delete this workspace?",
      message:
        "This permanently removes the workspace and its data sources. This action cannot be undone.",
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "danger",
    }).then((confirmed) => {
      showToast(
        confirmed ? "Workspace deleted" : "Deletion cancelled",
        { tone: confirmed ? "danger" : "warning" }
      );
    });
  });

  const note = create(
    "p",
    { class: "inline-note" },
    "confirmDialog() returns a promise: true on confirm, false on cancel or Escape."
  );

  return section(
    "Dialog and toasts",
    "confirmDialog() opens a modal ui-dialog with a danger tone; showToast() queues ui-toaster notifications in the bottom-right corner.",
    row("button-row", trigger),
    note
  );
}

function showError(container: HTMLElement, message: string): void {
  container.textContent = "";
  const div = create("div", { class: "error-message", role: "alert" });
  div.appendChild(create("h2", {}, "Theme showcase failed"));
  div.appendChild(create("p", {}, message));
  container.appendChild(div);
}

async function renderShowcase(): Promise<void> {
  installNeutralTheme();
  registerNativeComponents(new ComponentRegistry());

  const header = document.getElementById("page-header");
  const app = document.getElementById("app");
  if (!header || !app) {
    return;
  }

  setupThemeToggle(header);

  app.appendChild(renderButtonsSection());
  app.appendChild(renderCardSection());
  app.appendChild(renderBadgesSection());
  app.appendChild(renderTableSection());
  app.appendChild(renderChartSection());
  app.appendChild(renderDialogSection());
}

renderShowcase().catch((error) => {
  const app = document.getElementById("app");
  if (app) {
    showError(app, error instanceof Error ? error.message : String(error));
  }
});
