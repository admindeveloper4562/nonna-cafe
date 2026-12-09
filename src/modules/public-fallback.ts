import {
  PublicMenuResponseSchema, PublicPageSchema, PublicRestaurantSettingsSchema, PublicWebsiteNavigationSchema,
  type PublicMenuResponse, type PublicPage, type PublicRestaurantSettings,
} from "../../packages/contracts/src";

// A read-only view of the same public projections used by the SPA. No draft,
// protected, payment, or transactional endpoint is queried by this renderer.
type Locale = "th" | "en";
type ReadPublic = (path: string) => Promise<Response>;
const routes = {
  "/": "home", "/menu": null, "/contact": "contact", "/visit": "visit",
  "/our-story": "our-story", "/experiences": "experiences", "/gallery": "gallery",
  "/events": "events", "/journal": "journal", "/policies/privacy": "privacy", "/policies/terms": "terms",
} as const;
type PublicPath = keyof typeof routes;
type BrowseRoute = { locale: Locale; path: PublicPath; standalone: boolean };

export function publicFallbackRoute(pathname: string): BrowseRoute | null {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const standalone = normalized === "/browse" || normalized.startsWith("/browse/");
  const localized = standalone ? normalized.slice("/browse".length) || "/" : normalized;
  const locale = localized === "/en" || localized.startsWith("/en/") ? "en" : "th";
  const path = locale === "en" ? localized.slice(3) || "/" : localized;
  if (!Object.prototype.hasOwnProperty.call(routes, path)) return null;
  return { locale, path: path as PublicPath, standalone };
}

