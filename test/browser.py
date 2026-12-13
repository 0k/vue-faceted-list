"""Real-browser acceptance of the built example site (system Chrome through Playwright).

Serves `site/dist` from an in-process server on a free port, always closed at exit,
under a URL path prefix: the site must work wherever it is mounted.
Checks what jsdom cannot: where things are drawn, what stays visible while scrolling,
what the narrow widths do, and that the page asks nothing from the network.

    python3 test/browser.py             # run the checks in system Chrome
    python3 test/browser.py --webkit    # run them in Playwright's WebKit instead
    python3 test/browser.py --capture   # also (re)write the README images under doc/images/
"""
import functools
import http.server
import pathlib
import sys
import tempfile
import threading
import time

from playwright.sync_api import Page, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / "site" / "dist"
IMAGES = ROOT / "doc" / "images"
CAPTURE = "--capture" in sys.argv
WEBKIT = "--webkit" in sys.argv
TOLERANCE = 1.5  # CSS pixels: sub-pixel layout rounding
PREFIX = "mounted/~under-a-prefix/examples"  # the site is not at the server's root


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):  # noqa: D401 - keep the test output readable
        pass


def near(a: float, b: float, what: str, tolerance: float = TOLERANCE) -> None:
    assert abs(a - b) <= tolerance, f"{what}: {a} is not within {tolerance}px of {b}"


def box(page: Page, selector: str, index: int = 0) -> dict:
    found = page.evaluate(
        """([selector, index]) => {
            const element = document.querySelectorAll(selector)[index];
            if (!element) return null;
            const r = element.getBoundingClientRect();
            return {left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height};
        }""",
        [selector, index],
    )
    assert found is not None, f"no element {selector!r} at index {index}"
    return found


def texts(page: Page, selector: str) -> list:
    return page.eval_on_selector_all(selector, "nodes => nodes.map(node => node.textContent.replace(/\\s+/g, ' ').trim())")


def column_edges(page: Page, row_selector: str, index: int = 0) -> dict:
    """Left and right edge of every cell of one row, by column key."""
    return page.evaluate(
        """([selector, index]) => {
            const row = document.querySelectorAll(selector)[index];
            if (!row) return null;
            const edges = {};
            for (const cell of row.querySelectorAll(':scope > [data-column]')) {
                const r = cell.getBoundingClientRect();
                edges[cell.dataset.column] = [r.left, r.right];
            }
            return edges;
        }""",
        [row_selector, index],
    )


def assert_columns_aligned(page: Page, what: str) -> None:
    """Every cell sits under its heading.  A group header may run across the columns that follow it."""
    heading = column_edges(page, ".vfl-headings")
    assert heading, f"{what}: no headings"
    keys = list(heading)
    main = keys[0]
    for selector in (".vfl-group", ".vfl-item"):
        count = page.locator(selector).count()
        for index in range(count):
            edges = column_edges(page, selector, index)
            where = f"{what}: {selector} #{index}"
            if selector == ".vfl-item":
                assert list(edges) == keys, f"{where} has columns {list(edges)}, headings have {keys}"
            else:
                assert list(edges)[0] == main and list(edges)[1:] == keys[len(keys) - len(edges) + 1:], f"{where} has columns {list(edges)}, headings have {keys}"
            for key, (left, right) in edges.items():
                if key == main:  # indented with the row's depth; a group header ends where its last spanned column ends
                    last = keys[len(keys) - len(edges)]
                    near(right, heading[last][1], f"{where}: right edge of {key}, under {last}")
                else:
                    near(right, heading[key][1], f"{where}: right edge of {key}")
                    near(left, heading[key][0], f"{where}: left edge of {key}")


def open_example(page: Page, base: str, query: str) -> None:
    page.goto(f"{base}/?{query}", wait_until="networkidle")
    page.wait_for_selector(".vfl-item, .vfl-group", timeout=10_000)


def check_layout_order(page: Page, base: str) -> None:
    """Toolbar line (grouping left, filter builder right), pills, headings, rows."""
    open_example(page, base, "example=models")
    listing = box(page, ".vfl")
    grouping = box(page, ".vfl-grouping")
    builder = box(page, ".vfl-filter")
    near(grouping["left"], listing["left"], "grouping control at the left edge")
    near(builder["right"], listing["right"], "filter builder at the right edge")
    assert grouping["top"] < builder["bottom"] and builder["top"] < grouping["bottom"], "grouping and filter builder share one line"
    assert page.locator(".vfl-toolbar [data-sort]").count() == 0, "no sort control on the toolbar"
    pills = box(page, ".vfl-pills")
    headings = box(page, ".vfl-headings")
    first_row = box(page, ".vfl-group")
    assert grouping["bottom"] <= pills["top"] + TOLERANCE, "pills under the toolbar"
    assert pills["bottom"] <= headings["top"] + TOLERANCE, "headings under the pills"
    assert headings["bottom"] <= first_row["top"] + TOLERANCE, "rows under the headings"
    assert texts(page, ".vfl-pill-label") == ["Status: untested, works"]


