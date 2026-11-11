import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach } from "vitest";

enableAutoUnmount(afterEach);
afterEach(() => {
  // Specs that only read files run without a DOM.
  if (typeof document !== "undefined") document.body.innerHTML = "";
});
