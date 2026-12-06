import { badgeDefinition, ComponentRegistry } from "@visual-ui/core";
import {
  getNativeComponentRegistry,
  NativeComponentRegistry,
} from "../registry/native-component-registry.js";
import { registerUIBadge } from "./ui-badge.js";

/**
 * Registers the Badge component in both the metadata registry and the native
 * registry, then defines its custom element.
 *
 * Calling this function multiple times is safe: duplicate metadata and mapping
 * registrations are ignored, and the custom element definition is itself
 * guarded against re-definition.
 */
export function registerBadge(
  metadataRegistry: ComponentRegistry,
  nativeRegistry: NativeComponentRegistry = getNativeComponentRegistry(),
): void {
  if (!metadataRegistry.lookup(badgeDefinition.type)) {
    metadataRegistry.register(badgeDefinition);
  }

  nativeRegistry.register(badgeDefinition.type, "ui-badge");

  registerUIBadge();
}