def check_group_headers(page: Page, base: str) -> None:
    """Fold control, name, rule, Show only, then the group's values under the columns."""
    open_example(page, base, "example=models")
    parts = [box(page, f".vfl-group {selector}") for selector in (".vfl-fold", ".vfl-group-name", ".vfl-rule", ".vfl-show-only")]
    for before, after in zip(parts, parts[1:]):
        assert before["right"] <= after["left"] + TOLERANCE, f"group header parts are out of order: {parts}"
    assert parts[2]["width"] > 20, "the rule fills the room between the name and Show only"
    assert_columns_aligned(page, "models grouped by provider")
    # The group's range is drawn like the rows': a bar on the same scale, then the range text.
    group_bar = box(page, ".vfl-group [data-column=intelligence] .vfl-bar")
    row_bar = box(page, ".vfl-item [data-column=intelligence] .vfl-bar", 1)
    near(group_bar["left"], row_bar["left"], "group bar starts where the rows' bars start")
    near(group_bar["width"], row_bar["width"], "group bar is as wide as the rows' bars")
    assert texts(page, ".vfl-group [data-column=intelligence] .range")[0] == "19–65"
    hint = page.get_attribute(".vfl-group [data-column=intelligence] .medal", "title")
    assert hint and "anthropic: intelligence 19–65 across 4 scored models." in hint and "Gold" in hint, f"group mark hint: {hint!r}"

    # Folding hides the rows and keeps the values; Show only adds a filter and suspends the key.
    rows_before = page.locator(".vfl-item").count()
    page.locator(".vfl-group").first.click()
    assert page.locator(".vfl-item").count() == rows_before - 5, "the first group folded its five rows"
    assert page.get_attribute(".vfl-group", "aria-expanded") == "false"
    assert texts(page, ".vfl-group [data-column=intelligence] .range")[0] == "19–65", "a folded group keeps its values"
    page.locator(".vfl-group .vfl-show-only").first.click()
    assert texts(page, ".vfl-pill-label") == ["Status: untested, works", "Provider: anthropic"]
    provider = page.locator('[data-group-key="provider"]')
    assert provider.get_attribute("aria-pressed") == "true" and "vfl-segment--suspended" in provider.get_attribute("class")
    assert page.evaluate("getComputedStyle(document.querySelector('[data-group-key=provider]')).textDecorationLine") == "line-through"
    assert page.locator(".vfl-group").count() == 0, "a key fixed by a filter forms no level"
    page.locator(".vfl-pill-remove").nth(1).click()
    assert page.locator(".vfl-group").count() == 2, "the level comes back with the filter gone"


def check_header_span(page: Page, base: str) -> None:
    """A group header's rule and Show only run up to the first column that has a group value."""
    open_example(page, base, "example=parts&group=type")
    heading = column_edges(page, ".vfl-headings")
    assert list(heading) == ["source", "prov", "added", "tokens", "size"], f"Provenance and Added by have their columns: {list(heading)}"
    funnel = box(page, ".vfl-group .vfl-show-only")
    near(funnel["right"], heading["added"][1], "Show only ends where the last column without a group value ends")
    assert heading["tokens"][0] - funnel["right"] < 20, "no empty column between Show only and the group's total"
    assert box(page, ".vfl-group .vfl-rule")["width"] > 200, "the rule fills the room up to Show only"
    page.locator(".vfl-group").first.click()
    assert texts(page, '.vfl-item [data-column="prov"]')[:2] == ["Project", "Project"]
    assert texts(page, '.vfl-item [data-column="added"]')[:2] == ["harness", "harness"], "rows say who added them"
    assert_columns_aligned(page, "parts grouped by type")
    # Grouped by a key, that key's column goes: the header then spans one column fewer.
    page.click('[data-group-key="added"]')
    assert list(column_edges(page, ".vfl-headings")) == ["source", "prov", "tokens", "size"]
    assert_columns_aligned(page, "parts grouped by type then added-by")

    # A list whose columns have no group value at all: the header runs across the whole row.
    open_example(page, base, "example=picker")
    rule = box(page, ".vfl-group .vfl-rule")
    cell = box(page, '.vfl-item [data-column="intelligence"]')
    near(rule["right"], cell["right"], "a picker header's rule runs to the end of the row")


