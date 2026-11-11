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

  it("has every custom property documented in the README", () => {
    const properties = [...new Set([...rules.matchAll(/var\(\s*(--vfl-[\w-]+)/g)].map(match => match[1]!))].sort();
    expect(properties.length).toBeGreaterThan(30);
    // Set by the widget itself on its own elements, not by a host.
    const internal = ["--vfl-columns", "--vfl-depth", "--vfl-top-height"];
    expect(properties.filter(name => !internal.includes(name) && !readme.includes(`~${name}~`))).toEqual([]);
  });
});
