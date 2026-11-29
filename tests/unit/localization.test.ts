import { expect, test } from "vitest";
import { copy } from "../../packages/i18n/src";

test("Thai and English shared catalogs expose the same messages", () => {
  expect(Object.keys(copy.th).sort()).toEqual(Object.keys(copy.en).sort());
});
