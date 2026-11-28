import { test as base, expect, type Locator, type Page } from "@playwright/test";

/** Berlin, 21 June 2026 at 10 UT: the Sun some 55 degrees up, so every figure has daylight and shadows. */
export const MOMENT_AND_PLACE = {
    jd: Date.UTC(2026, 5, 21, 10) / 86_400_000 + 2_440_587.5,
    latitude: 52.52,
    longitude: 13.405,
    heightM: 1,
    live: false,
};

/**
 * A page with a fixed moment and place, and what went wrong on it: uncaught exceptions, console errors, and WebGPU's
 * validation messages, which Chrome logs as warnings.
 */
export const test = base.extend<{ problems: string[] }>({
    problems: [
        async ({ page }, use) => {
            const problems: string[] = [];
            page.on("pageerror", (error) => problems.push(`exception: ${error.message}`));
            page.on("response", (response) => {
                if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`);
            });
            page.on("console", (message) => {
                const text = message.text();
                // Failed loads come with their address from the response handler.
                if (text.startsWith("Failed to load resource")) return;
                if (message.type() === "error" || /WebGPU|Invalid|GPUValidationError/.test(text)) {
                    problems.push(`${message.type()}: ${text}`);
                }
            });
            await page.addInitScript((state) => {
                localStorage.setItem("sternwarte:momentAndPlace", JSON.stringify(state));
            }, MOMENT_AND_PLACE);
            await use(problems);
        },
        // Every test gets the fixed moment and place, whether it asks for the problems or not.
        { auto: true },
    ],
});

/** Opens what folds `control` away, as a user would: its figure's options panel, its option group, its combo's list. */
export async function reveal(control: Locator) {
    const panel = control.locator("xpath=ancestor::*[@data-field='optionsPanel' or @data-env='optionsPanel'][1]");
    if ((await panel.count()) && (await panel.evaluate((element) => (element as HTMLElement).hidden))) {
        const frame = control.locator("xpath=ancestor::figure[1]");
        await frame.locator('[data-field="options"], [data-env="options"]').first().click();
    }
    const group = control.locator("xpath=ancestor::details[contains(@class, 'sky-group')][1]");
    if ((await group.count()) && !(await group.evaluate((element) => (element as HTMLDetailsElement).open))) {
        await group.locator(":scope > summary").click();
    }
    const list = control.locator("xpath=ancestor::*[contains(@class, 'combo-list')][1]");
    if ((await list.count()) && !(await list.evaluate((element) => element.matches(":popover-open")))) {
        await list.locator("xpath=preceding-sibling::button[contains(@class, 'combo-button')][1]").click();
    }
}

/** Clicks `control` once whatever folds it away is open. */
export async function press(control: Locator) {
    await reveal(control);
    await control.click();
}

/** Clicks the button of a radio group whose input is hidden behind its label. */
export async function choose(page: Page, name: string, value: string) {
    await press(page.locator(`label:has(input[name="${name}"][value="${value}"])`));
}

export { expect };
