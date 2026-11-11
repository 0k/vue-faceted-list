/** Invented sample data: tasks with time to invoice, across customers. */

export const TASK_STATES = ["TODO", "WIP", "REVIEW", "DONE"] as const;
export type TaskState = (typeof TASK_STATES)[number];

export interface TimeEntry { date: string; hours: number; note: string; inSheet: boolean; inNotes: boolean }

export interface Task {
  id: string;
  ref: number;
  title: string;
  customer: string;
  project: string;
  state: TaskState;
  entries: TimeEntry[];
}

function entry(date: string, hours: number, note: string, where: "both" | "sheet" | "notes" = "both"): TimeEntry {
  return { date, hours, note, inSheet: where !== "notes", inNotes: where !== "sheet" };
}

export const TASKS: Task[] = [
  { id: "t-1042", ref: 1042, title: "Migrate the booking form to the new API", customer: "Larkspur Hotels", project: "Website", state: "WIP", entries: [
    entry("2026-10-12", 3.5, "Map the old fields"), entry("2026-10-13", 4, "Write the adapter"), entry("2026-10-14", 2.25, "Fix date handling", "notes"),
  ] },
  { id: "t-1047", ref: 1047, title: "Room availability shows yesterday's data", customer: "Larkspur Hotels", project: "Website", state: "DONE", entries: [
    entry("2026-10-09", 1.5, "Reproduce"), entry("2026-10-09", 2, "Cache invalidation"),
  ] },
  { id: "t-1051", ref: 1051, title: "Monthly occupancy report", customer: "Larkspur Hotels", project: "Reporting", state: "TODO", entries: [
    entry("2026-10-20", 0.75, "Scoping call"),
  ] },
  { id: "t-1060", ref: 1060, title: "Export invoices as PDF", customer: "Larkspur Hotels", project: "Reporting", state: "REVIEW", entries: [
    entry("2026-10-21", 5, "Template and fonts"), entry("2026-10-22", 3, "Page breaks"), entry("2026-10-23", 1, "Review fixes", "sheet"),
  ] },
  { id: "t-2210", ref: 2210, title: "Stock sync fails on negative quantities", customer: "Quillfeather Books", project: "Shop", state: "DONE", entries: [
    entry("2026-10-06", 2.5, "Trace the failing rows"), entry("2026-10-07", 1.75, "Guard and test"),
  ] },
  { id: "t-2214", ref: 2214, title: "Gift card balance on the receipt", customer: "Quillfeather Books", project: "Shop", state: "WIP", entries: [
    entry("2026-10-15", 3, "Receipt layout"), entry("2026-10-16", 2, "Balance lookup", "notes"), entry("2026-10-17", 1.5, "Edge cases", "notes"),
  ] },
  { id: "t-2219", ref: 2219, title: "Newsletter signup double opt-in", customer: "Quillfeather Books", project: "Marketing", state: "TODO", entries: [
    entry("2026-10-24", 1, "Read the provider documentation"),
  ] },
  { id: "t-3301", ref: 3301, title: "Sensor dashboard loads in twelve seconds", customer: "Tidewater Farms", project: "Dashboard", state: "WIP", entries: [
    entry("2026-10-05", 4, "Profile the queries"), entry("2026-10-08", 6, "Aggregate table"), entry("2026-10-19", 2.5, "Lazy charts"),
  ] },
  { id: "t-3304", ref: 3304, title: "Irrigation schedule editor", customer: "Tidewater Farms", project: "Dashboard", state: "REVIEW", entries: [
    entry("2026-10-26", 7.5, "Editor and validation"), entry("2026-10-27", 3.25, "Time zones"),
  ] },
  { id: "t-3310", ref: 3310, title: "Alert when a pump stops reporting", customer: "Tidewater Farms", project: "Alerts", state: "TODO", entries: [] },
  { id: "t-3312", ref: 3312, title: "Weekly yield email", customer: "Tidewater Farms", project: "Alerts", state: "DONE", entries: [
    entry("2026-10-02", 2, "Query and template"), entry("2026-10-03", 0.5, "Send test", "sheet"),
  ] },
];
