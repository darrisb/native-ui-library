import { ComponentRegistry, kpiDefinition } from "@visual-ui/core";
import {
  getNativeComponentRegistry,
  NativeComponentRegistry,
} from "../registry/native-component-registry.js";
import { registerUIKpi } from "./ui-kpi.js";

/**
 * Registers the KPI component in both the metadata registry and the native
 * registry, then defines its custom element.
 *
 * Calling this function multiple times is safe: duplicate metadata and mapping
 * registrations are ignored, and the custom element definition is itself
 * guarded against re-definition.
 */
export function registerKpi(
  metadataRegistry: ComponentRegistry,
  nativeRegistry: NativeComponentRegistry = getNativeComponentRegistry(),
): void {
  if (!metadataRegistry.lookup(kpiDefinition.type)) {
    metadataRegistry.register(kpiDefinition);
  }

  nativeRegistry.register(kpiDefinition.type, "ui-kpi");

  registerUIKpi();
}
