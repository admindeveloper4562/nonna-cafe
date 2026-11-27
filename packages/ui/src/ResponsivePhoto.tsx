import { useState } from "react";
import type { ResponsiveMediaAsset } from "../../contracts/src";

type Locale = "th" | "en";

type ResponsivePhotoProps = {
  asset?: ResponsiveMediaAsset;
  alt?: string;
  focalPoint?: ResponsiveMediaAsset["focalPoint"];
  locale: Locale;
  className?: string;
  imageClassName?: string;
  sizes?: string;
  priority?: boolean;
  decorative?: boolean;
};

const sourceSet = (asset: ResponsiveMediaAsset, variant: "desktop" | "mobile" | "avif") =>
  asset.derivatives
    .filter((derivative) => derivative.variant === variant)
    .sort((left, right) => left.width - right.width)
    .map((derivative) => `/media/${derivative.key} ${derivative.width}w`)
    .join(", ");

const url = (key: string) => `/media/${key}`;
const focusClass = (point: { x: number; y: number }, prefix = "focal") =>
  `${prefix}-${Math.round(point.x * 100)}-${Math.round(point.y * 100)}`;

export function ResponsivePhoto({
  asset,
  alt: altOverride,
  focalPoint: focalOverride,
  locale,
  className = "",
  imageClassName = "",
  sizes = "100vw",
  priority = false,
  decorative = false,
}: ResponsivePhotoProps) {
  const [failed, setFailed] = useState(false);
  const alt = altOverride ?? asset?.alt[locale] ?? (locale === "th" ? "ภาพจากคลังภาพที่คัดเลือก" : "Selected photo");

  if (!asset || failed) {
    return (
      <div
        className={`responsive-photo__fallback ${className}`}
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : alt}
        aria-hidden={decorative || undefined}
      >
        <span aria-hidden="true">{locale === "th" ? "NONNA · ภาพตัวอย่าง" : "NONNA · Photo preview"}</span>
      </div>
    );
  }

  const desktop = asset.derivatives.filter((item) => item.variant === "desktop").sort((a, b) => a.width - b.width);
  const mobile = asset.derivatives.filter((item) => item.variant === "mobile").sort((a, b) => a.width - b.width);
  const avif = asset.derivatives.filter((item) => item.variant === "avif").sort((a, b) => a.width - b.width);
  const focalPoint = focalOverride ?? asset.focalPoint;
  const fallback = desktop.at(-1) ?? avif.at(-1);
  if (!fallback) {
    return (
      <div className={`responsive-photo__fallback ${className}`} role={decorative ? undefined : "img"} aria-label={decorative ? undefined : alt}>
        <span aria-hidden="true">{locale === "th" ? "NONNA · ภาพตัวอย่าง" : "NONNA · Photo preview"}</span>
      </div>
    );
  }

  return (
    <picture className={`responsive-photo ${className}`} data-asset-id={asset.id}>
      {mobile.length > 0 && (
        <source media="(max-width: 680px)" type="image/webp" srcSet={sourceSet(asset, "mobile")} sizes={sizes} />
      )}
      {avif.length > 0 && <source type="image/avif" srcSet={sourceSet(asset, "avif")} sizes={sizes} />}
      {desktop.length > 0 && <source type="image/webp" srcSet={sourceSet(asset, "desktop")} sizes={sizes} />}
      <img
        className={`responsive-photo__image ${focusClass(focalPoint.desktop)} ${focalPoint.mobile ? focusClass(focalPoint.mobile, "focal-mobile") : ""} ${imageClassName}`.trim()}
        src={url(fallback.key)}
        srcSet={sourceSet(asset, "desktop") || undefined}
        sizes={sizes}
        width={fallback.width}
        height={fallback.height}
        alt={decorative ? "" : alt}
        aria-hidden={decorative || undefined}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onError={() => setFailed(true)}
      />
    </picture>
  );
}
