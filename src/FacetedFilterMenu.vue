<script setup lang="ts" generic="T">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from "vue";
import { ICON_ADD_FILTER } from "./icons.js";
import type { FacetedListModel, FilterPill } from "./list.js";
import { TEXT_KIND, searchWords, type FilterKind, type FilterOption } from "./model.js";

/**
 * The filter builder: a button that opens into a field with a list under it.
 * The list offers the kinds, then the values of the chosen key; the text kind takes typed text.
 * A pill being edited (`list.editingFilter`) opens the builder on that filter.
 */
const props = withDefaults(defineProps<{
  list: FacetedListModel<T>;
  /** Where to move the list of choices (a selector or an element) when an ancestor would clip it. */
  teleport?: string | HTMLElement | null;
}>(), { teleport: null });

type Entry =
  | { type: "kind"; id: string; kind: FilterKind }
  | { type: "value"; id: string; option: FilterOption }
  | { type: "filter"; id: string; pill: FilterPill };

const KINDS = "\u0000kinds";
const uid = useId();
const open = ref(false);
/** `KINDS`, or the key whose values are listed. */
const step = ref(KINDS);
/** The search among the listed choices, or the typed text of the text kind. */
const query = ref("");
const active = ref(0);
const shell = shallowRef<HTMLElement | null>(null);
const input = shallowRef<HTMLInputElement | null>(null);
const panel = shallowRef<HTMLElement | null>(null);
const trigger = shallowRef<HTMLButtonElement | null>(null);

const kind = computed(() => props.list.filterKinds.value.find(candidate => candidate.key === step.value) ?? null);
const isText = computed(() => kind.value?.text === true);
const editing = computed(() => props.list.filters.value.find(filter => filter.id === props.list.editingFilter.value) ?? null);

const entries = computed<Entry[]>(() => {
  const words = searchWords(query.value);
  const found = (label: string): boolean => words.every(word => label.toLowerCase().includes(word));
  if (step.value === KINDS) {
    return [
      ...props.list.filterKinds.value.filter(candidate => found(candidate.label)).map((candidate): Entry => ({ type: "kind", id: `kind:${candidate.key}`, kind: candidate })),
      ...props.list.pills.value.map((pill): Entry => ({ type: "filter", id: `filter:${pill.id}`, pill })),
    ];
  }
  if (!kind.value || isText.value) return [];
  return kind.value.options.filter(option => found(option.label)).map((option): Entry => ({ type: "value", id: `value:${option.value}`, option }));
});
watch(entries, list => { if (active.value >= list.length) active.value = Math.max(0, list.length - 1); });

const title = computed(() => step.value === KINDS ? props.list.labels.addFilter : isText.value ? props.list.labels.text : kind.value?.label ?? "");
const placeholder = computed(() => step.value === KINDS ? props.list.labels.addFilterPlaceholder
  : isText.value ? props.list.labels.textPlaceholder : props.list.labels.searchValues);
const optionId = (index: number): string => `${uid}-option-${index}`;

function focusInput(): void { void nextTick(() => input.value?.focus()); }

function goTo(next: string, text = ""): void {
  step.value = next;
  query.value = text;
  const selected = kind.value?.options.findIndex(option => option.selected) ?? -1;
  active.value = Math.max(0, selected);
  focusInput();
}

function show(): void {
  props.list.editingFilter.value = null;
  open.value = true;
  goTo(KINDS);
}

function close(): void {
  open.value = false;
  step.value = KINDS;
  query.value = "";
  active.value = 0;
  props.list.editingFilter.value = null;
}

function back(): void {
  props.list.editingFilter.value = null;
  goTo(KINDS);
}

/** Adds the typed text as a filter (replacing the edited one); empty text removes the edited filter. */
function commitText(): void {
  const text = query.value.trim();
  const replaced = editing.value?.kind === TEXT_KIND ? editing.value.id : undefined;
  if (text) props.list.setFilter(TEXT_KIND, [text], replaced);
  else if (replaced !== undefined) props.list.removeFilter(replaced);
  close();
}

function choose(entry: Entry): void {
  if (entry.type === "kind") {
    goTo(entry.kind.key);
  } else if (entry.type === "filter") {
    props.list.editingFilter.value = entry.pill.id;
  } else if (kind.value?.multiple) {
    props.list.toggleFilterValue(kind.value.key, entry.option.value);
    focusInput();
  } else if (kind.value) {
    props.list.setFilter(kind.value.key, [entry.option.value], editing.value?.id);
    close();
    void nextTick(() => trigger.value?.focus());
  }
}

// A pill, or an active filter listed in the builder, asks to be edited: open on its kind.
watch(() => props.list.editingFilter.value, id => {
  const filter = props.list.filters.value.find(candidate => candidate.id === id);
  if (!filter) return;
  open.value = true;
  goTo(filter.kind, filter.kind === TEXT_KIND ? filter.values.join(" ") : "");
});

/** Closes the builder if it is open; `true` when it did, so the page does not also act on the key. */
function consumeEscape(): boolean {
  if (!open.value) return false;
  close();
  return true;
}

