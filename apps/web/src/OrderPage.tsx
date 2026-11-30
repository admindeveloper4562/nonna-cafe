import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicMenuItem, PublicMenuResponse } from "../../../packages/contracts/src";
import { ResponsivePhoto } from "../../../packages/ui/src";
import type { Locale } from "../../../packages/i18n/src";
import { fetchPublicMenu } from "../../../src/client/public-api";
import { getGuestCurrentOrders, GuestOrderError, GuestTableError, resolveGuestTableQr, submitGuestOrder } from "../../../src/client/guest-ordering-api";
import type { GuestCurrentOrders, GuestServiceRequests, GuestTableResolution } from "../../../packages/contracts/src";
import { getGuestServiceRequests, ServiceRequestError, submitGuestServiceRequest } from "../../../src/client/service-requests-api";
import { publicMediaAssets } from "../../../src/media/publicManifest";

const photos = new Map(publicMediaAssets.map((asset) => [asset.id, asset]));
type CartLine = { item: PublicMenuItem; quantity: number; specialInstructions: string; takeaway: boolean };

export function OrderPage({ locator, locale }: { locator: string; locale: Locale }) {
  const thai = locale === "th";
  const apiLocale = thai ? "th-TH" : "en";
  const [table, setTable] = useState<GuestTableResolution | null>(null);
  const [tableError, setTableError] = useState<"inactive" | "limit" | "unavailable" | null>(null);
  const [menu, setMenu] = useState<PublicMenuResponse | null>(null);
  const [orders, setOrders] = useState<GuestCurrentOrders | null>(null);
  const [serviceRequests, setServiceRequests] = useState<GuestServiceRequests | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [serviceBusy, setServiceBusy] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState("");
  const [serviceNotice, setServiceNotice] = useState("");
  const pendingKey = useRef<string | null>(null);
  const pendingServiceKeys = useRef(new Map<string, string>());

  useEffect(() => {
    let active = true;
    void resolveGuestTableQr(locator).then((resolved) => { if (active) setTable(resolved); }).catch((reason: unknown) => {
      if (!active) return;
      setTableError(reason instanceof GuestTableError && reason.status === 429 ? "limit"
        : reason instanceof GuestTableError && reason.status === 404 ? "inactive" : "unavailable");
    });
    return () => { active = false; };
  }, [locator]);

  useEffect(() => {
    if (!table) return;
    let active = true;
    void Promise.all([fetchPublicMenu(apiLocale), getGuestCurrentOrders(), getGuestServiceRequests()]).then(([loadedMenu, currentOrders, requests]) => {
      if (active) { setMenu(loadedMenu); setOrders(currentOrders); setServiceRequests(requests); }
    }).catch(() => { if (active) setMenuError(true); })
      .finally(() => { if (active) setMenuLoading(false); });
    return () => { active = false; };
  }, [table, apiLocale, attempt]);

  const visibleItems = useMemo(() => (menu?.items ?? []).filter((item) =>
    (!category || menu?.categories.find((candidate) => candidate.id === item.categoryId)?.slug === category)
    && `${item.name} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())), [menu, category, search]);
  const cartLines = Object.values(cart);
  const totalSatang = cartLines.reduce((sum, line) => sum + line.item.priceSatang * line.quantity, 0);
  const changeCart = (update: (current: Record<string, CartLine>) => Record<string, CartLine>) => {
    pendingKey.current = null;
    setNotice(""); setError("");
    setCart(update);
  };

  async function submit() {
    if (busy || cartLines.length === 0) return;
    setBusy(true); setNotice(""); setError("");
    pendingKey.current ??= crypto.randomUUID();
    try {
      const receipt = await submitGuestOrder({ locale: apiLocale, items: cartLines.map(({ item, quantity, specialInstructions, takeaway }) => ({ itemId: item.id, quantity, specialInstructions, takeaway })) }, pendingKey.current);
      setCart({}); pendingKey.current = null;
      setNotice(thai ? `ส่งรายการแล้ว · ${receipt.lineCount} รายการ · ${formatPrice(receipt.totalSatang, locale)}` : `Order received · ${receipt.lineCount} items · ${formatPrice(receipt.totalSatang, locale)}`);
      setOrders(await getGuestCurrentOrders());
    } catch (reason) {
      setError(reason instanceof GuestOrderError && reason.status === 404
        ? (thai ? "เซสชันโต๊ะสิ้นสุดแล้ว โปรดติดต่อพนักงาน" : "This table session has ended. Please ask a staff member for help.")
        : reason instanceof GuestOrderError && reason.status === 422
          ? (thai ? "มีรายการที่ไม่พร้อมสั่ง โปรดตรวจสอบเมนูแล้วลองอีกครั้ง" : "An item is no longer available. Review the menu and try again.")
          : reason instanceof GuestOrderError && reason.status === 409
            ? (thai ? "เมนูหรือเซสชันเปลี่ยนแปลง โปรดลองส่งรายการเดิมอีกครั้ง" : "The menu or session changed. Retry the same order safely.")
            : (thai ? "ส่งรายการไม่สำเร็จ โปรดลองอีกครั้ง" : "The order could not be sent. Please retry."));
    } finally { setBusy(false); }
  }

  async function requestService(type: "assistance" | "ice" | "plates" | "utensils" | "takeaway_packaging" | "bill") {
    if (serviceBusy) return;
    setServiceBusy(type); setServiceError(""); setServiceNotice("");
    const key = pendingServiceKeys.current.get(type) ?? crypto.randomUUID();
    pendingServiceKeys.current.set(type, key);
    try {
      const receipt = await submitGuestServiceRequest({ type, quantity: 1 }, key);
      pendingServiceKeys.current.delete(type);
      setServiceRequests(await getGuestServiceRequests());
      setServiceNotice(receipt.pricingState === "awaiting_policy"
        ? (thai ? "รับคำขอแล้ว โปรดรอพนักงานยืนยันนโยบายและการให้บริการ" : "Request received; please wait for staff to confirm availability and policy.")
        : (thai ? "ส่งคำขอให้พนักงานแล้ว" : "Your request has been sent to staff."));
    } catch (reason) {
      setServiceError(reason instanceof ServiceRequestError && reason.status === 404
        ? (thai ? "เซสชันโต๊ะสิ้นสุดแล้ว โปรดติดต่อพนักงาน" : "This table session has ended. Please ask staff for help.")
        : (thai ? "ส่งคำขอไม่สำเร็จ โปรดลองอีกครั้ง" : "The request could not be sent. Please retry."));
    } finally { setServiceBusy(null); }
  }

  return <main className="guest-order" aria-live="polite">
    <a className="guest-order__brand" href={thai ? "/" : "/en/"}><span>น</span><span>NONNA · LOCAL DEMONSTRATION</span></a>
    {tableError ? <section className="guest-order__panel" aria-labelledby="guest-order-title">
      <p className="guest-order__eyebrow">NONNA · {thai ? "คำสั่งซื้อผ่าน QR" : "TABLE QR"}</p>
      <h1 id="guest-order-title">{tableError === "limit" ? (thai ? "ถึงจำนวนอุปกรณ์แล้ว" : "Device limit reached")
        : tableError === "inactive" ? (thai ? "ยังไม่เปิดเซสชันโต๊ะนี้" : "This table session is not open")
          : (thai ? "เชื่อมต่อไม่ได้" : "Unable to connect")}</h1>
      <p role="alert">{tableError === "limit" ? (thai ? "โปรดขอความช่วยเหลือจากพนักงาน" : "Ask a staff member for help.")
        : tableError === "inactive" ? (thai ? "โปรดติดต่อพนักงานเพื่อเริ่มเซสชันโต๊ะ" : "Ask a staff member to open a table session.")
          : (thai ? "โปรดลองอีกครั้ง หรือติดต่อพนักงาน" : "Try again or ask a staff member for help.")}</p>
    </section> : !table ? <section className="guest-order__panel" aria-labelledby="guest-order-title"><p role="status">{thai ? "กำลังตรวจสอบเซสชันโต๊ะ…" : "Checking this table session…"}</p><h1 id="guest-order-title">{thai ? "ยินดีต้อนรับ" : "Welcome"}</h1></section> : <>
      <header className="guest-order__header"><p className="guest-order__eyebrow">{thai ? "รายการตัวอย่าง · ข้อมูลสังเคราะห์" : "SYNTHETIC MENU · LOCAL ONLY"}</p><h1 id="guest-order-title">{thai ? `โต๊ะ ${table.table.displayId}` : `Table ${table.table.displayId}`}</h1><p>{table.table.zoneName}</p></header>
      <p className="guest-order__sample" role="note">{thai ? "ชื่อ ราคา และรายการทั้งหมดเป็นข้อมูลสังเคราะห์ ไม่ใช่เมนูที่ร้านยืนยัน" : "All names, prices and items are synthetic and have not been confirmed by the restaurant."}</p>
      <div className="guest-order__browser">
        <nav className="guest-order__categories" aria-label={thai ? "หมวดหมู่เมนู" : "Menu categories"}>
          <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>{thai ? "ทั้งหมด" : "All"}</button>
          {menu?.categories.map((item) => <button type="button" key={item.id} aria-pressed={category === item.slug} onClick={() => setCategory(item.slug)}>{item.name}</button>)}
        </nav>
        <label className="guest-order__search"><span>{thai ? "ค้นหาเมนู" : "Search menu"}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {menuLoading && <p role="status">{thai ? "กำลังโหลดเมนู…" : "Loading menu…"}</p>}
        {menuError && <div role="alert"><p>{thai ? "โหลดเมนูหรือรายการโต๊ะไม่ได้" : "The menu or shared order could not be loaded."}</p><button type="button" onClick={() => { setMenuLoading(true); setMenuError(false); setAttempt((value) => value + 1); }}>{thai ? "ลองอีกครั้ง" : "Retry"}</button></div>}
        {!menuLoading && !menuError && visibleItems.length === 0 && <p>{thai ? "ไม่พบรายการเมนู" : "No menu items found."}</p>}
        <div className="guest-order__items">{visibleItems.map((item) => {
          const line = cart[item.id];
          return <article className="guest-order__item" key={item.id}>
            <OrderMenuPhoto item={item} locale={locale} />
            <div className="guest-order__item-copy"><h2>{item.name}</h2><p>{item.description}</p><strong>{formatPrice(item.priceSatang, locale)}</strong>
              {!item.available || item.soldOut ? <span className="guest-order__unavailable">{thai ? "หมดหรือไม่พร้อมจำหน่าย" : "Sold out or unavailable"}</span>
                : !item.orderable ? <span className="guest-order__unavailable">{thai ? "ยังไม่ได้กำหนดจุดเตรียม" : "Preparation station not configured"}</span>
                  : line ? <div className="guest-order__quantity"><button type="button" aria-label={`${thai ? "ลดจำนวน" : "Decrease"} ${item.name}`} onClick={() => changeCart((current) => line.quantity === 1 ? Object.fromEntries(Object.entries(current).filter(([id]) => id !== item.id)) : { ...current, [item.id]: { ...line, quantity: line.quantity - 1 } })}>−</button><span>{line.quantity}</span><button type="button" aria-label={`${thai ? "เพิ่มจำนวน" : "Increase"} ${item.name}`} onClick={() => changeCart((current) => ({ ...current, [item.id]: { ...line, quantity: Math.min(20, line.quantity + 1) } }))} disabled={line.quantity >= 20}>＋</button></div>
                    : <button className="guest-order__add" type="button" onClick={() => changeCart((current) => ({ ...current, [item.id]: { item, quantity: 1, specialInstructions: "", takeaway: false } }))}>{thai ? "เพิ่มรายการ" : "Add"}</button>}
            </div>
            {line && <div className="guest-order__item-options"><label><span>{thai ? "คำขอเพิ่มเติม" : "Special request"}</span><textarea rows={2} maxLength={300} value={line.specialInstructions} onChange={(event) => changeCart((current) => ({ ...current, [item.id]: { ...line, specialInstructions: event.target.value } }))} /></label><label><input type="checkbox" checked={line.takeaway} onChange={(event) => changeCart((current) => ({ ...current, [item.id]: { ...line, takeaway: event.target.checked } }))} /> {thai ? "นำกลับ" : "Takeaway"}</label></div>}
          </article>;
        })}</div>
      </div>
      <section className="guest-order__summary" aria-labelledby="guest-order-summary-title"><h2 id="guest-order-summary-title">{thai ? "รายการร่วมของโต๊ะ" : "Shared table order"}</h2>
        {orders && orders.orders.length > 0 ? <><ul>{orders.orders.flatMap((order) => order.items.map((line, index) => <li key={`${order.createdAt}-${index}`}><span>{line.quantity} × {line.name}{line.takeaway ? ` · ${thai ? "นำกลับ" : "Takeaway"}` : ""}</span><strong>{formatPrice(line.lineTotalSatang, locale)}</strong></li>))}</ul><p className="guest-order__summary-total"><span>{thai ? "ยอดรายการที่ส่งแล้ว" : "Submitted items"}</span><strong>{formatPrice(orders.totalSatang, locale)}</strong></p></> : <p>{thai ? "ยังไม่มีรายการที่ส่งแล้ว" : "No submitted items yet."}</p>}
      </section>
      <section className="guest-order__services" aria-labelledby="guest-service-title">
        <p className="guest-order__eyebrow">{thai ? "บริการที่โต๊ะ" : "TABLE SERVICE"}</p>
        <h2 id="guest-service-title">{thai ? "ต้องการความช่วยเหลือเพิ่มเติมไหม" : "Would you like anything else?"}</h2>
        <p>{thai ? "น้ำดื่มเป็นรายการที่มีค่าใช้จ่ายในเมนู กรุณาเพิ่มจากหมวดเครื่องดื่ม" : "Drinking water is a chargeable menu item. Please add it from the beverage menu."}</p>
        <div className="guest-order__service-actions">
          {serviceTypes.map((type) => <button key={type} type="button" disabled={serviceBusy !== null}
            onClick={() => void requestService(type)}>
            {serviceBusy === type ? (thai ? "กำลังส่ง…" : "Sending…") : serviceLabel(type, locale)}
          </button>)}
        </div>
        {serviceError && <p className="guest-order__error" role="alert">{serviceError}</p>}
        {serviceNotice && <p className="guest-order__notice" role="status">{serviceNotice}</p>}
        {serviceRequests?.requests.length ? <ul className="guest-order__service-history" aria-label={thai ? "สถานะคำขอ" : "Request status"}>
          {serviceRequests.requests.map((request) => <li key={request.id}>
            <span>{serviceLabel(request.type, locale)}{request.quantity > 1 ? ` × ${request.quantity}` : ""}</span>
            <strong>{serviceStatus(request.status, request.pricingState, locale)}</strong>
          </li>)}
        </ul> : null}
      </section>
      {notice && <p className="guest-order__notice" role="status">{notice}</p>}{error && <p className="guest-order__error" role="alert">{error}</p>}
      <section className="guest-order__checkout" aria-label={thai ? "ยืนยันรายการใหม่" : "Submit new items"}><div><strong>{thai ? "รายการใหม่" : "New items"}</strong><span>{cartLines.reduce((count, line) => count + line.quantity, 0)} {thai ? "ชิ้น" : "items"}</span><strong>{formatPrice(totalSatang, locale)}</strong></div><button type="button" disabled={!cartLines.length || busy} onClick={() => void submit()}>{busy ? (thai ? "กำลังส่ง…" : "Sending…") : (thai ? "ส่งรายการให้พนักงาน" : "Send order")}</button></section>
    </>}
    <p className="guest-order__notice">{thai ? "นี่คือระบบสาธิตในเครื่อง ไม่ส่งรายการไปยังร้านจริง" : "This is a local demonstration. Orders are not sent to the restaurant."}</p>
  </main>;
}

const serviceTypes = ["assistance", "ice", "plates", "utensils", "takeaway_packaging", "bill"] as const;
type GuestServiceType = (typeof serviceTypes)[number];

function serviceLabel(type: GuestServiceType, locale: Locale) {
  const labels: Record<GuestServiceType, { th: string; en: string }> = {
    assistance: { th: "ขอความช่วยเหลือ", en: "Ask for assistance" },
    ice: { th: "ขอน้ำแข็ง · รอยืนยัน", en: "Request ice · confirmation needed" },
    plates: { th: "ขอจานเพิ่ม", en: "Request extra plates" },
    utensils: { th: "ขอช้อนส้อมเพิ่ม", en: "Request extra utensils" },
    takeaway_packaging: { th: "ขอบรรจุภัณฑ์กลับบ้าน", en: "Request takeaway packaging" },
    bill: { th: "ขอเรียกเก็บเงิน", en: "Request the bill" },
  };
  return labels[type][locale === "th" ? "th" : "en"];
}

function serviceStatus(status: string, pricingState: string, locale: Locale) {
  if (pricingState === "awaiting_policy" && status === "requested") return locale === "th" ? "รอพนักงานยืนยัน" : "Awaiting staff confirmation";
  const labels: Record<string, { th: string; en: string }> = {
    requested: { th: "ส่งคำขอแล้ว", en: "Requested" },
    acknowledged: { th: "พนักงานรับทราบแล้ว", en: "Acknowledged" },
    completed: { th: "ดำเนินการแล้ว", en: "Completed" },
    rejected: { th: "ไม่สามารถดำเนินการได้", en: "Unable to fulfill" },
  };
  return labels[status]?.[locale === "th" ? "th" : "en"] ?? status;
}

function OrderMenuPhoto({ item, locale }: { item: PublicMenuItem; locale: Locale }) {
  const asset = item.imageId ? photos.get(item.imageId) : undefined;
  return asset ? <ResponsivePhoto asset={asset} locale={locale} alt={item.name} sizes="(max-width: 700px) 38vw, 16rem" />
    : <div className="guest-order__photo-fallback" role="img" aria-label={item.name} />;
}

function formatPrice(satang: number, locale: Locale) {
  return new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-GB", { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(satang / 100);
}
