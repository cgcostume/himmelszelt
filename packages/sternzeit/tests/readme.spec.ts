// The README's examples, run as a user would run them against the package's two entries.
import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

// Node's own module, untyped here: the package has no Node types. Playwright runs from the package's directory.
const fs = "node:fs";
const { readFileSync } = (await import(fs)) as { readFileSync: (path: string, encoding: "utf8") => string };
const readme = readFileSync("README.md", "utf8");
const examples = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
const ENTRIES: Record<string, unknown> = { "@himmelszelt/sternzeit": precise, "@himmelszelt/sternzeit/approx": approx };
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
) => (...values: unknown[]) => Promise<Record<string, unknown>>;

/** An example as a function of the entries it imports, returning every constant it declares. */
function run(example: string) {
    const body = example.replace(/import \{([^}]*)\} from "([^"]+)";/g, (_, names: string, from: string) => {
        if (!(from in ENTRIES)) throw new Error(`the README imports ${from}`);
        return `const {${names}} = entries[${JSON.stringify(from)}];`;
    });
    const declared = [...body.matchAll(/^const (\w+) =/gm)].map((match) => match[1]);
    return new AsyncFunction("entries", `${body}\nreturn { ${declared.join(", ")} };`)(ENTRIES);
}

test("every example of the README runs", async () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
    for (const example of examples) await expect(run(example)).resolves.toBeDefined();
    // The quick start's vector is the unit vector towards the Sun.
    const { toSun } = await run(examples[0] ?? "");
    expect(Math.hypot(...(toSun as number[]))).toBeCloseTo(1, 12);
});
