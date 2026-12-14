import { expect, press, test } from "./fixtures.js";

const ev = async (page: import("@playwright/test").Page) =>
    Number(await page.locator('#moon [data-field="ev"]').textContent());

test("the Moon figure renders without WebGPU errors and reports the Moon", async ({ page, problems }) => {
    await page.goto("nachtgestirn/");
    await page.locator("#moon").scrollIntoViewIfNeeded();
    await page.waitForTimeout(4000);
    await expect(page.locator('#moon [data-field="moon"]')).toContainText("% lit");
    for (const name of ["earthshine", "eclipse", "night"]) await press(page.locator(`#moon [data-field="${name}"]`));
    await page.waitForTimeout(1000);
    expect(problems).toEqual([]);
});

test("the meter exposes a full Moon by looney 11 and a day Moon for the sky", async ({ page, problems }) => {
    // Full Moon over Berlin, 60° up at night: its lit surface a stop over mid gray, through 83 % air.
    await page.goto("nachtgestirn/?date=2026-11-24T22:00Z&lat=52.52&lon=13.405&h=1");
    await page.locator("#moon").scrollIntoViewIfNeeded();
    await expect.poll(() => ev(page), { timeout: 10_000 }).toBeGreaterThan(13.3);
    expect(await ev(page)).toBeLessThan(14.3);
    // A crescent at noon, 23 % lit: the blue sky around it is brighter and sets the exposure.
    await page.goto("nachtgestirn/?date=2026-11-04T11:00Z&lat=52.52&lon=13.405&h=1");
    await page.locator("#moon").scrollIntoViewIfNeeded();
    await expect.poll(() => ev(page), { timeout: 10_000 }).toBeGreaterThan(14);
    expect(problems).toEqual([]);
});

test("the Moon figure's maps follow the disc's size", async ({ page, problems }) => {
    const maps: string[] = [];
    page.on("request", (request) => {
        const name = /moon-(color|height)-[^/?]+/.exec(request.url())?.[0];
        if (name) maps.push(name);
    });
    // Straight to the figure: the globe at the top of the page needs the 4K maps for its own disc, and they are shared.
    await page.goto("nachtgestirn/#moon");
    const canvas = page.locator('#moon [data-field="canvas"]');
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    expect(maps).toContain("moon-color-1k.webp");
    expect(maps.some((name) => /-(2k|4k)\./.test(name))).toBe(false);
    // Zoomed in all the way, the disc some 500 pixels wide in this view, the 2K maps.
    await canvas.hover();
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -400);
    await expect.poll(() => maps.includes("moon-color-2k.webp"), { timeout: 10_000 }).toBe(true);
    expect(problems).toEqual([]);
});

test("sternzeit's Moon view, textured, draws behind its overlay, from the place too", async ({ page, problems }) => {
    await page.goto("sternzeit/?date=2026-11-12T16:00Z&lat=52.52&lon=13.405&h=1");
    const figure = page.locator("#moon-view");
    await figure.scrollIntoViewIfNeeded();
    await figure.locator('[data-field="textured"]').click();
    await expect(figure.locator(".moon-view")).toHaveClass(/textured/, { timeout: 10_000 });
    await expect(figure.locator(".moon-panel > canvas")).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(figure.locator(".moon-panel > svg .moon-grid").first()).toBeAttached();
    // The overlay leaves the disc to the canvas.
    await expect(figure.locator(".moon-panel > svg .moon-day")).toHaveCount(0);
    await figure.locator('[data-parallax-from="place"]').click();
    await figure.locator('[data-field="annotations"]').click();
    await expect(figure.locator(".moon-panel > svg .moon-grid").first()).toBeHidden();
    await page.waitForTimeout(1500);
    expect(problems).toEqual([]);
});

test("the photo figure's split names the side each shows: the photograph left of the line, nachtgestirn right", async ({
    page,
    problems,
}) => {
    await page.goto("nachtgestirn/#photo");
    const figure = page.locator("#photo");
    await figure.scrollIntoViewIfNeeded();
    await expect
        .poll(() => figure.locator("canvas").evaluate((c) => c.style.clipPath), { timeout: 20_000 })
        .toContain("inset");
    // The canvas, nachtgestirn's Moon, shows right of the inset its clip cuts off on the left.
    const line = await figure.locator("canvas").evaluate((c) => {
        const inset = Number(/inset\(0(?:px)? 0(?:px)? 0(?:px)? ([\d.]+)px\)/.exec(c.style.clipPath)?.[1]);
        return c.getBoundingClientRect().left + inset;
    });
    const ends = figure.locator(".split-ends > span");
    const [left, right] = [await ends.nth(0).boundingBox(), await ends.nth(1).boundingBox()];
    expect((left?.x ?? 0) + (left?.width ?? 0)).toBeLessThan(line);
    expect(right?.x ?? 0).toBeGreaterThan(line);
    await expect(ends.nth(0)).toHaveText("photograph");
    await expect(ends.nth(1)).toHaveText("nachtgestirn");
    expect(problems).toEqual([]);
});