def check_merged_singles(page: Page, base: str) -> None:
    """A list that asks for it shows a single-item group as its row, named in full, on one line."""
    open_example(page, base, "example=models&group=provider,family,line")
    assert texts(page, ".vfl-group-name") == ["anthropic", "Claude", "Fable", "openai", "GPT"]
    names = dict(zip(page.eval_on_selector_all(".vfl-item", "rows => rows.map(row => row.dataset.row)"), texts(page, ".vfl-item .name")))
    assert names["anthropic/claude-fable-5-2"] == "5.2", "a row under its line's header shows only the version"
    assert names["anthropic/claude-haiku-5-5"] == "Haiku 5.5", "a line of one model is one row naming the line"
    assert names["openai/gpt-6-luna"] == "Luna 6"
    assert names["github-copilot/claude-sonnet-4.6"] == "Claude Sonnet 4.6"
    lone = page.locator('[data-row="github-copilot/claude-sonnet-4.6"]')
    assert texts(page, '[data-row="github-copilot/claude-sonnet-4.6"] .provider') == ["github-copilot"], "a provider of one model is one row naming the provider"
    assert lone.get_attribute("aria-level") == "1" and page.locator('[data-row="anthropic/claude-haiku-5-5"]').get_attribute("aria-level") == "3"
    # The merged row starts where the header it replaces would have: its tick under the folder icons of that level.
    fold = box(page, '.vfl-group[aria-level="3"] .vfl-fold')
    tick = box(page, '[data-row="anthropic/claude-haiku-5-5"] .vfl-check')
    near(tick["left"], fold["left"], "a merged row is indented like the header it replaces", 6)
    assert_columns_aligned(page, "models with merged single-item groups")


def check_checkbox(page: Page, base: str) -> None:
    """The tick box is drawn by the stylesheet, the same in every engine: never the engine's own white box."""
    open_example(page, base, "example=models")
    style = page.eval_on_selector_all(
        ".vfl-item .vfl-check",
        """boxes => boxes.map(box => { const c = getComputedStyle(box); return {
            checked: box.checked, appearance: c.appearance || c.webkitAppearance, background: c.backgroundColor,
            image: c.backgroundImage !== 'none', width: box.getBoundingClientRect().width, height: box.getBoundingClientRect().height }; })""",
    )
    assert any(box["checked"] for box in style) and any(not box["checked"] for box in style), "the example shows both states"
    for box_style in style:
        assert box_style["appearance"] == "none", f"the engine does not draw the box: {box_style}"
        near(box_style["width"], 16, "tick box width")
        near(box_style["height"], 16, "tick box height")
        if box_style["checked"]:
            assert box_style["background"] == "rgb(74, 144, 226)" and box_style["image"], f"a ticked box is filled with the accent and shows a mark: {box_style}"
        else:
            assert box_style["background"].startswith("rgba(") and not box_style["image"], f"an unticked box is a faint tint, without a mark: {box_style}"


def check_say_once(page: Page, base: str) -> None:
    """Nested groups name themselves without their parent; rows drop what is stated."""
    open_example(page, base, "example=models&group=family,line&sort=intelligence:desc&filters=")
    assert page.locator(".vfl-pill").count() == 0, "an explicit empty filters= means no filter"
    assert texts(page, ".vfl-group-name") == ["Claude", "Fable", "Sonnet", "GPT"], "a line of one model has no header"
    assert texts(page, ".vfl-item .name")[:2] == ["5.2", "5.1"], "rows under a line group show only the version"
    assert page.get_attribute(".vfl-item .name", "title") == "anthropic / Claude Fable 5.2", "the full identity stays as a hint"
    assert [texts(page, f'[data-group-key="{key}"] sup') for key in ("family", "line")] == [["1"], ["2"]], "each key shows its rank"
    assert_columns_aligned(page, "models grouped by family then line")
    # Numeric sort: groups by their best member, a group without a score last, unscored rows last.
    open_example(page, base, "example=models&group=provider&sort=intelligence:desc&filters=")
    assert texts(page, ".vfl-group-name") == ["anthropic", "openai"]
    assert texts(page, ".vfl-item .name")[:5] == ["Claude Fable 5.2", "Claude Opus 5.5", "Claude Sonnet 5.5", "Claude Haiku 5.5", "Claude Fable 5.1"]
    assert page.locator(".vfl-row").last.get_attribute("data-row") == "github-copilot/claude-sonnet-4.6", "a merged row keeps its group's place: unscored, last"


