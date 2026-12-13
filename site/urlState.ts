import { watch } from "vue";
import type { FacetedListModel, FilterInput, ListState, Sort } from "@0k/vue-faceted-list";

/** One query parameter of the page's own address. */
export function readParam(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

/** Sets (string) or removes (null) query parameters, without leaving the page or its path prefix. */
export function writeParams(values: Record<string, string | null>): void {
  const params = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(values)) {
    if (value === null) params.delete(name);
    else params.set(name, value);
  }
  const query = params.toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

/** `type:Files|Tools;text:md`: kinds separated by `;`, values by `|`, each part URI-encoded. */
function encodeFilters(filters: ListState["filters"]): string {
  return filters.map(filter => `${encodeURIComponent(filter.kind)}:${filter.values.map(encodeURIComponent).join("|")}`).join(";");
}
function decodeFilters(text: string): FilterInput[] {
  return text.split(";").filter(Boolean).map(part => {
    const colon = part.indexOf(":");
    return { kind: decodeURIComponent(part.slice(0, colon)), values: part.slice(colon + 1).split("|").filter(Boolean).map(decodeURIComponent) };
  });
}
function decodeSort(text: string): Sort | null {
  const [key, direction] = text.split(":");
  return key && (direction === "asc" || direction === "desc") ? { key, direction } : null;
}

/** `state:96,customer:170`: column widths in pixels. */
function encodeWidths(widths: ListState["widths"]): string {
  return Object.entries(widths).map(([key, width]) => `${encodeURIComponent(key)}:${width}`).join(",");
}
function decodeWidths(text: string): Record<string, number> {
  return Object.fromEntries(text.split(",").filter(Boolean).map(part => {
    const colon = part.lastIndexOf(":");
    return [decodeURIComponent(part.slice(0, colon)), Number(part.slice(colon + 1))];
  }));
}

export const STATE_PARAMS = ["group", "filters", "sort", "widths"] as const;

/**
 * Keeps a list's grouping, filters, sort and column widths in the page address, so a view can be
 * linked.  A parameter present in the address wins over the example's defaults, even when empty.
 */
export function linkState<T>(list: FacetedListModel<T>): void {
  const group = readParam("group");
  const filters = readParam("filters");
  const sort = readParam("sort");
  const widths = readParam("widths");
  list.setState({
    ...(group === null ? {} : { grouping: group.split(",").filter(Boolean) }),
    ...(filters === null ? {} : { filters: decodeFilters(filters) }),
    ...(sort === null ? {} : { sort: decodeSort(sort) }),
    ...(widths === null ? {} : { widths: decodeWidths(widths) }),
  });
  watch(list.state, state => writeParams({
    group: state.grouping.join(","),
    filters: encodeFilters(state.filters),
    sort: state.sort ? `${state.sort.key}:${state.sort.direction}` : "",
    widths: Object.keys(state.widths).length ? encodeWidths(state.widths) : null,
  }));
}