function onKeyDown(event: KeyboardEvent): void {
  const count = entries.value.length;
  if (event.key === "Escape") {
    consumeEscape();
    void nextTick(() => trigger.value?.focus());
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (count) active.value = (active.value + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
  } else if (event.key === "Enter") {
    const entry = entries.value[active.value];
    if (isText.value) commitText();
    else if (entry) choose(entry);
  } else if (event.key === "Backspace" && !query.value && step.value !== KINDS) {
    back();
  } else if (event.key === "Delete" && entries.value[active.value]?.type === "filter") {
    const entry = entries.value[active.value];
    if (entry?.type === "filter") props.list.removeFilter(entry.pill.id);
  } else {
    return;
  }
  // The builder owns these keys: the page must not also scroll, submit or leave on them.
  event.preventDefault();
  event.stopPropagation();
}

function onInput(event: Event): void {
  query.value = (event.target as HTMLInputElement).value;
  active.value = 0;
}

/** A press outside the builder closes it; typed text is kept as a filter rather than lost. */
function onPointerDown(event: Event): void {
  if (!open.value || !(event.target instanceof Node)) return;
  if (shell.value?.contains(event.target) || panel.value?.contains(event.target)) return;
  // A pill handles its own press: it switches or removes the edited filter.
  if (event.target instanceof Element && event.target.closest(".vfl-pill")) return;
  if (isText.value && query.value.trim()) commitText();
  else close();
}

/** Where the moved list goes: fixed under the field, its right edge on the field's. */
const fixed = shallowRef<Record<string, string>>({});
function place(): void {
  const anchor = shell.value;
  if (!props.teleport || !open.value || !anchor) return;
  const rect = anchor.getBoundingClientRect();
  fixed.value = {
    position: "fixed",
    top: `${Math.round(rect.bottom)}px`,
    right: `${Math.round(Math.max(0, window.innerWidth - rect.right))}px`,
    minWidth: `${Math.round(rect.width)}px`,
    maxHeight: `${Math.max(120, Math.round(window.innerHeight - rect.bottom - 8))}px`,
  };
}
watch([open, step], () => { void nextTick(place); });

onMounted(() => {
  document.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("scroll", place, true);
  window.addEventListener("resize", place);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onPointerDown, true);
  window.removeEventListener("scroll", place, true);
  window.removeEventListener("resize", place);
});

defineExpose({ show, close, consumeEscape });
</script>

<template>
  <span ref="shell" class="vfl-filter" :class="{ 'vfl-filter--open': open, 'vfl-filter--listing': open && !isText }">
    <button
      v-if="!open"
      ref="trigger"
      type="button"
      class="vfl-icon-button vfl-filter-add"
      :aria-label="list.labels.addFilter"
      :title="list.labels.addFilter"
      aria-haspopup="listbox"
      @click="show"
    ><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON_ADD_FILTER" fill="currentColor" /></svg></button>
    <span v-else class="vfl-filter-field">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON_ADD_FILTER" fill="currentColor" /></svg>
      <button v-if="step !== KINDS" type="button" class="vfl-filter-kind" :title="list.labels.backToKinds" :aria-label="list.labels.backToKinds" @mousedown.prevent @click="back">{{ title }}</button>
      <input
        ref="input"
        class="vfl-filter-input"
        type="text"
        role="combobox"
        autocomplete="off"
        :value="query"
        :aria-label="title"
        :aria-autocomplete="isText ? 'none' : 'list'"
        :aria-expanded="!isText"
        :aria-controls="isText ? undefined : `${uid}-options`"
        :aria-activedescendant="!isText && entries.length ? optionId(active) : undefined"
        :placeholder="placeholder"
        @input="onInput"
        @keydown="onKeyDown"
      />
    </span>
    <Teleport :to="teleport ?? 'body'" :disabled="!teleport">
      <div
        v-if="open && !isText"
        :id="`${uid}-options`"
        ref="panel"
        class="vfl-menu"
        :class="{ 'vfl-menu--moved': !!teleport }"
        :style="teleport ? fixed : undefined"
        role="listbox"
        :aria-label="title"
        :aria-multiselectable="kind?.multiple || undefined"
      >
        <div v-if="!entries.length" class="vfl-menu-note">{{ list.labels.noValue }}</div>
        <template v-for="(entry, index) in entries" :key="entry.id">
          <div v-if="entry.type === 'filter' && entries[index - 1]?.type !== 'filter'" class="vfl-menu-separator" role="separator"></div>
          <div
            :id="optionId(index)"
            class="vfl-menu-option"
            :class="{ 'vfl-menu-option--active': index === active }"
            role="option"
            :aria-selected="entry.type === 'value' && kind?.multiple ? entry.option.selected : index === active"
            :aria-label="entry.type === 'filter' ? list.labels.editFilter(entry.pill.label) : undefined"
            @mouseover="active = index"
            @mousedown.prevent
            @click="choose(entry)"
          >
            <template v-if="entry.type === 'kind'">
              <span class="vfl-menu-label">{{ entry.kind.label }}</span>
              <span class="vfl-menu-chevron" aria-hidden="true">&#x203A;</span>
            </template>
            <template v-else-if="entry.type === 'value'">
              <span class="vfl-menu-label">{{ entry.option.label }}</span>
              <span class="vfl-menu-count">{{ entry.option.count }}</span>
              <span v-if="entry.option.selected" class="vfl-menu-current" aria-hidden="true">&#x2713;</span>
            </template>
            <template v-else>
              <span class="vfl-menu-label">{{ entry.pill.label }}</span>
              <button
                type="button"
                class="vfl-menu-remove"
                :aria-label="list.labels.removeFilter(entry.pill.label)"
                :title="list.labels.removeFilter(entry.pill.label)"
                @mousedown.prevent
                @click.stop="list.removeFilter(entry.pill.id)"
              >&#x2715;</button>
            </template>
          </div>
        </template>
      </div>
    </Teleport>
  </span>
</template>