def check_sorting(page: Page, base: str) -> None:
    """Headings are the sort control; the arrow shows key and direction."""
    open_example(page, base, "example=parts&group=&filters=")
    tokens = page.locator('[role=columnheader][data-column="tokens"]')
    assert tokens.get_attribute("aria-sort") == "descending"
    arrow = box(page, '[data-column="tokens"] .vfl-sort-arrow')
    assert arrow["width"] >= 8 and arrow["height"] >= 8, f"the sort arrow is visible: {arrow}"
    assert page.locator(".vfl-sort-arrow").count() == 1
    values = page.eval_on_selector_all('.vfl-item [data-column="tokens"]', "cells => cells.map(cell => Number(cell.textContent.replace(/[^0-9]/g, '')))")
    assert values == sorted(values, reverse=True) and len(values) == 43, "rows are ordered by tokens, largest first"
    page.click('[data-sort="tokens"]')
    assert tokens.get_attribute("aria-sort") == "ascending"
    page.click('[data-sort="source"]')
    assert tokens.get_attribute("aria-sort") == "none"
    assert page.get_attribute('[role=columnheader][data-column="source"]', "aria-sort") == "ascending", "a text column starts ascending"
    assert page.get_attribute('[data-sort="source"]', "title") == "Sorted by Source, ascending. Click to reverse."


def check_shared_scale(page: Page, base: str) -> None:
    """Every bar of a column is drawn on one scale: widths are proportional to the values."""
    open_example(page, base, "example=parts&group=&filters=&sort=tokens:desc")
    bars = page.eval_on_selector_all(
        ".vfl-item",
        """rows => rows.slice(0, 12).map(row => ({
            tokens: Number(row.querySelector('[data-column=tokens]').textContent.replace(/[^0-9]/g, '')),
            track: row.querySelector('.vfl-bar').getBoundingClientRect().width,
            fill: row.querySelector('.vfl-bar-fill').getBoundingClientRect().width,
            hint: row.querySelector('.vfl-bar').title,
        }))""",
    )
    largest = bars[0]
    near(largest["fill"], largest["track"], "the largest row fills its track")
    for bar in bars[1:]:
        near(bar["fill"], bar["track"] * bar["tokens"] / largest["tokens"], f"bar of a {bar['tokens']}-token row", 2.0)
        assert f"{bar['tokens']:,} tokens" in bar["hint"], f"a bar's hint states its exact value: {bar['hint']!r}"
    # Grouped: the scale is the largest displayed top-level group, and rows inside use it too.
    open_example(page, base, "example=parts")
    group = page.eval_on_selector_all(
        ".vfl-group",
        "rows => rows.map(row => ({track: row.querySelector('.vfl-bar').getBoundingClientRect().width, fill: row.querySelector('.vfl-bar-fill').getBoundingClientRect().width}))",
    )
    near(group[0]["fill"], group[0]["track"], "the largest group fills its track")
    near(group[1]["fill"], group[1]["track"] * 10110 / 11740, "the second group is drawn on the first one's scale", 2.0)


def check_row_detail(page: Page, base: str) -> None:
    """A click opens the detail under the row, at the row's own width; one at a time; ticking is separate."""
    open_example(page, base, "example=models&group=family,line&filters=")
    row = page.locator('[data-row="anthropic/claude-fable-5-2"]')
    row.locator(".name").click()
    assert page.locator(".vfl-detail").count() == 1
    detail = box(page, ".vfl-detail")
    geometry = row.evaluate(
        """row => {
            const r = row.getBoundingClientRect();
            return {left: r.left + parseFloat(getComputedStyle(row, '::before').left), right: r.right, bottom: r.bottom};
        }"""
    )
    near(detail["left"], geometry["left"], "the detail starts where the row's own box starts")
    near(detail["right"], geometry["right"], "the detail ends where the row ends")
    near(detail["top"], geometry["bottom"], "the detail is right under its row")
    assert geometry["left"] - box(page, ".vfl")["left"] > 30, "a row two groups deep is indented"
    assert row.get_attribute("aria-expanded") == "true"
    assert texts(page, ".vfl-detail thead th") == ["Reasoning", "Intelligence", "Cost per task", "First answer"]
    assert "Fable" not in " ".join(texts(page, ".vfl-detail")), "the detail does not repeat the row's name"

    page.locator('[data-row="openai/gpt-6-luna"] .name').click()
    assert page.locator(".vfl-detail").count() == 1, "opening another row closes the first"
    assert row.get_attribute("aria-expanded") == "false"
    tick = page.locator('[data-row="openai/gpt-6-astra"] .vfl-check')
    assert tick.is_checked()
    tick.click()
    assert not tick.is_checked(), "the checkbox alone unticks"
    assert page.locator('[data-row="openai/gpt-6-luna"]').get_attribute("aria-expanded") == "true", "ticking does not open or close a row"
    assert texts(page, ".example-about")[0].startswith("7 of 10 models enabled")
    assert texts(page, ".vfl-group .count") == ["4/6", "1/2", "1/2", "3/4"], "the group count follows the tick"


