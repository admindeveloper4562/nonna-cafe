import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicMenuItem, PublicMenuResponse, PublicRestaurantSettings, ServiceItemPolicy } from "../../../packages/contracts/src";
import { ResponsivePhoto } from "../../../packages/ui/src";
import type { Locale } from "../../../packages/i18n/src";
import { fetchAllPublicMenu } from "../../../src/client/public-api";
import { getPublicRestaurantSettings } from "../../../src/client/business-settings-api";
import { cancelGuestOrder, editGuestOrder, getGuestCurrentOrders, GuestOrderError, GuestTableError, resolveGuestTableQr, submitGuestOrder } from "../../../src/client/guest-ordering-api";
import type { GuestCurrentOrders, GuestServiceRequests, GuestTableResolution } from "../../../packages/contracts/src";
import { getGuestServiceRequests, ServiceRequestError, submitGuestServiceRequest } from "../../../src/client/service-requests-api";
import { publicMediaAssets } from "../../../src/media/publicManifest";

const photos = new Map(publicMediaAssets.map((asset) => [asset.id, asset]));
type CartLine = { item: PublicMenuItem; quantity: number; specialInstructions: string; takeaway: boolean; optionChoiceIds: string[] };
type GuestOrderSummary = GuestCurrentOrders["orders"][number];
type OrderEditDraftLine = { itemId: string; name: string; quantity: number; specialInstructions: string; takeaway: boolean; optionChoiceIds: string[] };