const htmlEntities: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};
const escapeHtml = (value: string | number) => String(value).replace(/[&<>"']/g, (character) => htmlEntities[character] ?? character);

function href(locale: Locale, path: PublicPath) {
  return `/browse${locale === "en" ? "/en" : ""}${path === "/" ? "" : path}`;
}

function link(url: string, label: string) {
  return `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`;
}

async function projection<T>(read: ReadPublic, path: string, schema: { parse(value: unknown): T }): Promise<T | null> {
  try {
    const response = await read(path);
    return response.ok ? schema.parse(await response.json()) : null;
  } catch {
    return null;
  }
}

function pageContent(page: PublicPage, mediaEnabled: boolean) {
  // Do not replicate arbitrary CMS CTAs (which may target disabled intake),
  // gallery controls, or menu highlights without their full menu projection.
  // The dedicated navigation and menu view below remain usable without JS.
  return `<article><h1>${escapeHtml(page.title)}</h1>${page.description ? `<p>${escapeHtml(page.description)}</p>` : ""}${page.blocks.map((block) => {
    switch (block.type) {
      case "heading": return `<h${block.level}>${escapeHtml(block.text)}</h${block.level}>`;
      case "paragraph": return `<p>${escapeHtml(block.text)}</p>`;
      case "image": return mediaEnabled ? `<figure><img src="/media/assets/${escapeHtml(encodeURIComponent(block.assetId))}" alt="${escapeHtml(block.alt)}" loading="lazy"></figure>` : "";
      default: return "";
    }
  }).join("")}</article>`;
}

function restaurantContent(settings: PublicRestaurantSettings, locale: Locale) {
  const th = locale === "th";
  const days = th ? ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hours = (day: { status: string; opensAt: string | null; closesAt: string | null }) => day.status === "closed"
    ? (th ? "ปิด" : "Closed") : day.status === "open" && day.opensAt && day.closesAt
      ? `${day.opensAt}–${day.closesAt}` : (th ? "ยังไม่มีข้อมูล" : "Not published");
  const detail = (label: string, value: string | null) => value ? `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>` : "";
  return `<section><h2>${th ? "ข้อมูลสถานที่และการติดต่อ" : "Visit and contact"}</h2><dl>${detail(th ? "ชื่อร้าน" : "Venue", settings.displayName)}${detail(th ? "ที่อยู่" : "Address", settings.address)}${detail(th ? "โทรศัพท์" : "Phone", settings.phone)}${detail(th ? "อีเมล" : "Email", settings.email)}${detail(th ? "ที่จอดรถ" : "Parking", settings.parkingInstructions ?? null)}</dl>
    ${settings.directionsUrl?.startsWith("https://") ? `<p>${link(settings.directionsUrl, th ? "เปิดแผนที่" : "Open map")}</p>` : ""}
    <h3>${th ? "เวลาเปิดตามปกติ" : "Regular opening hours"}</h3><ul>${settings.openingHours.map((day) => `<li>${escapeHtml(days[day.weekday])}: ${escapeHtml(hours(day))}</li>`).join("")}</ul>
    ${settings.dateOverrides?.length ? `<h3>${th ? "วันหยุดและเวลาเปิดพิเศษ" : "Holiday and special hours"}</h3><ul>${settings.dateOverrides.map((day) => `<li>${escapeHtml(day.date)}: ${escapeHtml(hours(day))}</li>`).join("")}</ul>` : ""}</section>`;
}

function menuContent(menu: PublicMenuResponse, locale: Locale, offset: number) {
  const th = locale === "th";
  const price = (satang: number) => new Intl.NumberFormat(th ? "th-TH" : "en-GB", { style: "currency", currency: "THB" }).format(satang / 100);
  const categoryNames = new Map(menu.categories.map((category) => [category.id, category.name]));
  const menuUrl = href(locale, "/menu");
  const next = menu.pagination.offset + menu.items.length;
  return `<section><h1>${th ? "เมนู" : "Menu"}</h1>${menu.items.length ? `<ul class="public-no-js-menu">${menu.items.map((item) => `<li><h2>${escapeHtml(item.name)}</h2><p>${escapeHtml(categoryNames.get(item.categoryId) ?? "")} · ${escapeHtml(price(item.priceSatang))}</p>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}${item.allergenNote ? `<p>${escapeHtml(item.allergenNote)}</p>` : ""}${item.soldOut || !item.available ? `<p>${th ? "ไม่พร้อมจำหน่าย" : "Unavailable"}</p>` : ""}</li>`).join("")}</ul>` : `<p>${th ? "ยังไม่มีรายการที่เผยแพร่ในหน้านี้" : "No published items on this page."}</p>`}
    <nav aria-label="${th ? "หน้าเมนู" : "Menu pages"}">${offset > 0 ? link(`${menuUrl}?offset=${Math.max(0, offset - 50)}`, th ? "หน้าก่อน" : "Previous") : ""}${menu.pagination.hasMore && next > offset && next <= 1000 ? link(`${menuUrl}?offset=${next}`, th ? "หน้าถัดไป" : "Next") : ""}</nav></section>`;
}

export async function renderPublicFallback(route: BrowseRoute, url: URL, read: ReadPublic, options: { synthetic: boolean; mediaEnabled: boolean; websitePreview?: boolean }) {
  const { locale, path } = route;
  const th = locale === "th";
  const apiLocale = th ? "th-TH" : "en";
  const settings = await projection(read, `/restaurant-settings?locale=${locale}`, PublicRestaurantSettingsSchema);
  const profile = settings?.locale === locale && settings.synthetic === options.synthetic ? settings : null;
  // The actual profile endpoint enforces owner verification and enabled languages.
  // Do not offer English business content when that publication cannot be established.
  const localeAvailable = th || options.synthetic || profile !== null;
  const offsetValue = url.searchParams.get("offset") ?? "0";
  const offset = /^\d{1,4}$/.test(offsetValue) && Number(offsetValue) <= 1000 ? Number(offsetValue) : 0;
  const slug = routes[path];
  const [pageResult, menuResult, navigation] = localeAvailable ? await Promise.all([
    slug ? projection(read, `/pages/${slug}?locale=${apiLocale}`, PublicPageSchema) : null,
    path === "/menu" ? projection(read, `/menu?locale=${apiLocale}&limit=50&offset=${offset}`, PublicMenuResponseSchema) : null,
    projection(read, `/site-navigation?locale=${locale}`, PublicWebsiteNavigationSchema),
  ]) : [null, null, null];
  const page = pageResult?.locale === apiLocale && pageResult.slug === slug && pageResult.synthetic === options.synthetic ? pageResult : null;
  const menu = menuResult?.locale === apiLocale && (options.synthetic || (!menuResult.syntheticContent && !menuResult.items.some((item) => item.synthetic))) ? menuResult : null;
  const labels = new Map<PublicPath, string>([["/", th ? "หน้าแรก" : "Home"], ["/menu", th ? "เมนู" : "Menu"], ["/contact", th ? "ติดต่อ" : "Contact"], ["/visit", th ? "การเดินทาง" : "Visit"]]);
  if (navigation?.locale === locale && navigation.synthetic === options.synthetic) {
    for (const item of [...navigation.headerLinks, ...navigation.footerLinks]) {
      if (Object.prototype.hasOwnProperty.call(routes, item.path) && !labels.has(item.path as PublicPath)) labels.set(item.path as PublicPath, item.label);
    }
  }
  const nav = [...labels].map(([destination, label]) => `<li><a href="${href(locale, destination)}"${destination === path ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a></li>`).join("");
  const pending = th ? "ยังไม่มีข้อมูลที่พร้อมเผยแพร่ หรือไม่สามารถโหลดข้อมูลได้ในขณะนี้" : "Published information is not available or could not be loaded.";
  const details = profile && (path === "/" || path === "/visit" || path === "/contact") ? restaurantContent(profile, locale) : "";
  const content = page ? pageContent(page, options.mediaEnabled) : menu ? menuContent(menu, locale, offset) : `<h1>NONNA</h1>${details ? "" : `<p>${pending}</p>`}`;
  const main = `<main class="public-no-js" id="nonna-public-content" lang="${apiLocale}"><header><p class="public-no-js-brand">NONNA</p><nav aria-label="${th ? "เมนูหลัก" : "Main navigation"}"><ul>${nav}</ul></nav><p>${link(href(th ? "en" : "th", path), th ? "English" : "ภาษาไทย")}</p></header>${options.websitePreview ? `<p role="note">${th ? "ตัวอย่างเว็บไซต์ส่วนตัว · อ่านอย่างเดียว ไม่เปิดให้บริการจริง" : "Private staging website · Read only; not open for business."}</p>` : ""}${options.synthetic ? `<p role="note">${th ? "ข้อมูลตัวอย่างสำหรับการพัฒนา ไม่ใช่ข้อมูลจริงของร้าน" : "Synthetic development information, not actual restaurant details."}</p>` : ""}${content}${details}<p>${th ? "หน้านี้แสดงข้อมูลแบบอ่านอย่างเดียว ไม่รองรับการส่งคำขอหรือการจอง" : "This read-only view does not submit requests or bookings."}</p></main>`;
  const title = page?.title ?? (path === "/menu" ? (th ? "เมนู" : "Menu") : "NONNA");
  return { main, document: `<!doctype html><html lang="${apiLocale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${escapeHtml(title)} · NONNA</title><link rel="stylesheet" href="/nonna-no-js.css"></head><body>${main}</body></html>` };
}
