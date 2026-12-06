import { registerUIToaster } from "./ui-toaster.js";

/**
 * Defines the ui-toaster custom element.
 *
 * Like registerDialog, this one takes no registries: core has no toast
 * component definition yet, so there is nothing to register in the metadata
 * or native registries. Calling this function multiple times is safe; the
 * custom element definition itself is guarded against re-definition.
 */
export function registerToaster(): void {
  registerUIToaster();
}
