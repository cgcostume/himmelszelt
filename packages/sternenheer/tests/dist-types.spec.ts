import { expect, test } from "@playwright/test";
import { distTypeErrors } from "../../../scripts/dist-types.mjs";

test("a strict consumer of every entry in dist typechecks, WGSL exports typed string", () => {
    expect(distTypeErrors(test.info().file)).toEqual([]);
});
