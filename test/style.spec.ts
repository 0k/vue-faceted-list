// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
// Without comments, and without the contents of url(…): an inline image is not a rule.
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\("[^"]*"\)/g, "url()");
const readme = readFileSync(new URL("../README.org", import.meta.url), "utf8");

describe("stylesheet", () => {
  it("runs on Chromium 91: no color-mix(), container query, :has(), nesting or dynamic viewport unit", () => {
    expect(rules).not.toMatch(/color-mix\s*\(/);
    expect(rules).not.toMatch(/@container\b/);
    expect(rules).not.toMatch(/:has\s*\(/);
    expect(rules).not.toMatch(/light-dark\s*\(/);
    expect(rules).not.toMatch(/\d[dsl]v[hw]\b/);
    expect(rules).not.toMatch(/subgrid/);
    expect(rules).not.toMatch(/^\s*&/m);
  });

  it("names every class and every custom property with the package's own prefix", () => {
    const classes = [...rules.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map(match => match[1]!).filter(name => !/^\d/.test(name));
    expect(classes.filter(name => !name.startsWith("vfl"))).toEqual([]);
    // A custom property is read with var(--name, …); `--` inside a class name is a modifier, not a property.
    const properties = [...rules.matchAll(/var\(\s*(--[\w-]+)/g)].map(match => match[1]!);
    expect(properties.length).toBeGreaterThan(0);
    expect(properties.filter(name => !name.startsWith("--vfl-"))).toEqual([]);
  });

  it("frames no box with a border: boxes are told apart by their background", () => {
    expect(rules).not.toMatch(/border(-(top|right|bottom|left))?\s*:\s*[^;]*\b(solid|dashed|dotted)\b/);
  });

  it("defines no custom property itself, so a host sets them on any ancestor", () => {
    expect(rules).not.toMatch(/(^|[;{\s])--vfl-[\w-]+\s*:/);
  });

  it("gives group headers and column headings their own heights, the row height by default", () => {
    expect(rules).toMatch(/\.vfl-group\s*\{[^}]*min-height:\s*var\(--vfl-group-height,\s*var\(--vfl-row-height,\s*1\.75rem\)\)/);
    expect(rules).toMatch(/\.vfl-headings\s*\{[^}]*min-height:\s*var\(--vfl-headings-height,\s*var\(--vfl-row-height,\s*1\.75rem\)\)/);
  });

  it("widens the touch area of the toolbar, pill, heading and group-header controls without drawing them larger", () => {
    const area = /\.vfl-toolbar button::after,\s*\.vfl-pills button::after,\s*\.vfl-headings button::after\s*\{([^}]*)\}/.exec(rules)?.[1] ?? "";
    expect(area).toMatch(/width:\s*max\(100%,\s*var\(--vfl-touch-target,\s*0px\)\)/);
    expect(area).toMatch(/height:\s*max\(100%,\s*var\(--vfl-touch-target,\s*0px\)\)/);
    expect(area).not.toMatch(/background|box-shadow/);
    // A group header is a row among rows: its controls' area never reaches into the next header.
    const group = /\.vfl-group button::after\s*\{([^}]*)\}/.exec(rules)?.[1] ?? "";
    expect(group).toMatch(/height:\s*100%/);
    expect(group).toMatch(/width:\s*max\(100%,\s*var\(--vfl-touch-target,\s*0px\)\)/);
    // The builder's list stacks its options: overlapping areas would take a tap to the next one.
    expect(rules).toMatch(/\.vfl-menu button::after\s*\{[^}]*content:\s*none/);
  });

  it("has every custom property documented in the README", () => {
    const properties = [...new Set([...rules.matchAll(/var\(\s*(--vfl-[\w-]+)/g)].map(match => match[1]!))].sort();
    expect(properties.length).toBeGreaterThan(30);
    // Set by the widget itself on its own elements, not by a host.
    const internal = ["--vfl-columns", "--vfl-depth", "--vfl-top-height"];
    expect(properties.filter(name => !internal.includes(name) && !readme.includes(`~${name}~`))).toEqual([]);
  });
});
