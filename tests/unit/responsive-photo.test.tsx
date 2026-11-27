// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ResponsivePhoto } from "../../packages/ui/src";
import { mediaManifest } from "../../src/media/manifest";

test("a failed photo request replaces the image with its localized fallback", () => {
  const asset = mediaManifest.assets[0];
  render(<ResponsivePhoto asset={asset} locale="th" />);
  fireEvent.error(screen.getByRole("img", { name: asset.alt.th }));
  expect(screen.getByText("NONNA · ภาพตัวอย่าง")).toBeTruthy();
});
