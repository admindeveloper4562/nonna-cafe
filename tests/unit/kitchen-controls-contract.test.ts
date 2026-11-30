import { describe, expect, it } from "vitest";
import {
  KitchenItemAvailabilityInputSchema,
  KitchenStationOperationsSchema,
  KitchenStationPauseInputSchema,
} from "../../packages/contracts/src";

describe("preparation station operational controls", () => {
  it("accepts revisioned synthetic controls and separate operational item availability", () => {
    expect(KitchenStationOperationsSchema.parse({
      station: "food",
      paused: true,
      revision: 2,
      items: [{ id: "item-sample-thai-dish", name: "ตัวอย่างจานอาหารไทย", publishedSoldOut: false, soldOut: true, revision: 1 }],
      synthetic: true,
    }).items[0]?.soldOut).toBe(true);
  });

  it("requires nonnegative expected revisions and rejects unrelated fields", () => {
    expect(KitchenStationPauseInputSchema.safeParse({ expectedRevision: -1, paused: true }).success).toBe(false);
    expect(KitchenStationPauseInputSchema.safeParse({ expectedRevision: 0, paused: true, menuRevision: 9 }).success).toBe(false);
    expect(KitchenItemAvailabilityInputSchema.safeParse({ expectedRevision: 0, soldOut: true }).success).toBe(true);
    expect(KitchenItemAvailabilityInputSchema.safeParse({ expectedRevision: 0, soldOut: true, publishedRevision: 4 }).success).toBe(false);
  });
});
