import { z } from "zod";

const FocalPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

const DerivativeSchema = z.object({
  variant: z.enum(["desktop", "mobile", "avif"]),
  sourcePath: z.string().regex(/^web(?:-avif)?\/[\w./-]+$/),
  key: z.string().regex(/^v\d+\.\d+\.\d+\/NONNA-(?:FB|IG)-\d+\/(?:desktop|mobile|avif)\/[\w.-]+$/),
  format: z.enum(["webp", "avif"]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export const MediaAssetSchema = z.object({
  id: z.string().regex(/^(?:FB|IG)-\d+$/),
  sourceAssetId: z.string().regex(/^NONNA-(?:FB|IG)-\d+$/),
  category: z.string().min(1),
  tags: z.array(z.string().min(1)),
  rightsRestrictions: z.string().nullable(),
  publicationDateStatus: z.string().nullable(),
  placement: z.string().min(1),
  alt: z.object({ th: z.string().min(1), en: z.string().min(1) }),
  source: z.object({
    platform: z.enum(["Facebook", "Instagram"]),
    postUrl: z.string().url(),
    originalFilename: z.string().min(1),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  reviews: z.object({
    commercialUse: z.string().min(1),
    venue: z.string().min(1),
    people: z.string().min(1),
    watermark: z.string().min(1),
  }),
  focalPoint: z.object({
    desktop: FocalPointSchema,
    mobile: FocalPointSchema.nullable(),
  }),
  derivatives: z.array(DerivativeSchema).min(1),
});

export const MediaManifestSchema = z.object({
  schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  archiveVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  archiveName: z.string().min(1),
  archiveSha256: z.string().regex(/^[a-f0-9]{64}$/),
  collectionSelectedCount: z.number().int().positive(),
  rightsDecision: z.string().min(1),
  assets: z.array(MediaAssetSchema).min(1),
});

export type MediaAsset = z.infer<typeof MediaAssetSchema>;
export type MediaDerivative = z.infer<typeof DerivativeSchema>;
export type MediaManifest = z.infer<typeof MediaManifestSchema>;
export type ResponsiveMediaAsset = Pick<MediaAsset, "id" | "alt" | "focalPoint"> & {
  derivatives: Array<Pick<MediaDerivative, "variant" | "key" | "width" | "height">>;
};