def check_sticky_headings(page: Page, base: str) -> None:
    """The headings stay visible while the list scrolls."""
    open_example(page, base, "example=parts&group=&filters=")
    port = box(page, "[data-scrollport]")
    page.eval_on_selector("[data-scrollport]", "port => { port.scrollTop = port.scrollHeight; }")
    page.wait_for_function("document.querySelector('[data-scrollport]').scrollTop > 200")
    headings = box(page, ".vfl-headings")
    near(headings["top"], port["top"], "the headings stick to the top of the scrolling frame")
    last_row = box(page, ".vfl-item", page.locator(".vfl-item").count() - 1)
    assert last_row["bottom"] <= port["bottom"] + TOLERANCE, "the list scrolled to its last row"
    covered = page.evaluate(
        """() => {
            const h = document.querySelector('.vfl-headings').getBoundingClientRect();
            const top = document.elementFromPoint(h.left + 40, h.top + h.height / 2);
            return top !== null && top.closest('.vfl-headings') !== null;
        }"""
    )
    assert covered, "rows scroll under the headings, not over them"
    background = page.evaluate("getComputedStyle(document.querySelector('.vfl-headings')).backgroundColor")
    assert background == "rgb(22, 22, 22)", f"the headings have the frame's opaque background, got {background}"
    assert_columns_aligned(page, "parts scrolled to the end")


def check_filter_builder(page: Page, base: str) -> None:
    """The builder lists kinds, then values with counts; its list is drawn above the rows."""
    open_example(page, base, "example=parts")
    page.click(".vfl-filter-add")
    assert texts(page, ".vfl-menu-label") == ["Text contains…", "Type", "Provenance", "Added by"]
    assert page.evaluate("document.activeElement.classList.contains('vfl-filter-input')"), "the builder's field takes the focus"
    field = box(page, ".vfl-filter-field")
    menu = box(page, ".vfl-menu")
    near(menu["top"], field["bottom"], "the list hangs from the field")
    near(menu["right"], field["right"], "the list is aligned on the field's right edge")
    on_top = page.evaluate(
        """() => [...document.querySelectorAll('.vfl-menu-option')].every(option => {
            const r = option.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return hit !== null && option.contains(hit);
        })"""
    )
    assert on_top, "every choice is drawn above the rows and can be clicked"
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    counts = page.eval_on_selector_all(".vfl-menu-option", "options => options.map(option => [option.querySelector('.vfl-menu-label').textContent, Number(option.querySelector('.vfl-menu-count').textContent)])")
    assert counts[0] == ["Tool definitions", 16] and counts[1] == ["Skills", 13], f"values with their item counts, most frequent first: {counts}"
    page.keyboard.type("ski")
    assert texts(page, ".vfl-menu-label") == ["Skills"]
    page.keyboard.press("Enter")
    assert texts(page, ".vfl-pill-label") == ["Type: Skills"]
    assert page.locator(".vfl-menu").count() == 0
    assert texts(page, ".vfl-group-name") == ["Catalog", "User", "Project", "Built-in", "Wrapper"], "Type is fixed: only Provenance forms a level"

    # Text: typed, then Enter.  Filters combine with AND; an empty result says so.
    page.click(".vfl-filter-add")
    page.keyboard.press("Enter")
    page.keyboard.type("pdf")
    page.keyboard.press("Enter")
    assert texts(page, ".vfl-pill-label") == ["Type: Skills", "Text: pdf"]
    page.locator(".vfl-group").first.click()
    assert texts(page, ".vfl-item .path-base") == ["SKILL.md"]
    page.locator(".vfl-pill-edit").nth(1).click()
    assert page.input_value(".vfl-filter-input") == "pdf", "editing a text pill puts its text back in the field"
    page.keyboard.type("-nothing")
    page.keyboard.press("Enter")
    assert texts(page, ".vfl-empty") == ["No part matches the filters."]
    page.keyboard.press("Escape")
    page.locator(".vfl-pill-remove").first.click()
    page.locator(".vfl-pill-remove").first.click()
    assert page.locator(".vfl-pills").count() == 0 and page.locator(".vfl-group").count() == 8

    # Moved to <body> (a page whose ancestors would clip it): same place, fixed.
    open_example(page, base, "example=tasks&menu=body")
    page.click(".vfl-filter-add")
    assert page.evaluate("document.querySelector('.vfl-menu').parentElement === document.body")
    field = box(page, ".vfl-filter-field")
    menu = box(page, ".vfl-menu")
    near(menu["top"], field["bottom"], "the moved list hangs from the field")
    near(menu["right"], field["right"], "the moved list is aligned on the field's right edge")
    page.click(".vfl-menu-option >> text=Customer")
    page.click(".vfl-menu-option >> text=Tidewater Farms")
    assert texts(page, ".vfl-pill-label") == ["Customer: Tidewater Farms"]
    page.click(".vfl-filter-add")
    assert page.locator(".vfl-menu").count() == 1
    page.click("h1")
    assert page.locator(".vfl-menu").count() == 0, "a press outside closes the builder"


