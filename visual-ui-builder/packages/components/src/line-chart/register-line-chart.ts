import { lineChartDefinition, ComponentRegistry } from "@visual-ui/core";
import {
  getNativeComponentRegistry,
  NativeComponentRegistry,
} from "../registry/native-component-registry.js";
import { registerUILineChart } from "./ui-line-chart.js";

/**
 * Registers the line chart component in both the metadata registry and the
 * native registry, then defines its custom element.
 *
 * Calling this function multiple times is safe: duplicate metadata and mapping
 * registrations are ignored, and the custom element definition is itself
 * guarded against re-definition.
 */
export function registerLineChart(
  metadataRegistry: ComponentRegistry,
  nativeRegistry: NativeComponentRegistry = getNativeComponentRegistry()
): void {
  if (!metadataRegistry.lookup(lineChartDefinition.type)) {
    metadataRegistry.register(lineChartDefinition);
  }

  nativeRegistry.register(lineChartDefinition.type, "ui-line-chart");

  registerUILineChart();
}