export function OrderPage({ locator, locale }: { locator: string; locale: Locale }) {
  const thai = locale === "th";
  const apiLocale = thai ? "th-TH" : "en";
  const [table, setTable] = useState<GuestTableResolution | null>(null);
  const [tableError, setTableError] = useState<"inactive" | "limit" | "unavailable" | null>(null);
  const [menu, setMenu] = useState<PublicMenuResponse | null>(null);
  const [restaurantSettings, setRestaurantSettings] = useState<PublicRestaurantSettings | null>(null);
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
  const pendingChangeKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const [editingOrderId, setEditingOrderId] = useState("");
  const [editDraft, setEditDraft] = useState<OrderEditDraftLine[]>([]);
  const [newEditItemId, setNewEditItemId] = useState("");
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState("");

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
    const requestsPromise = table.synthetic ? getGuestServiceRequests().catch(() => null) : Promise.resolve(null);
    const settingsPromise = table.synthetic ? getPublicRestaurantSettings(thai ? "th" : "en").catch(() => null) : Promise.resolve(null);
    void Promise.all([fetchAllPublicMenu(apiLocale), getGuestCurrentOrders(), requestsPromise, settingsPromise]).then(([loadedMenu, currentOrders, requests, settings]) => {
      if (active) {
        const scopedItems = loadedMenu.items.filter((item) => item.synthetic === table.synthetic);
        if ((!table.synthetic && (loadedMenu.syntheticContent || loadedMenu.items.some((item) => item.synthetic)))
          || currentOrders.synthetic !== table.synthetic) {
          throw new Error("The published menu and table ordering scopes do not match.");
        }
        const categoryIds = new Set(scopedItems.map((item) => item.categoryId));
        setMenu({ ...loadedMenu, items: scopedItems, categories: loadedMenu.categories.filter((item) => categoryIds.has(item.id)) });
        setOrders(currentOrders); setRestaurantSettings(settings);
        if (requests) setServiceRequests(requests);
        else setServiceError(thai ? "โหลดสถานะคำขอไม่ได้ แต่ยังดูเมนูและรายการโต๊ะได้" : "Request status could not be loaded. The menu and shared order are still available.");
      }
    }).catch(() => { if (active) setMenuError(true); })
      .finally(() => { if (active) setMenuLoading(false); });
    return () => { active = false; };
  }, [table, apiLocale, attempt, thai]);

  const visibleItems = useMemo(() => (menu?.items ?? []).filter((item) =>
    (!category || menu?.categories.find((candidate) => candidate.id === item.categoryId)?.slug === category)
    && `${item.name} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())), [menu, category, search]);
  const cartLines = Object.values(cart);
  const totalSatang = cartLines.reduce((sum, line) => sum + menuItemUnitPrice(line.item, line.optionChoiceIds) * line.quantity, 0);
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
      const receipt = await submitGuestOrder({ locale: apiLocale, items: cartLines.map(({ item, quantity, specialInstructions, takeaway, optionChoiceIds }) => ({ itemId: item.id, quantity, specialInstructions, takeaway, optionChoiceIds })) }, pendingKey.current);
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
      setServiceRequests((current) => ({
        requests: [receipt, ...(current?.requests.filter((request) => request.id !== receipt.id) ?? [])].slice(0, 100),
        synthetic: true,
      }));
      setServiceNotice(receipt.pricingState === "awaiting_policy"
        ? (thai ? "รับคำขอแล้ว โปรดรอพนักงานยืนยันนโยบายและการให้บริการ" : "Request received; please wait for staff to confirm availability and policy.")
        : (thai ? "ส่งคำขอให้พนักงานแล้ว" : "Your request has been sent to staff."));
      void refreshServiceRequests();
    } catch (reason) {
      setServiceError(reason instanceof ServiceRequestError && reason.status === 404
        ? (thai ? "เซสชันโต๊ะสิ้นสุดแล้ว โปรดติดต่อพนักงาน" : "This table session has ended. Please ask staff for help.")
        : (thai ? "ส่งคำขอไม่สำเร็จ โปรดลองอีกครั้ง" : "The request could not be sent. Please retry."));
    } finally { setServiceBusy(null); }
  }

  async function refreshServiceRequests() {
    try {
      setServiceRequests(await getGuestServiceRequests());
      setServiceError("");
    } catch {
      setServiceError(thai ? "โหลดสถานะคำขอล่าสุดไม่ได้" : "The latest request status could not be loaded.");
    }
  }

  function addPolicyMenuItem(item: PublicMenuItem) {
    if (!item.orderable || !item.available || item.soldOut) return;
    changeCart((current) => {
      const line = current[item.id];
      if (!line) return { ...current, [item.id]: { item, quantity: 1, specialInstructions: "", takeaway: false, optionChoiceIds: [] } };
      if (line.quantity >= 20) return current;
      return { ...current, [item.id]: { ...line, quantity: line.quantity + 1 } };
    });
    setServiceError("");
    setServiceNotice(thai
      ? `เพิ่มรายการแล้ว · ${formatPrice(item.priceSatang, locale)} · เซิร์ฟเวอร์จะตรวจราคาจากเมนูที่เผยแพร่`
      : `Added · ${formatPrice(item.priceSatang, locale)} · the server will validate the published menu price`);
  }

  function policyAction(type: "ice" | "takeaway_packaging", policy: ServiceItemPolicy | undefined) {
    const title = serviceLabel(type, locale);
    if (!policy || policy.mode === "unconfigured") {
      return <button key={type} type="button" disabled aria-describedby="guest-service-policy-note">{thai ? `${title} · ยังไม่กำหนด` : `${title} · not configured`}</button>;
    }
    if (policy.mode === "included") {
      return <button key={type} type="button" disabled={serviceBusy !== null} onClick={() => void requestService(type)}>
        {serviceBusy === type ? (thai ? "กำลังส่ง…" : "Sending…") : `${title} · ${thai ? "รวมแล้ว" : "included"}`}
      </button>;
    }
    const item = menu?.items.find((candidate) => candidate.id === policy.menuItemId);
    if (!item || !item.orderable || !item.available || item.soldOut) {
      return <button key={type} type="button" disabled aria-describedby="guest-service-policy-note">{thai ? `${title} · รายการเมนูไม่พร้อม` : `${title} · menu item unavailable`}</button>;
    }
    return <button key={type} type="button" disabled={busy || serviceBusy !== null} onClick={() => addPolicyMenuItem(item)}>
      {thai ? `เพิ่ม ${item.name} · ${formatPrice(item.priceSatang, locale)}` : `Add ${item.name} · ${formatPrice(item.priceSatang, locale)}`}
    </button>;
  }

  function orderChangeKey(fingerprint: string) {
    if (pendingChangeKey.current?.fingerprint !== fingerprint) pendingChangeKey.current = { fingerprint, key: crypto.randomUUID() };
    return pendingChangeKey.current.key;
  }

  function beginOrderEdit(order: GuestOrderSummary) {
    if (!order.canChange || busy) return;
    setEditingOrderId(order.orderId);
    setEditDraft(order.items.map((line) => ({ itemId: line.menuItemId, name: line.name, quantity: line.quantity,
      specialInstructions: line.specialInstructions, takeaway: line.takeaway, optionChoiceIds: line.optionChoices.map(({ id }) => id) })));
    setNewEditItemId(""); setConfirmCancelOrderId(""); setNotice(""); setError("");
  }

  async function refreshOrders() {
    try { setOrders(await getGuestCurrentOrders()); }
    catch { setError(thai ? "โหลดรายการร่วมไม่ได้ โปรดลองโหลดหน้าอีกครั้ง" : "The shared order could not be refreshed. Reload this page."); }
  }

  async function saveOrderEdit(order: GuestOrderSummary) {
    if (busy || !order.canChange || editDraft.length === 0) return;
    const items = editDraft.map(({ itemId, quantity, specialInstructions, takeaway, optionChoiceIds }) => ({ itemId, quantity, specialInstructions, takeaway, optionChoiceIds }));
    const fingerprint = JSON.stringify({ operation: "edit", orderId: order.orderId, expectedRevision: order.revision, items });
    setBusy(true); setNotice(""); setError("");
    try {
      const result = await editGuestOrder(order.orderId, { expectedRevision: order.revision, items }, orderChangeKey(fingerprint));
      pendingChangeKey.current = null;
      setEditingOrderId(""); setEditDraft([]); setNewEditItemId("");
      setNotice(thai ? `บันทึกการแก้ไขแล้ว · ${formatPrice(result.totalSatang, locale)}` : `Order updated · ${formatPrice(result.totalSatang, locale)}`);
      await refreshOrders();
    } catch (reason) {
      if (reason instanceof GuestOrderError && reason.status === 409) {
        pendingChangeKey.current = null;
        setError(thai ? "รายการอาจเปลี่ยนแล้ว กำลังโหลดรายการล่าสุด" : "The order details changed. Loading the latest order.");
        await refreshOrders();
      } else setError(reason instanceof GuestOrderError && reason.status === 404
        ? (thai ? "เซสชันโต๊ะสิ้นสุดแล้ว โปรดติดต่อพนักงาน" : "This table session has ended. Please ask a staff member for help.")
        : (thai ? "บันทึกการแก้ไขไม่ได้ โปรดลองอีกครั้ง" : "The order change could not be saved. Please retry."));
    } finally { setBusy(false); }
  }

  async function cancelOrder(order: GuestOrderSummary) {
    if (busy || !order.canChange) return;
    const fingerprint = JSON.stringify({ operation: "cancel", orderId: order.orderId, expectedRevision: order.revision });
    setBusy(true); setNotice(""); setError("");
    try {
      await cancelGuestOrder(order.orderId, { expectedRevision: order.revision }, orderChangeKey(fingerprint));
      pendingChangeKey.current = null;
      setConfirmCancelOrderId(""); setEditingOrderId(""); setEditDraft([]);
      setNotice(thai ? "ยกเลิกรายการแล้ว" : "Order cancelled.");
      await refreshOrders();
    } catch (reason) {
      if (reason instanceof GuestOrderError && reason.status === 409) {
        pendingChangeKey.current = null;
        setError(thai ? "รายการอาจเปลี่ยนแล้ว กำลังโหลดรายการล่าสุด" : "The order details changed. Loading the latest order.");
        await refreshOrders();
      } else setError(reason instanceof GuestOrderError && reason.status === 404
        ? (thai ? "เซสชันโต๊ะสิ้นสุดแล้ว โปรดติดต่อพนักงาน" : "This table session has ended. Please ask a staff member for help.")
        : (thai ? "ยกเลิกรายการไม่ได้ โปรดลองอีกครั้ง" : "The order could not be cancelled. Please retry."));
    } finally { setBusy(false); }
  }

  return <main className="guest-order" aria-live="polite">
    <a className="guest-order__brand" href={thai ? "/" : "/en/"}><span>น</span><span>{table?.synthetic === false ? "NONNA CAFÉ" : "NONNA · LOCAL DEMONSTRATION"}</span></a>
    {tableError ? <section className="guest-order__panel" aria-labelledby="guest-order-title">
      <p className="guest-order__eyebrow">NONNA · {thai ? "คำสั่งซื้อผ่าน QR" : "TABLE QR"}</p>
      <h1 id="guest-order-title">{tableError === "limit" ? (thai ? "ถึงจำนวนอุปกรณ์แล้ว" : "Device limit reached")
        : tableError === "inactive" ? (thai ? "ยังไม่เปิดเซสชันโต๊ะนี้" : "This table session is not open")
          : (thai ? "เชื่อมต่อไม่ได้" : "Unable to connect")}</h1>
      <p role="alert">{tableError === "limit" ? (thai ? "โปรดขอความช่วยเหลือจากพนักงาน" : "Ask a staff member for help.")
        : tableError === "inactive" ? (thai ? "โปรดติดต่อพนักงานเพื่อเริ่มเซสชันโต๊ะ" : "Ask a staff member to open a table session.")
          : (thai ? "โปรดลองอีกครั้ง หรือติดต่อพนักงาน" : "Try again or ask a staff member for help.")}</p>
    </section> : !table ? <section className="guest-order__panel" aria-labelledby="guest-order-title"><p role="status">{thai ? "กำลังตรวจสอบเซสชันโต๊ะ…" : "Checking this table session…"}</p><h1 id="guest-order-title">{thai ? "ยินดีต้อนรับ" : "Welcome"}</h1></section> : <>
      <header className="guest-order__header"><p className="guest-order__eyebrow">{table.synthetic ? (thai ? "รายการตัวอย่าง · ข้อมูลสังเคราะห์" : "SYNTHETIC MENU · LOCAL ONLY") : (thai ? "เมนูที่ร้านเผยแพร่" : "PUBLISHED RESTAURANT MENU")}</p><h1 id="guest-order-title">{thai ? `โต๊ะ ${table.table.displayId}` : `Table ${table.table.displayId}`}</h1><p>{table.table.zoneName}</p></header>
      {table.synthetic && <p className="guest-order__sample" role="note">{thai ? "ชื่อ ราคา และรายการทั้งหมดเป็นข้อมูลสังเคราะห์ ไม่ใช่เมนูที่ร้านยืนยัน" : "All names, prices and items are synthetic and have not been confirmed by the restaurant."}</p>}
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
                    : <button className="guest-order__add" type="button" onClick={() => changeCart((current) => ({ ...current, [item.id]: { item, quantity: 1, specialInstructions: "", takeaway: false, optionChoiceIds: [] } }))}>{thai ? "เพิ่มรายการ" : "Add"}</button>}
            </div>
            {line && <div className="guest-order__item-options">
              {item.optionChoices.length > 0 && <fieldset><legend>{thai ? "เลือกตัวเลือกเพิ่มเติม" : "Choose optional additions"}</legend>{item.optionChoices.map((choice) => <label key={choice.id}><input type="checkbox" checked={line.optionChoiceIds.includes(choice.id)}
                onChange={(event) => changeCart((current) => ({ ...current, [item.id]: { ...line, optionChoiceIds: event.target.checked ? [...line.optionChoiceIds, choice.id] : line.optionChoiceIds.filter((id) => id !== choice.id) } }))} />
                {choice.name} · {formatPrice(choice.addPriceSatang, locale)}</label>)}</fieldset>}
              <label><span>{thai ? "คำขอเพิ่มเติม" : "Special request"}</span><textarea rows={2} maxLength={300} value={line.specialInstructions} onChange={(event) => changeCart((current) => ({ ...current, [item.id]: { ...line, specialInstructions: event.target.value } }))} /></label><label><input type="checkbox" checked={line.takeaway} onChange={(event) => changeCart((current) => ({ ...current, [item.id]: { ...line, takeaway: event.target.checked } }))} /> {thai ? "นำกลับ" : "Takeaway"}</label></div>}
          </article>;
        })}</div>
      </div>
      <section className="guest-order__summary" aria-labelledby="guest-order-summary-title"><h2 id="guest-order-summary-title">{thai ? "รายการร่วมของโต๊ะ" : "Shared table order"}</h2>
        {orders && orders.orders.length > 0 ? <>
          <div className="guest-order__submitted-orders">{orders.orders.map((order, orderIndex) => <article className="guest-order__submitted-order" data-order-id={order.orderId} key={order.orderId}>
            <header><h3>{thai ? `รายการที่ส่งแล้ว ${orderIndex + 1}` : `Submitted order ${orderIndex + 1}`}</h3></header>
            <ul>{order.items.map((line, index) => <li key={`${order.orderId}-${line.menuItemId}-${index}`}><span>{line.quantity} × {line.name}{line.optionChoices.length ? ` · ${line.optionChoices.map((choice) => choice.name).join(", ")}` : ""}{line.takeaway ? ` · ${thai ? "นำกลับ" : "Takeaway"}` : ""}</span><strong>{formatPrice(line.lineTotalSatang, locale)}</strong></li>)}</ul>
            {order.canChange && <div className="guest-order__submitted-actions">
              <button className="guest-order__secondary" type="button" disabled={busy} onClick={() => beginOrderEdit(order)}>{thai ? "แก้ไขรายการ" : "Edit order"}</button>
              {confirmCancelOrderId === order.orderId ? <div role="group" aria-label={thai ? "ยืนยันยกเลิกรายการ" : "Confirm order cancellation"}>
                <span>{thai ? "ยกเลิกรายการทั้งหมดนี้หรือไม่" : "Cancel this whole order?"}</span>
                <button className="guest-order__danger" type="button" disabled={busy} onClick={() => void cancelOrder(order)}>{thai ? "ยืนยันยกเลิก" : "Confirm cancellation"}</button>
                <button className="guest-order__secondary" type="button" disabled={busy} onClick={() => setConfirmCancelOrderId("")}>{thai ? "เก็บรายการไว้" : "Keep order"}</button>
              </div> : <button className="guest-order__danger" type="button" disabled={busy} onClick={() => { setConfirmCancelOrderId(order.orderId); setEditingOrderId(""); setNotice(""); setError(""); }}>{thai ? "ยกเลิกรายการ" : "Cancel order"}</button>}
            </div>}
            {editingOrderId === order.orderId && order.canChange && <div className="guest-order__edit" aria-label={thai ? "แก้ไขรายการที่ส่งแล้ว" : "Edit submitted order"}>
              <h4>{thai ? "ปรับรายการที่ส่งแล้ว" : "Change submitted items"}</h4>
              <p>{thai ? "ระบบคำนวณราคาใหม่จากเมนูปัจจุบันเมื่อบันทึก" : "The server recalculates prices from the current menu when you save."}</p>
              {editDraft.map((line, index) => <div className="guest-order__edit-line" key={`${line.itemId}-${index}`}>
                <div className="guest-order__edit-line-heading"><strong>{line.name}</strong><button className="guest-order__secondary" type="button" disabled={busy || editDraft.length <= 1} aria-label={`${thai ? "นำออก" : "Remove"} ${line.name}`} onClick={() => setEditDraft((current) => current.filter((_, row) => row !== index))}>{thai ? "นำออก" : "Remove"}</button></div>
                <div className="guest-order__quantity"><button type="button" aria-label={`${thai ? "ลดจำนวน" : "Decrease"} ${line.name}`} disabled={busy || line.quantity <= 1} onClick={() => setEditDraft((current) => current.map((item, row) => row === index ? { ...item, quantity: item.quantity - 1 } : item))}>−</button><span>{line.quantity}</span><button type="button" aria-label={`${thai ? "เพิ่มจำนวน" : "Increase"} ${line.name}`} disabled={busy || line.quantity >= 20} onClick={() => setEditDraft((current) => current.map((item, row) => row === index ? { ...item, quantity: item.quantity + 1 } : item))}>＋</button></div>
                <label><span>{thai ? "คำขอเพิ่มเติม" : "Special request"}</span><textarea rows={2} maxLength={300} value={line.specialInstructions} onChange={(event) => setEditDraft((current) => current.map((item, row) => row === index ? { ...item, specialInstructions: event.target.value } : item))} /></label>
                {menu?.items.find((item) => item.id === line.itemId)?.optionChoices.map((choice) => <label key={choice.id} className="guest-order__edit-takeaway"><input type="checkbox" checked={line.optionChoiceIds.includes(choice.id)} disabled={busy}
                  onChange={(event) => setEditDraft((current) => current.map((item, row) => row === index ? { ...item, optionChoiceIds: event.target.checked ? [...item.optionChoiceIds, choice.id] : item.optionChoiceIds.filter((id) => id !== choice.id) } : item))} />
                  {choice.name} · {formatPrice(choice.addPriceSatang, locale)}</label>)}
                <label className="guest-order__edit-takeaway"><input type="checkbox" checked={line.takeaway} onChange={(event) => setEditDraft((current) => current.map((item, row) => row === index ? { ...item, takeaway: event.target.checked } : item))} /> {thai ? "นำกลับ" : "Takeaway"}</label>
              </div>)}
              <div className="guest-order__edit-add">
                <label><span>{thai ? "เพิ่มรายการจากเมนู" : "Add a menu item"}</span><select value={newEditItemId} onChange={(event) => setNewEditItemId(event.target.value)}>
                  <option value="">{thai ? "เลือกรายการ" : "Choose an item"}</option>
                  {menu?.items.filter((item) => item.available && !item.soldOut && item.orderable && !editDraft.some((line) => line.itemId === item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></label>
                <button className="guest-order__secondary" type="button" disabled={busy || !newEditItemId || editDraft.length >= 30} onClick={() => {
                  const item = menu?.items.find((candidate) => candidate.id === newEditItemId);
                  if (!item) return;
                  setEditDraft((current) => [...current, { itemId: item.id, name: item.name, quantity: 1, specialInstructions: "", takeaway: false, optionChoiceIds: [] }]);
                  setNewEditItemId("");
                }}>{thai ? "เพิ่ม" : "Add"}</button>
              </div>
              {editDraft.length === 0 && <p role="alert">{thai ? "อย่างน้อยหนึ่งรายการต้องอยู่ในคำสั่งซื้อ หากต้องการนำออกทั้งหมด ให้ยกเลิกรายการ" : "Keep at least one item. Cancel the order to remove everything."}</p>}
              <div className="guest-order__submitted-actions">
                <button className="guest-order__primary" type="button" disabled={busy || editDraft.length === 0} onClick={() => void saveOrderEdit(order)}>{busy ? (thai ? "กำลังบันทึก…" : "Saving…") : (thai ? "บันทึกการแก้ไข" : "Save changes")}</button>
                <button className="guest-order__secondary" type="button" disabled={busy} onClick={() => { setEditingOrderId(""); setEditDraft([]); setNewEditItemId(""); }}>{thai ? "ยกเลิกการแก้ไข" : "Stop editing"}</button>
              </div>
            </div>}
          </article>)}</div>
          <p className="guest-order__summary-total"><span>{thai ? "ยอดรายการที่ส่งแล้ว" : "Submitted items"}</span><strong>{formatPrice(orders.totalSatang, locale)}</strong></p>
        </> : <p>{thai ? "ยังไม่มีรายการที่ส่งแล้ว" : "No submitted items yet."}</p>}
      </section>
      {table.synthetic && <section className="guest-order__services" aria-labelledby="guest-service-title">
        <p className="guest-order__eyebrow">{thai ? "บริการที่โต๊ะ" : "TABLE SERVICE"}</p>
        <h2 id="guest-service-title">{thai ? "ต้องการความช่วยเหลือเพิ่มเติมไหม" : "Would you like anything else?"}</h2>
        <p>{thai ? "สั่งน้ำได้เมื่อมีรายการเผยแพร่ในเมนู โดยใช้ราคาที่แสดง · จานและช้อนส้อมเพิ่มเติมไม่มีค่าใช้จ่าย" : "Order water only from a published menu item at its listed price. Additional plates and utensils are free."}</p>
        <div className="guest-order__service-actions">
          {serviceTypes.map((type) => <button key={type} type="button" disabled={serviceBusy !== null}
            onClick={() => void requestService(type)}>
            {serviceBusy === type ? (thai ? "กำลังส่ง…" : "Sending…") : serviceLabel(type, locale)}
          </button>)}
          {policyAction("ice", restaurantSettings?.icePolicy)}
          {policyAction("takeaway_packaging", restaurantSettings?.takeawayPackagingPolicy)}
        </div>
        <p id="guest-service-policy-note" className="guest-order__sample">{thai ? "คำขอน้ำแข็งและบรรจุภัณฑ์จะแสดงเมื่อเจ้าของเผยแพร่นโยบายแล้ว หากเป็นรายการคิดเงิน ระบบจะเพิ่มผ่านเมนูและคิดราคาจากเมนูที่เผยแพร่" : "Ice and takeaway packaging are available only after an owner publishes a policy. Charged items are added through the menu and priced from its published version."}</p>
        {serviceError && <div className="guest-order__error" role="alert"><span>{serviceError}</span><button className="guest-order__secondary" type="button" onClick={() => void refreshServiceRequests()}>{thai ? "โหลดสถานะคำขออีกครั้ง" : "Refresh request status"}</button></div>}
        {serviceNotice && <p className="guest-order__notice" role="status">{serviceNotice}</p>}
        {serviceRequests?.requests.length ? <ul className="guest-order__service-history" aria-label={thai ? "สถานะคำขอ" : "Request status"}>
          {serviceRequests.requests.map((request) => <li key={request.id}>
            <span>{serviceLabel(request.type, locale)}{request.quantity > 1 ? ` × ${request.quantity}` : ""}</span>
            <strong>{serviceStatus(request.status, request.pricingState, locale)}</strong>
          </li>)}
        </ul> : null}
      </section>}
      {notice && <p className="guest-order__notice" role="status">{notice}</p>}{error && <p className="guest-order__error" role="alert">{error}</p>}
      <section className="guest-order__checkout" aria-label={thai ? "ยืนยันรายการใหม่" : "Submit new items"}><div><strong>{thai ? "รายการใหม่" : "New items"}</strong><span>{cartLines.reduce((count, line) => count + line.quantity, 0)} {thai ? "ชิ้น" : "items"}</span><strong>{formatPrice(totalSatang, locale)}</strong></div><button type="button" disabled={!cartLines.length || busy} onClick={() => void submit()}>{busy ? (thai ? "กำลังส่ง…" : "Sending…") : (thai ? "ส่งรายการให้พนักงาน" : "Send order")}</button></section>
    </>}
    {table?.synthetic !== false && <p className="guest-order__notice">{thai ? "นี่คือระบบสาธิตในเครื่อง ไม่ส่งรายการไปยังร้านจริง" : "This is a local demonstration. Orders are not sent to the restaurant."}</p>}
  </main>;
}

const serviceTypes = ["assistance", "plates", "utensils", "bill"] as const;
type GuestServiceType = "assistance" | "ice" | "plates" | "utensils" | "takeaway_packaging" | "bill";

function menuItemUnitPrice(item: PublicMenuItem, selectedIds: string[]) {
  const selected = new Set(selectedIds);
  return item.priceSatang + item.optionChoices.reduce((sum, choice) => sum + (selected.has(choice.id) ? choice.addPriceSatang : 0), 0);
}

function serviceLabel(type: GuestServiceType, locale: Locale) {
  const labels: Record<GuestServiceType, { th: string; en: string }> = {
    assistance: { th: "ขอความช่วยเหลือ", en: "Ask for assistance" },
    ice: { th: "ขอน้ำแข็ง", en: "Request ice" },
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