def check_narrow(page: Page, base: str) -> None:
    """Narrow lists: columns move under the first one or go compact; headings stay; sorting stays reachable."""
    open_example(page, base, "example=tasks&width=phone&group=&filters=")
    port = page.evaluate("(() => { const p = document.querySelector('[data-scrollport]'); return [p.scrollWidth, p.clientWidth]; })()")
    assert port[0] <= port[1], f"no sideways overflow in a 360px frame: {port}"
    headings = column_edges(page, ".vfl-headings")
    assert list(headings) == ["task", "sheet", "notes", "hours"], f"state, customer and date left their columns: {list(headings)}"
    assert texts(page, '[role=columnheader][data-column="task"] [data-sort]') == ["Task", "State", "Customer", "Last"], "their headings moved into the first heading"
    under = texts(page, '[data-row="t-3301"] .vfl-under-item')
    assert under == ["WIP", "Tidewater Farms", "2026-10-19"], f"the moved values sit under the first column: {under}"
    main = box(page, '[data-row="t-3301"] .vfl-main')
    below = box(page, '[data-row="t-3301"] .vfl-under')
    assert below["top"] >= main["bottom"] - TOLERANCE, "moved values are on a line under the main one"
    page.click('[data-sort="customer"]')
    assert texts(page, ".vfl-item .vfl-under-item:nth-child(2)")[:2] == ["Larkspur Hotels", "Larkspur Hotels"], "sorting by a moved column works"
    assert_columns_aligned(page, "tasks in a phone-wide frame")

    open_example(page, base, "example=models&width=phone")
    assert texts(page, "[role=columnheader]") == ["Model", "IQ", "$", "s", "Status"], "compact columns keep a short heading"
    assert page.locator(".vfl-item .range").count() == 0 and page.locator(".vfl-item .vfl-bar").count() == 0, "compact cells keep only their mark"
    assert page.get_attribute(".vfl-item .medal", "title"), "a compact mark carries a hint with the exact value"
    assert_columns_aligned(page, "models in a phone-wide frame")
    page.click('[data-sort="intelligence"]')
    assert page.get_attribute('[role=columnheader][data-column="intelligence"]', "aria-sort") == "descending"
    # The frame is measured, not the window: widening it restores the full columns without a reload.
    page.click('[data-width="full"]')
    page.wait_for_selector(".vfl-item .range")
    assert texts(page, "[role=columnheader]") == ["Model", "Intelligence", "Price", "Speed", "Status"]
    assert_columns_aligned(page, "models back at full width")


