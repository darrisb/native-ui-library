import { cardDefinition, ComponentRegistry } from "@visual-ui/core";
import { registerBadge } from "../badge/register-badge.js";
import { registerButton } from "../button/register-button.js";
import { registerDialog } from "../dialog/register-dialog.js";
import { registerDropdown } from "../dropdown/register-dropdown.js";
import { registerInput } from "../input/register-input.js";
import { registerTable } from "../table/register-table.js";
import { registerUICard } from "../card/ui-card.js";
import { registerText } from "../text/register-text.js";
import { registerKpi } from "../kpi/register-kpi.js";
import { registerBarChart } from "../bar-chart/register-bar-chart.js";
import { registerLineChart } from "../line-chart/register-line-chart.js";
import { registerToaster } from "../toast/register-toaster.js";
import {
  getNativeComponentRegistry,
  NativeComponentRegistry,
} from "./native-component-registry.js";

export {
  registerBadge,
  registerButton,
  registerDialog,
  registerDropdown,
  registerInput,
  registerKpi,
  registerTable,
  registerText,
  registerBarChart,
  registerLineChart,
  registerToaster,
};

/**
 * Registers the Card component in both the metadata registry and the native
 * registry, then defines its custom element.
 *
 * Calling this function multiple times is safe: duplicate metadata and mapping
 * registrations are ignored, and the custom element definition is itself
 * guarded against re-definition.
 */
export function registerCard(
  metadataRegistry: ComponentRegistry,
  nativeRegistry: NativeComponentRegistry = getNativeComponentRegistry()
): void {
  if (!metadataRegistry.lookup(cardDefinition.type)) {
    metadataRegistry.register(cardDefinition);
  }

  nativeRegistry.register(cardDefinition.type, "ui-card");

  registerUICard();
}

/**
 * Registers all native components supported by this package.
 *
 * Currently registers Card, Text, Button, Badge, Dropdown, Input, Table,
 * KPI, Bar Chart, Line Chart, Dialog, and Toaster. Other components will be
 * added here as their native implementations are introduced.
 *
 * @param metadataRegistry Core metadata registry for component definitions.
 * @param nativeRegistry Registry mapping component types to native tag names.
 */
export function registerNativeComponents(
  metadataRegistry: ComponentRegistry,
  nativeRegistry: NativeComponentRegistry = getNativeComponentRegistry()
): void {
  registerCard(metadataRegistry, nativeRegistry);
  registerText(metadataRegistry, nativeRegistry);
  registerButton(metadataRegistry, nativeRegistry);
  registerBadge(metadataRegistry, nativeRegistry);
  registerDropdown(metadataRegistry, nativeRegistry);
  registerInput(metadataRegistry, nativeRegistry);
  registerTable(metadataRegistry, nativeRegistry);
  registerKpi(metadataRegistry, nativeRegistry);
  registerBarChart(metadataRegistry, nativeRegistry);
  registerLineChart(metadataRegistry, nativeRegistry);
  registerDialog();
  registerToaster();
}
