<script setup lang="ts">
import { FacetedList, useFacetedList, type Column, type Facet } from "@0k/vue-faceted-list";
import { TASKS, TASK_STATES, type Task } from "../data/tasks";
import { linkState, readParam } from "../urlState";

const STATE_ORDER: readonly string[] = TASK_STATES;
const hours = (task: Task): number => task.entries.reduce((sum, entry) => sum + entry.hours, 0);
const notInSheet = (task: Task): number => task.entries.filter(entry => !entry.inSheet).length;
const notInNotes = (task: Task): number => task.entries.filter(entry => !entry.inNotes).length;
const lastDate = (task: Task): string | null => task.entries.length ? task.entries.map(entry => entry.date).sort().pop() ?? null : null;
/** 7.5 → "7:30". */
function clock(value: number): string {
  const minutes = Math.round(value * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}
/** A task can be wrong on both sides: it is then listed under both. */
function health(task: Task): string[] {
  const issues = [...(notInSheet(task) ? ["Missing in the timesheet"] : []), ...(notInNotes(task) ? ["Missing in the notes"] : [])];
  return issues.length ? issues : ["Consistent"];
}

const facets: Facet<Task>[] = [
  { key: "customer", label: "Customer", value: task => task.customer },
  { key: "project", label: "Project", value: task => task.project },
  // States are ordered as the work goes, not alphabetically.
  { key: "state", label: "State", value: task => task.state, values: STATE_ORDER, compare: (a, b) => STATE_ORDER.indexOf(a) - STATE_ORDER.indexOf(b) },
  { key: "health", label: "Health", value: health, multiple: true },
];
const count = (value: number): string => value ? String(value) : "";
/** A count of mismatches: a narrow list keeps the column, with a shorter heading. */
const mismatch = (key: string, label: string, hint: string, of: (task: Task) => number): Column<Task> => ({
  key, label, hint, sort: of, aggregate: "total", align: "center", format: count,
  narrow: { below: 480, as: "compact" }, compactLabel: label.replace(/(∉ .).*/, "$1"),
  width: ({ compact }) => compact ? "1.7rem" : "3.6rem",
});
const columns: Column<Task>[] = [
  { key: "task", label: "Task", sort: task => task.title },
  { key: "state", label: "State", sort: task => STATE_ORDER.indexOf(task.state), first: "asc", facet: "state", width: "4.6rem", narrow: { below: 560, as: "under" } },
  { key: "customer", label: "Customer", sort: task => task.customer, facet: "customer", width: "8.5rem", narrow: { below: 700, as: "under" } },
  { key: "date", label: "Last", sort: lastDate, first: "desc", width: "5.5rem", narrow: { below: 620, as: "under" }, text: task => lastDate(task) ?? "" },
  mismatch("sheet", "∉ sheet", "Time entries of the notes that are missing in the timesheet", notInSheet),
  mismatch("notes", "∉ notes", "Timesheet lines that are missing in the notes", notInNotes),
  { key: "hours", label: "Hours", hint: "Hours to invoice", sort: hours, aggregate: "total", align: "end", width: "3.8rem", format: clock },
];

const list = useFacetedList<Task>({
  items: TASKS,
  id: task => task.id,
  facets,
  columns,
  searchText: task => [task.title, `#${task.ref}`, task.customer, task.project, ...task.entries.map(entry => entry.note)].join("\n"),
  initial: { grouping: ["customer"], sort: { key: "hours", direction: "desc" } },
});
linkState(list);
// `?menu=body` moves the filter builder's list to <body>, as a page does when an ancestor would clip it.
const menuTeleport = readParam("menu") === "body" ? "body" : null;
</script>

<template>
  <section class="example" aria-label="Tasks to invoice">
    <p class="example-about">
      Time to invoice, {{ clock(TASKS.reduce((sum, task) => sum + hours(task), 0)) }} hours over {{ TASKS.length }} tasks. Invented sample data.
      Group headers total the hours and the mismatches of their tasks. Drag the border between two headings to resize the columns.
    </p>
    <FacetedList :list="list" label="Tasks to invoice" noun="task" :menu-teleport="menuTeleport" resizable>
      <template #cell-task="{ item }">
        <span class="vfl-text" :title="item.title">{{ item.title }}</span>
        <span class="ref">#{{ item.ref }}</span>
      </template>
      <template #cell-state="{ item }">
        <span class="state" :class="`state--${item.state.toLowerCase()}`">{{ item.state }}</span>
      </template>
      <template #cell-sheet="{ item }">
        <span v-if="notInSheet(item)" class="mismatch" :title="`${notInSheet(item)} time entries of the notes are missing in the timesheet`">{{ notInSheet(item) }}</span>
      </template>
      <template #cell-notes="{ item }">
        <span v-if="notInNotes(item)" class="mismatch" :title="`${notInNotes(item)} timesheet lines are missing in the notes`">{{ notInNotes(item) }}</span>
      </template>
      <template #detail="{ item }">
        <table v-if="item.entries.length" class="levels">
          <tbody>
            <tr v-for="entry in item.entries" :key="entry.date + entry.note">
              <th>{{ entry.date }}</th>
              <td class="entry-note">{{ entry.note }}</td>
              <td>
                <span v-if="!entry.inSheet" class="mismatch" title="Missing in the timesheet">∉ sheet</span>
                <span v-else-if="!entry.inNotes" class="mismatch" title="Missing in the notes">∉ notes</span>
                <span v-else title="In the notes and in the timesheet">✓</span>
              </td>
              <td>{{ clock(entry.hours) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="hint">No time entry yet.</p>
      </template>
    </FacetedList>
  </section>
</template>