def check_resizing(page: Page, base: str) -> None:
    """A dragged border follows the pointer: the left column gains what the right one gives; the view keeps it."""
    open_example(page, base, "example=tasks&group=&filters=")
    assert page.locator(".vfl-resize").count() == page.locator(".vfl-heading").count() - 1
    before = column_edges(page, ".vfl-headings")
    sort_before = page.get_attribute('[role=columnheader][data-column="customer"]', "aria-sort")
    handle = box(page, '.vfl-resize[data-resize="customer"]')
    x, y = handle["left"] + handle["width"] / 2, handle["top"] + handle["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 20, y)
    page.mouse.move(x + 40, y)
    page.mouse.up()
    after = column_edges(page, ".vfl-headings")
    near(after["customer"][1] - after["customer"][0], before["customer"][1] - before["customer"][0] + 40, "the dragged column grew with the pointer")
    near(after["date"][1] - after["date"][0], before["date"][1] - before["date"][0] - 40, "its right neighbour gave the same width")
    for key in ("task", "state", "sheet", "notes", "hours"):
        near(after[key][0], before[key][0], f"{key} did not move")
    assert page.get_attribute('[role=columnheader][data-column="customer"]', "aria-sort") == sort_before, "a drag does not sort"
    assert_columns_aligned(page, "after a resize")
    assert "widths=" in page.url, f"the widths are in the view's state: {page.url}"
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".vfl-item")
    kept = column_edges(page, ".vfl-headings")
    near(kept["customer"][1] - kept["customer"][0], after["customer"][1] - after["customer"][0], "the width survives a reload")
    page.dblclick('.vfl-resize[data-resize="customer"]')
    reset = column_edges(page, ".vfl-headings")
    near(reset["customer"][1] - reset["customer"][0], before["customer"][1] - before["customer"][0], "a double click restores the declared width")
    page.focus('.vfl-resize[data-resize="state"]')
    page.keyboard.press("ArrowRight")
    keyed = column_edges(page, ".vfl-headings")
    near(keyed["state"][1] - keyed["state"][0], reset["state"][1] - reset["state"][0] + 8, "Right moves a focused border by 8 pixels")


def check_keyboard(page: Page, base: str) -> None:
    """Up and Down move between rows; Left and Right fold; a picker's headers are skipped."""
    open_example(page, base, "example=tasks")
    page.locator(".vfl-group").first.focus()
    page.keyboard.press("ArrowDown")
    assert page.evaluate("document.activeElement.dataset.row") == "t-3301"
    page.keyboard.press("Enter")
    assert page.locator(".vfl-detail").count() == 1 and page.evaluate("document.activeElement.getAttribute('aria-expanded')") == "true"
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowLeft")
    assert page.evaluate("document.activeElement.getAttribute('aria-expanded')") == "false", "Left folds the focused group"
    page.keyboard.press("ArrowDown")
    assert page.evaluate("document.activeElement.classList.contains('vfl-group')"), "Down goes to the next header when the group is folded"
    ring = page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    assert ring == "solid", f"the focused row shows a focus ring, got {ring!r}"

    open_example(page, base, "example=picker")
    assert page.locator(".vfl-group button").count() == 0, "a picker's headers have no control"
    assert page.get_attribute(".vfl-table", "role") == "listbox"
    field = page.locator("[data-picker-field]")
    field.click()
    page.keyboard.press("ArrowDown")
    active = page.locator(".vfl-row--active")
    assert active.get_attribute("data-row") == "anthropic/claude-fable-5-1", "the first Down highlights the first model, not a header"
    assert field.get_attribute("aria-activedescendant") == active.get_attribute("id")
    for _ in range(5):
        page.keyboard.press("ArrowDown")
    assert page.locator(".vfl-row--active").get_attribute("data-row") == "github-copilot/claude-sonnet-4.6", "Down skips the header between two groups"
    page.keyboard.type("terra")
    page.wait_for_selector('.vfl-row--active[data-row="openai/gpt-6.1-terra"]')  # filtering highlights the first match
    assert page.locator(".vfl-item").count() == 1
    assert texts(page, ".vfl-group-name") == ["openai · GPT"], "groups without a match are gone"
    page.keyboard.press("Enter")
    assert texts(page, "[data-chosen]") == ["openai/gpt-6.1-terra"]
    assert page.evaluate("document.activeElement.hasAttribute('data-picker-field')"), "the field keeps the focus throughout"


def check_reveal(page: Page, base: str) -> None:
    """Revealing an item clears the filters, unfolds the way to it, opens it and scrolls to it."""
    open_example(page, base, "example=parts&filters=type:Skills")
    page.click('[data-segment="tool:task"]')
    page.wait_for_selector('[data-row="tool:task"]')
    assert page.locator(".vfl-pill").count() == 0
    assert page.get_attribute('[data-row="tool:task"]', "aria-expanded") == "true"
    assert '"name": "task"' in texts(page, ".vfl-detail")[0]
    unfolded = page.eval_on_selector_all('.vfl-group[aria-expanded="true"]', "groups => groups.map(group => group.querySelector('.vfl-group-name').textContent)")
    assert unfolded == ["Tool definitions", "plugin orchestrator"], f"only the way to the part is unfolded: {unfolded}"
    port = box(page, "[data-scrollport]")
    deadline = time.monotonic() + 3
    while True:  # smooth scrolling: poll until the row is inside the frame
        row = box(page, '[data-row="tool:task"]')
        if row["top"] >= port["top"] and row["bottom"] <= port["bottom"]:
            break
        assert time.monotonic() < deadline, f"the revealed row never scrolled into the frame: {row} in {port}"
        time.sleep(0.05)


