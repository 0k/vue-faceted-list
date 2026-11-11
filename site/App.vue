<script setup lang="ts">
import { computed, ref, watch, type Component } from "vue";
import Models from "./examples/Models.vue";
import Picker from "./examples/Picker.vue";
import PromptParts from "./examples/PromptParts.vue";
import Tasks from "./examples/Tasks.vue";
import { STATE_PARAMS, readParam, writeParams } from "./urlState";

/** Every option of the bar is also a query parameter, so a state of the page can be linked. */
const EXAMPLES: Record<string, { label: string; component: Component }> = {
  parts: { label: "Prompt parts", component: PromptParts },
  models: { label: "Models", component: Models },
  tasks: { label: "Tasks to invoice", component: Tasks },
  picker: { label: "Picker", component: Picker },
};
const WIDTHS: Record<string, string> = { full: "Full", phone: "Phone · 360 px" };
const THEMES: Record<string, string> = { dark: "Dark", paper: "Paper" };

function option(name: string, choices: Record<string, unknown>, fallback: string): string {
  const value = readParam(name);
  return value !== null && value in choices ? value : fallback;
}
const example = ref(option("example", EXAMPLES, "parts"));
const width = ref(option("width", WIDTHS, "full"));
const theme = ref(option("theme", THEMES, "dark"));

function choose(next: string): void {
  if (next === example.value) return;
  // Another example has other keys and columns: its grouping, filters and sort start from its own defaults.
  writeParams({ example: next, ...Object.fromEntries(STATE_PARAMS.map(name => [name, null])) });
  example.value = next;
}
watch(width, value => writeParams({ width: value }));
watch(theme, value => writeParams({ theme: value }));
watch(theme, value => { document.documentElement.dataset.theme = value; }, { immediate: true });

const current = computed(() => EXAMPLES[example.value]!.component);
</script>

<template>
  <header class="options" aria-label="Example options">
    <strong class="options-title">@0k/vue-faceted-list</strong>
    <label class="option">Example
      <span class="seg" role="group" aria-label="Example">
        <button v-for="(entry, key) in EXAMPLES" :key="key" type="button" :data-example="key" :aria-pressed="example === key" @click="choose(key)">{{ entry.label }}</button>
      </span>
    </label>
    <label class="option">Width
      <span class="seg" role="group" aria-label="Width">
        <button v-for="(label, key) in WIDTHS" :key="key" type="button" :data-width="key" :aria-pressed="width === key" @click="width = key">{{ label }}</button>
      </span>
    </label>
    <label class="option">Theme
      <span class="seg" role="group" aria-label="Theme">
        <button v-for="(label, key) in THEMES" :key="key" type="button" :data-theme-choice="key" :aria-pressed="theme === key" @click="theme = key">{{ label }}</button>
      </span>
    </label>
  </header>
  <main class="page">
    <section class="intro">
      <h1>Grouped, filtered, sortable lists</h1>
      <p>
        One Vue 3 widget for every list of items that share attributes: grouping keys that nest in click order and double as filter kinds,
        column headings that sort, group headers that carry the columns' values, and rows that never repeat what a header or a filter already says.
        The page draws its own cells and rows through slots.
      </p>
      <p class="install"><code>npm install @0k/vue-faceted-list</code> · <a href="https://github.com/0k/vue-faceted-list">Source and documentation</a></p>
    </section>
    <section class="stage" :class="`stage--${width}`" :data-width="width">
      <div class="frame" data-scrollport>
        <component :is="current" :key="example" />
      </div>
    </section>
  </main>
</template>
