import { useEffect, useRef, useState, type FormEvent } from "react";
import { GUEST_ORDER_BODY_MAX_BYTES, GuestOrderInputSchema, type AdminSession, type DiningTable, type GuestOrderInput, type PublicMenuItem } from "../../../packages/contracts/src";
import {
  createDiningTable, createTableCompatibility, createZone, editDiningTable,
  editTableCompatibility, editZone, getZoneLayoutForCurrentSession, getZoneLayoutInScope,
  getProtectedStaffDiningSessions, submitProtectedStaffDiningOrder, type ZoneLayoutScope,
} from "../../../src/client/zone-layout-api";
import type { AdminZoneLayout } from "../../../packages/contracts/src";
import { fetchAllPublicMenu } from "../../../src/client/public-api";

export function ZoneManagement({ session }: { session: AdminSession }) {
  const [scope, setScope] = useState<ZoneLayoutScope | null>(null);
  const [layout, setLayout] = useState<AdminZoneLayout | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tableQr, setTableQr] = useState<{ zoneId: string; displayId: string; url: string; dataUrl: string; synthetic: boolean } | null>(null);
  const localQrPreviewAllowed = typeof window !== "undefined"
    && ["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname);

  async function reload() {
    setError("");
    if (!scope) return;
    try { setLayout(await getZoneLayoutInScope(scope)); }
    catch { setError(scope === "synthetic" ? "โหลดผังที่นั่งไม่ได้ กรุณาตรวจสิทธิ์และลองใหม่" : "โหลดผัง actual ที่ได้รับการป้องกันไม่ได้ กรุณาตรวจสิทธิ์และความพร้อมใช้งาน"); }
    finally { setLoading(false); }
  }
  useEffect(() => { let active = true; void getZoneLayoutForCurrentSession().then((result) => {
    if (active) { setScope(result.scope); setLayout(result.layout); }
  })
    .catch(() => { if (active) setError("โหลดผังที่นั่งไม่ได้ กรุณาตรวจสิทธิ์และลองใหม่"); })
    .finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await reload(); setNotice(success); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกผังไม่ได้"); }
    finally { setBusy(false); }
  }
  async function addZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    if (!scope) return;
    await run(() => createZone({ prefix: String(form.get("prefix")).trim().toUpperCase(), nameTh: form.get("nameTh"), nameEn: form.get("nameEn"), capacity: Number(form.get("capacity")) }, session.csrfToken, scope), scope === "synthetic" ? "เพิ่มโซนตัวอย่างแล้ว" : "เพิ่มโซน actual แล้ว");
    element.reset();
  }
  async function addTable(event: FormEvent<HTMLFormElement>, zoneId: string) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    if (!scope) return;
    await run(() => createDiningTable(zoneId, { tableNumber: Number(form.get("tableNumber")), capacity: Number(form.get("capacity")), layoutX: Number(form.get("layoutX")), layoutY: Number(form.get("layoutY")) }, session.csrfToken, scope), "เพิ่มโต๊ะและตัวระบุ QR ถาวรแล้ว");
    element.reset();
  }
  async function saveZone(event: FormEvent<HTMLFormElement>, zone: NonNullable<typeof layout>["zones"][number]) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    if (!scope) return;
    await run(() => editZone(zone.id, { expectedRevision: zone.revision, prefix: String(form.get("prefix")).trim().toUpperCase(), nameTh: form.get("nameTh"), nameEn: form.get("nameEn"), capacity: Number(form.get("capacity")), active: form.get("active") === "on" }, session.csrfToken, scope), "บันทึกการตั้งค่าโซนแล้ว");
  }
  async function saveTable(event: FormEvent<HTMLFormElement>, table: DiningTable) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    if (!scope) return;
    await run(() => editDiningTable(table.id, { expectedRevision: table.revision, capacity: Number(form.get("capacity")), layoutX: Number(form.get("layoutX")), layoutY: Number(form.get("layoutY")) }, session.csrfToken, scope), `บันทึก ${table.displayId} แล้ว`);
  }
  async function showTableQr(zoneId: string, table: DiningTable) {
    setError(""); setNotice(""); setTableQr(null);
    if (!localQrPreviewAllowed) {
      if (table.synthetic) setError("QR ตัวอย่างแสดงได้เฉพาะในเครื่อง loopback");
      else setNotice("QR actual ยังรอการกำหนดและตรวจสอบ public origin ที่อนุมัติก่อนส่งออก");
      return;
    }
    try {
      const { toDataURL } = await import("qrcode");
      const url = new URL(`/order/${table.qrLocator}`, window.location.origin).href;
      const dataUrl = await toDataURL(url, {
        errorCorrectionLevel: "Q", margin: 2, width: 480, color: { dark: "#263B2A", light: "#FFFFFFFF" },
      });
      setTableQr({ zoneId, displayId: table.displayId, url, dataUrl, synthetic: table.synthetic });
    } catch { setError("สร้าง QR โต๊ะไม่ได้ กรุณาลองอีกครั้ง"); }
  }
  async function addCompatibility(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    if (!scope) return;
    await run(() => createTableCompatibility({ tableId: form.get("tableId"), compatibleTableId: form.get("compatibleTableId") }, session.csrfToken, scope), "บันทึกคู่โต๊ะที่ต่อกันได้แล้ว");
    element.reset();
  }

  const tables = layout?.zones.flatMap((zone) => zone.tables) ?? [];
  return <section className="admin-view admin-zone-management">
    <header className="admin-page-heading"><p className="admin-kicker">WP-09 · {scope === "protected_actual" ? "พื้นที่กำหนดค่าที่ได้รับการป้องกัน"
      : scope === "synthetic" ? "พื้นที่ตัวอย่างในเครื่อง" : "กำลังยืนยันขอบเขตข้อมูล"}</p><h1>โซนและผังโต๊ะ</h1><p>{scope === "protected_actual"
      ? "แก้ไขการตั้งค่าผัง actual ได้ผ่านเซสชันที่ได้รับอนุญาตเท่านั้น; การสั่งงานร้านยังไม่เปิดใช้งานจากหน้านี้"
      : scope === "synthetic" ? "สร้างโซน โต๊ะ และคู่โต๊ะที่ต่อกันได้ ข้อมูลทั้งหมดเป็น synthetic; ยังไม่สะท้อนผังหรือความจุจริงของร้าน"
        : "กำลังตรวจสอบสิทธิ์และแหล่งข้อมูลก่อนเปิดเครื่องมือผังโต๊ะ"}</p></header>
    {error && <p className="admin-alert" role="alert">{error}</p>}{notice && <p className="admin-success" role="status">{notice}</p>}
    {loading ? <p className="admin-inline-loading" role="status">กำลังโหลดผัง…</p> : scope === null ? <p className="admin-empty-state" role="status">ข้อมูลผังยังไม่พร้อมใช้งานในเซสชันนี้</p> : <>
      <form className="admin-zone-create" onSubmit={(event) => void addZone(event)}>
        <h2>เพิ่มโซน</h2><label>รหัสโซน<input name="prefix" required maxLength={8} pattern="[A-Za-z0-9]{1,8}" placeholder="เช่น A" /></label>
        <label>ชื่อภาษาไทย<input name="nameTh" required maxLength={100} /></label><label>ชื่อภาษาอังกฤษ<input name="nameEn" required maxLength={100} /></label>
        <label>ขีดจำกัดความจุสำหรับการจอง<input name="capacity" type="number" min={1} max={100} defaultValue={scope === "synthetic" ? 4 : undefined} required /></label>
        <button type="submit" disabled={busy}>{scope === "synthetic" ? "เพิ่มโซนตัวอย่าง" : "เพิ่มโซน"}</button>
      </form>
      {layout?.zones.length === 0 && <p className="admin-empty-state">{scope === "synthetic" ? "ยังไม่มีโซนตัวอย่าง" : "ยังไม่มีโซนที่กำหนดค่าไว้"}</p>}
      <div className="admin-zone-list">{layout?.zones.map((zone) => <article className="admin-zone-card" key={zone.id}>
        <header><div><p className="admin-kicker">{zone.prefix} · revision {zone.revision}</p><h2>{zone.nameTh}</h2><p>{zone.nameEn} · ความจุจอง {zone.capacity} · {zone.active ? "เปิดใช้" : "ปิดใช้"}</p></div><span className="admin-synthetic-tag">{scope === "synthetic" ? "synthetic" : "protected actual"}</span></header>
        <form className="admin-zone-edit" onSubmit={(event) => void saveZone(event, zone)}>
          <label>รหัส<input name="prefix" defaultValue={zone.prefix} required maxLength={8} pattern="[A-Za-z0-9]{1,8}" readOnly={zone.tables.length > 0} /></label>
          <label>ชื่อไทย<input name="nameTh" defaultValue={zone.nameTh} required maxLength={100} /></label>
          <label>ชื่ออังกฤษ<input name="nameEn" defaultValue={zone.nameEn} required maxLength={100} /></label>
          <label>ขีดจำกัดความจุ<input name="capacity" type="number" min={1} max={100} defaultValue={zone.capacity} required /></label>
          <label className="admin-zone-checkbox"><input name="active" type="checkbox" defaultChecked={zone.active} /> เปิดโซน</label>
          <button type="submit" disabled={busy}>บันทึกโซน</button>
        </form>
        {zone.tables.length > 0 && <div className="admin-floor-map" role="group" aria-label={`ผังโต๊ะ ${zone.nameTh}`}>
          {zone.tables.map((table) => <span key={table.id} className="admin-floor-table" style={{ left: `${table.layoutX}%`, top: `${table.layoutY}%` }} aria-label={`${table.displayId}, ${table.capacity} seats, ${table.status}`}>
            {table.displayId}<small>{table.capacity} ที่นั่ง</small>
          </span>)}
        </div>}
        <form className="admin-zone-table-create" onSubmit={(event) => void addTable(event, zone.id)}>
          <h3>เพิ่มโต๊ะใน {zone.prefix}</h3><label>หมายเลขโต๊ะ<input name="tableNumber" type="number" min={1} max={9999} required /></label>
          <label>ความจุ<input name="capacity" type="number" min={1} max={30} defaultValue={scope === "synthetic" ? 2 : undefined} required /></label>
          <label>ตำแหน่ง X (%)<input name="layoutX" type="number" min={0} max={100} defaultValue={scope === "synthetic" ? 50 : undefined} required /></label>
          <label>ตำแหน่ง Y (%)<input name="layoutY" type="number" min={0} max={100} defaultValue={scope === "synthetic" ? 50 : undefined} required /></label>
          <button type="submit" disabled={busy || !zone.active}>เพิ่มโต๊ะ</button>
        </form>
        <div className="admin-zone-table-list">{zone.tables.map((table) => <form key={table.id} onSubmit={(event) => void saveTable(event, table)}>
          <strong>{table.displayId}</strong><span>{table.status} · QR {table.qrLocator.slice(0, 8)}…</span>
          <label>ที่นั่ง<input name="capacity" type="number" min={1} max={30} defaultValue={table.capacity} /></label>
          <label>X<input name="layoutX" type="number" min={0} max={100} defaultValue={table.layoutX} /></label>
          <label>Y<input name="layoutY" type="number" min={0} max={100} defaultValue={table.layoutY} /></label>
          {localQrPreviewAllowed
            ? <button type="button" disabled={busy} onClick={() => void showTableQr(zone.id, table)}>แสดง QR {table.displayId}</button>
            : table.synthetic
              ? <p role="status">QR ตัวอย่างแสดงได้เฉพาะในเครื่อง loopback</p>
              : <p role="status">QR export pending · ต้องตรวจสอบ public origin ที่อนุมัติก่อน</p>}
          <button type="submit" disabled={busy}>บันทึกผัง</button>
        </form>)}</div>
        {tableQr?.zoneId === zone.id && <aside className="admin-table-qr" aria-label={`QR ถาวรสำหรับโต๊ะ ${tableQr.displayId}`}>
          <h3>QR ถาวรสำหรับ {tableQr.displayId}</h3>
          {tableQr.synthetic && <p><strong>QR ทดสอบเท่านั้น · SYNTHETIC / NOT FOR PRODUCTION</strong></p>}
          {!tableQr.synthetic && <p>QR ถาวรสำหรับการตั้งค่า; การสั่งผ่าน QR ยังรอการตรวจรับการทำงานจริง</p>}
          <p>พิมพ์ซ้ำได้โดยใช้ตัวระบุเดิม · ใช้สั่งได้เมื่อโต๊ะมีเซสชันที่เปิดอยู่</p>
          <img className="admin-table-qr__image" src={tableQr.dataUrl} alt={`QR สั่งอาหารสำหรับโต๊ะ ${tableQr.displayId}`} />
          <code className="admin-table-qr__url">{tableQr.url}</code>
          <div className="admin-table-qr__actions">
            <a href={tableQr.dataUrl} download={`nonna-${tableQr.synthetic ? "synthetic-" : ""}table-${tableQr.displayId}.png`}>ดาวน์โหลด PNG</a>
            <button type="button" onClick={() => window.print()}>พิมพ์ QR {tableQr.displayId}</button>
          </div>
        </aside>}
      </article>)}</div>
      {tables.length > 1 && <section className="admin-compatibility">
        <h2>กำหนดคู่โต๊ะที่เชื่อมกันได้</h2><p>ใช้ได้เฉพาะโต๊ะว่างในโซนเดียวกัน; การจัดกลุ่มขณะให้บริการจะถูกควบคุมในงาน dining session</p>
        <form onSubmit={(event) => void addCompatibility(event)}><label>โต๊ะ<input name="tableId" list="zone-table-options" required /></label><label>โต๊ะที่ต่อกัน<input name="compatibleTableId" list="zone-table-options" required /></label>
          <datalist id="zone-table-options">{tables.map((table) => <option key={table.id} value={table.id}>{table.displayId}</option>)}</datalist><button type="submit" disabled={busy}>เพิ่มคู่โต๊ะ</button>
        </form>
        <ul>{layout?.compatibility.map((edge) => <li key={edge.id}>{[
          tables.find((table) => table.id === edge.firstTableId)?.displayId ?? edge.firstTableId,
          tables.find((table) => table.id === edge.secondTableId)?.displayId ?? edge.secondTableId,
        ].sort().join(" ↔ ")} · {edge.active ? "active" : "inactive"}
          {edge.active && <button type="button" disabled={busy} onClick={() => void run(() => editTableCompatibility(edge.id, { expectedRevision: edge.revision, active: false }, session.csrfToken, scope), "ปิดคู่โต๊ะแล้ว")}>ปิดคู่โต๊ะ</button>}</li>)}</ul>
      </section>}
    </>}
  </section>;
}