def check_theme_and_links(page: Page, base: str) -> None:
    """A host themes the widget through --vfl-* properties; the options are query parameters."""
    open_example(page, base, "example=tasks&theme=paper")
    assert page.evaluate("getComputedStyle(document.querySelector('.vfl-headings')).backgroundColor") == "rgb(251, 246, 234)"
    assert page.evaluate("getComputedStyle(document.querySelector('.vfl-sort-arrow')).color") == "rgb(154, 91, 19)"
    page.click('[data-sort="task"]')
    page.click('[data-group-key="state"]')
    assert "group=customer%2Cstate" in page.url and "sort=task%3Aasc" in page.url, f"the view is in the address: {page.url}"
    assert texts(page, ".vfl-group-name")[:5] == ["Larkspur Hotels", "TODO", "WIP", "REVIEW", "DONE"], "under a text sort, states keep their own order, not the alphabet"
    page.reload(wait_until="networkidle")
    assert texts(page, ".vfl-group-name")[:5] == ["Larkspur Hotels", "TODO", "WIP", "REVIEW", "DONE"], "a reload restores the linked view"
    page.click('[data-example="models"]')
    page.wait_for_selector('[data-group-key="provider"][aria-pressed="true"]')
    assert "group=" not in page.url, "another example starts from its own defaults"
    assert f"/{PREFIX}/" in page.url, f"changing the view keeps the page under its path prefix: {page.url}"
    options = box(page, ".options")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    near(box(page, ".options")["top"], options["top"], "the options bar stays in place while the page scrolls")


def capture(page: Page, base: str) -> None:
    """Rewrites the README images: each example whole, its frame grown to its content."""
    IMAGES.mkdir(parents=True, exist_ok=True)
    page.set_viewport_size({"width": 1000, "height": 1400})

    def shot(query: str, name: str, *clicks: str) -> None:
        open_example(page, base, query)
        page.add_style_tag(content=".frame { height: auto !important; min-height: 0 !important; overflow: visible !important; }")
        for selector in clicks:
            page.locator(selector).first.click()
        page.mouse.move(0, 0)
        page.locator(".frame").screenshot(path=str(IMAGES / name))

    shot("example=models&group=provider,line&sort=intelligence:desc", "models.png", '[data-row="anthropic/claude-fable-5-2"] .name')
    shot("example=parts", "prompt-parts.png", ".vfl-group", ".vfl-group >> nth=1")
    shot("example=tasks&theme=paper&width=phone", "tasks-narrow.png", '[data-row="t-3301"] .vfl-text')
    print(f"captured README images in {IMAGES.relative_to(ROOT)}/")


CHECKS = [
    check_layout_order, check_group_headers, check_header_span, check_merged_singles, check_checkbox, check_say_once, check_sorting, check_shared_scale, check_row_detail,
    check_sticky_headings, check_filter_builder, check_narrow, check_resizing, check_keyboard, check_reveal, check_theme_and_links,
]


def run() -> None:
    assert (SITE / "index.html").is_file(), "build the site first: npm run site:build"
    webroot = tempfile.TemporaryDirectory(prefix="vue-faceted-list-site-")
    mount = pathlib.Path(webroot.name) / PREFIX
    mount.parent.mkdir(parents=True)
    mount.symlink_to(SITE, target_is_directory=True)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=webroot.name))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}/{PREFIX}"
    started = time.monotonic()
    try:
        with sync_playwright() as playwright:
            browser = playwright.webkit.launch() if WEBKIT else playwright.chromium.launch(channel="chrome", headless=True)
            try:
                page = browser.new_page(viewport={"width": 1100, "height": 900})
                errors, requests = [], []
                page.on("console", lambda message: errors.append(message.text) if message.type in ("error", "warning") else None)
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.on("request", lambda request: requests.append(request.url))
                for check in CHECKS:
                    check(page, base)
                    assert not errors, f"{check.__name__}: console errors or warnings: {errors}"
                    print(f"ok   {check.__name__}")
                foreign = [url for url in requests if not url.startswith(base) and not url.startswith("data:")]
                assert not foreign, f"the page asked the network for: {foreign}"
                if CAPTURE:
                    capture(page, base)
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        webroot.cleanup()
    engine = "WebKit" if WEBKIT else "real Chrome"
    print(f"PASS browser: {len(CHECKS)} checks on the built site, served under a path prefix, in {engine}; "
          f"no console error, no outside request; {time.monotonic() - started:.1f} s")


if __name__ == "__main__":
    run()
