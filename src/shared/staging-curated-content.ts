import { z } from "zod";

export const CuratedPageSlugSchema = z.enum(["home", "our-story", "visit", "contact", "gallery"]);
export type CuratedPageSlug = z.infer<typeof CuratedPageSlugSchema>;
export const CuratedLocaleSchema = z.enum(["th", "en"]);
export type CuratedLocale = z.infer<typeof CuratedLocaleSchema>;
export const CuratedIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
export const CuratedShaSchema = z.string().regex(/^[a-f0-9]{64}$/);
// Free text is not a contact channel. Actual review of statements remains an
// operator responsibility; never admit an email address into curated copy.
const text = (max: number) => z.string().trim().min(1).max(max)
  .refine((value) => !value.includes("@"));
export const CuratedCopySchema = z.object({ title: text(160), paragraphs: z.array(text(2400)).max(16) }).strict();
export const CuratedAltSchema = text(240);
export const CuratedPhotoSchema = z.object({
  id: CuratedIdSchema, alt: CuratedAltSchema, width: z.number().int().min(1).max(2400), height: z.number().int().min(1).max(2400),
  src: z.string().regex(/^\/api\/v1\/staging-preview\/curated\/photo\/(?:home|our-story|visit|contact|gallery)\/(?:th|en)\/[a-z0-9][a-z0-9-]{0,63}\/[a-f0-9]{64}\.webp$/),
}).strict();
export const CuratedPageSchema = CuratedCopySchema.extend({
  slug: CuratedPageSlugSchema, locale: CuratedLocaleSchema, photos: z.array(CuratedPhotoSchema).max(60),
  source: z.literal("reviewed-private-staging"),
}).strict();
export type CuratedPage = z.infer<typeof CuratedPageSchema>;

const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const CuratedHoursSchema = z.array(z.object({
  weekday: z.number().int().min(0).max(6),
  status: z.enum(["open", "closed"]), opensAt: clock.nullable(), closesAt: clock.nullable(),
}).strict()).length(7).refine((days) => new Set(days.map((day) => day.weekday)).size === 7 && days.every((day) =>
  day.status === "open" ? day.opensAt !== null && day.closesAt !== null && day.opensAt !== day.closesAt
    : day.opensAt === null && day.closesAt === null));

const phone = z.string().regex(/^(?:\+66[1-9]\d{7,8}|0[1-9]\d{7,8})$/).refine((value) => {
  const national = value.replace(/^\+66/, "0");
  return !/^(?:0)?(\d)\1+$/.test(national) && !/^(?:0123456789|0987654321|0812345678)$/.test(national);
});
function httpsLink(allowed: (url: URL) => boolean) {
  return z.string().max(1200).refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash && allowed(url);
    } catch { return false; }
  });
}
const maps = httpsLink((url) => (url.hostname === "www.google.com" && /^\/maps(?:\/|$)/.test(url.pathname))
  || url.hostname === "maps.google.com" || url.hostname === "maps.app.goo.gl");
const social = (hosts: string[]) => httpsLink((url) => hosts.includes(url.hostname) && url.pathname.length > 1);
export const CuratedSocialSchema = z.object({
  facebook: social(["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com"]).nullable(),
  instagram: social(["instagram.com", "www.instagram.com"]).nullable(),
  line: social(["line.me", "www.line.me", "lin.ee"]).nullable(),
  tiktok: social(["tiktok.com", "www.tiktok.com"]).nullable(),
}).strict();
export const CuratedDetailsSchema = z.object({
  source: z.literal("reviewed-private-staging"), locale: CuratedLocaleSchema,
  displayName: text(160), address: text(500), parking: text(800).nullable(),
  phone: phone.nullable(), directionsUrl: maps.nullable(), socialLinks: CuratedSocialSchema,
  openingHours: CuratedHoursSchema,
}).strict();
export type CuratedDetails = z.infer<typeof CuratedDetailsSchema>;