type StaffOrderLine = GuestOrderInput["items"][number];

export function ProtectedStaffOrderManagement({ session }: { session: AdminSession }) {
  const [sessions, setSessions] = useState<Array<{
    id: string; partySize: number; openedAt: string; revision: number;
    tables: Array<{ displayId: string; zoneName: string }>;
  }>>([]);
  const [menuItems, setMenuItems] = useState<PublicMenuItem[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [lines, setLines] = useState<StaffOrderLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([getProtectedStaffDiningSessions(), fetchAllPublicMenu("th-TH")]).then(([actualSessions, menu]) => {
      if (menu.syntheticContent || menu.items.some((item) => item.synthetic)) {
        throw new Error("เมนูมีข้อมูล synthetic ปะปน จึงปิดการสั่ง actual ไว้");
      }
      const eligibleItems = menu.items.filter((item) => item.orderable && item.available && !item.soldOut);
      if (active) {
        setSessions(actualSessions.sessions);
        setSelectedSessionId(actualSessions.sessions[0]?.id ?? "");
        setMenuItems(eligibleItems);
        setSelectedItemId(eligibleItems[0]?.id ?? "");
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "โหลดเซสชันและเมนู actual ไม่ได้");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function addItem() {
    setError("");
    const item = menuItems.find((candidate) => candidate.id === selectedItemId);
    if (!item) return;
    const existing = lines.find((line) => line.itemId === item.id);
    if (existing) {
      if (existing.quantity >= 20) { setError("รายการหนึ่งสั่งได้ไม่เกิน 20 จาน"); return; }
      setLines(lines.map((line) => line.itemId === item.id ? { ...line, quantity: line.quantity + 1 } : line));
      return;
    }
    if (lines.length >= 30) { setError("เพิ่มรายการได้สูงสุด 30 เมนู"); return; }
    setLines([...lines, { itemId: item.id, quantity: 1, specialInstructions: "", takeaway: false, optionChoiceIds: [] }]);
  }

  function updateLine(itemId: string, update: (line: StaffOrderLine) => StaffOrderLine) {
    setLines((current) => current.map((line) => line.itemId === itemId ? update(line) : line));
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    if (!selectedSessionId || lines.length === 0) { setError("เลือกโต๊ะและเพิ่มรายการอาหารก่อนส่งคำสั่ง"); return; }
    const parsedInput = GuestOrderInputSchema.safeParse({ locale: "th-TH", items: lines });
    if (!parsedInput.success) { setError("ตรวจสอบรายการและหมายเหตุการทำอาหารก่อนส่งคำสั่งอีกครั้ง"); return; }
    if (new TextEncoder().encode(JSON.stringify(parsedInput.data)).byteLength > GUEST_ORDER_BODY_MAX_BYTES) {
      setError("คำสั่งนี้ยาวเกินไป กรุณาย่อหมายเหตุหรือเอารายการออกก่อนส่งอีกครั้ง");
      return;
    }
    try {
      const key = idempotencyKey.current ?? crypto.randomUUID();
      idempotencyKey.current = key;
      setAttempted(true); setBusy(true);
      const receipt = await submitProtectedStaffDiningOrder(selectedSessionId, parsedInput.data, session.csrfToken, key);
      setNotice(`ส่งคำสั่ง actual แล้ว · ${receipt.lineCount} รายการ · ${formatSatang(receipt.totalSatang)}`);
      setLines([]); setAttempted(false); idempotencyKey.current = null;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ส่งคำสั่ง actual ไม่สำเร็จ");
      if (typeof reason === "object" && reason !== null && "status" in reason && (reason.status === 413 || reason.status === 422)) {
        setAttempted(false);
        idempotencyKey.current = null;
      }
    } finally { setBusy(false); }
  }

  return <section className="admin-view admin-staff-orders">
    <header className="admin-page-heading"><p className="admin-kicker">RMS · protected actual operation</p>
      <h1>บันทึกคำสั่งจากพนักงาน</h1>
      <p>ใช้ได้เฉพาะเซสชันโต๊ะ actual ที่เปิดอยู่และโต๊ะยัง occupied; เซิร์ฟเวอร์ตรวจราคาและสถานะเมนูที่เผยแพร่ซ้ำทุกครั้ง</p>
    </header>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {loading ? <p className="admin-inline-loading" role="status">กำลังตรวจสอบเซสชันและเมนูที่เผยแพร่…</p> : <>
      {sessions.length === 0
        ? <p className="admin-empty-state" role="status">ไม่มีเซสชันโต๊ะ actual ที่เปิดอยู่ใน service day นี้</p>
        : menuItems.length === 0
          ? <p className="admin-empty-state" role="status">ยังไม่มีรายการ actual ที่เผยแพร่และสั่งได้</p>
          : <form onSubmit={(event) => void submitOrder(event)}>
            <label>โต๊ะและเซสชัน
              <select value={selectedSessionId} disabled={attempted || busy} onChange={(event) => setSelectedSessionId(event.target.value)}>
                {sessions.map((item) => <option key={item.id} value={item.id}>
                  {item.tables.map((table) => `${table.zoneName} ${table.displayId}`).join(", ")} · {item.partySize} คน
                </option>)}
              </select>
            </label>
            <label>เมนูที่เผยแพร่
              <select aria-label="เมนูที่เผยแพร่" value={selectedItemId} disabled={attempted || busy} onChange={(event) => setSelectedItemId(event.target.value)}>
                {menuItems.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatSatang(item.priceSatang)}</option>)}
              </select>
            </label>
            <button type="button" disabled={attempted || busy} onClick={addItem}>เพิ่มรายการ</button>
            {lines.length > 0 && <div className="admin-staff-order-lines">
              {lines.map((line) => {
                const item = menuItems.find((candidate) => candidate.id === line.itemId);
                if (!item) return null;
                return <fieldset key={line.itemId} disabled={attempted || busy}>
                  <legend>{item.name} · {formatSatang(item.priceSatang)}</legend>
                  <label>จำนวน<input type="number" min={1} max={20} value={line.quantity} onChange={(event) => {
                    const quantity = Number(event.target.value);
                    if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 20) updateLine(line.itemId, (current) => ({ ...current, quantity }));
                  }} /></label>
                  {item.optionChoices.map((choice) => <label key={choice.id}>
                    <input type="checkbox" checked={line.optionChoiceIds.includes(choice.id)} onChange={(event) => updateLine(line.itemId, (current) => ({
                      ...current,
                      optionChoiceIds: event.target.checked
                        ? [...current.optionChoiceIds, choice.id]
                        : current.optionChoiceIds.filter((id) => id !== choice.id),
                    }))} /> {choice.name} +{formatSatang(choice.addPriceSatang)}
                  </label>)}
                  <label>หมายเหตุการทำอาหาร<input maxLength={300} value={line.specialInstructions} onChange={(event) => updateLine(line.itemId, (current) => ({ ...current, specialInstructions: event.target.value }))} /></label>
                  <label><input type="checkbox" checked={line.takeaway} onChange={(event) => updateLine(line.itemId, (current) => ({ ...current, takeaway: event.target.checked }))} /> ใส่ห่อกลับบ้าน</label>
                  <button type="button" onClick={() => setLines((current) => current.filter((entry) => entry.itemId !== line.itemId))}>นำรายการออก</button>
                </fieldset>;
              })}
            </div>}
            <button type="submit" disabled={busy || lines.length === 0}>{busy ? "กำลังส่ง…" : attempted ? "ลองส่งคำสั่งเดิมอีกครั้ง" : "ส่งคำสั่งไปยังครัวและเครื่องดื่ม"}</button>
          </form>}
    </>}
  </section>;
}

function formatSatang(amount: number) {
  return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" }).format(amount / 100);
}
