import rawManifest from "./public-manifest.json";
import type { ResponsiveMediaAsset } from "../../packages/contracts/src";

export const publicMediaAssets = rawManifest.assets as ResponsiveMediaAsset[];
