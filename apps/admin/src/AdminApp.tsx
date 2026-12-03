import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, CalendarDays, ChartNoAxesCombined, ChevronLeft, CircleHelp, FileText,
  Images, Languages, LayoutDashboard, Leaf, LogOut, Megaphone, Menu as MenuIcon,
  Map as MapIcon, MessageSquare, Settings, ShieldCheck, Users, UtensilsCrossed, ClipboardList, X,
} from "lucide-react";
import type { AdminMenuCategory, AdminMenuItem, AdminMenuResponse, AdminMediaResponse, AdminOverview, AdminPageRecord, AdminSession, AdminWebsiteNavigation, ContentBlock, DevelopmentAccount, WebsiteNavigationSettings } from "../../../packages/contracts/src";
import { ResponsivePhoto } from "../../../packages/ui/src";
import { mediaManifest } from "../../../src/media/manifest";
import {
  createAdminMenuItem,
  createAdminMenuCategory,
  createAdminPage,
  createDevelopmentSession,
  editAdminMenuItem,
  editAdminMenuCategory,
  editAdminPage,
  endAdminSession,
  getAdminMedia,
  getAdminPages,
  getAdminPageRevisions,
  setAdminMediaArchived,
  getAdminMenu,
  getAdminMenuRevisions,
  getAdminMenuCategoryRevisions,
  getMenuEditorData,
  getAdminOverview,
  getAdminSession,
  getDevelopmentAccounts,
  isLocalDevelopmentBrowser,
  createAdminMediaUpload,
  transferAdminMediaUpload,
  finalizeAdminMediaUpload,
  cancelAdminMediaUpload,
  reviewAdminMedia,
  adminMediaPreviewUrl,
  rollbackAdminMenuItem,
  rollbackAdminPage,
  transitionAdminPage,
  updateAdminMedia,
  transitionAdminMenuItem,
  transitionAdminMenuCategory,
  type MenuEditorData,
  type MenuEditorSource,
} from "../../../src/client/admin-api";
import { prepareBrowserImage, type PreparedBrowserImage } from "../../../src/client/prepare-media-upload";
import { PublicApiError } from "../../../src/client/public-api";
import { ReservationManagement } from "./ReservationManagement";
import { FeedbackManagement } from "./FeedbackManagement";
import { ContactManagement } from "./ContactManagement";
import { ConfigurationManagement } from "./ConfigurationManagement";
import { RestaurantSettingsManagement } from "./RestaurantSettingsManagement";
import { UserManagement } from "./UserManagement";
import { EmployeeManagement } from "./EmployeeManagement";
import { EmployeePinSignIn } from "../../../src/components/EmployeePinSignIn";
import { ProtectedSignIn } from "./ProtectedSignIn";
import { AccountAccessPanel } from "./AccountAccessPanel";
import { ProtectedStaffOrderManagement, ZoneManagement } from "./ZoneManagement";
import { MarketingWorkspace } from "./MarketingWorkspace";
import { ContentCalendar } from "./ContentCalendar";
import { getAdminWebsiteNavigation, saveWebsiteNavigationDraft, transitionWebsiteNavigation, verifyWebsiteNavigation } from "../../../src/client/business-settings-api";
const AnalyticsDashboard = lazy(() => import("./AnalyticsDashboard").then((module) => ({ default: module.AnalyticsDashboard })));
const SystemHealthView = lazy(() => import("./SystemHealth").then((module) => ({ default: module.SystemHealth })));
const PrivacyManagementView = lazy(() => import("./PrivacyManagement").then((module) => ({ default: module.PrivacyManagement })));
import "./admin.css";

type Section = "Overview" | "Website" | "Pages" | "Digital Menu" | "Media Studio" | "Reservations" | "Staff Orders" | "Employees" | "Zones and Tables" | "Marketing" | "Content Calendar" | "Content Studio" | "Analytics" | "Customer Feedback" | "Contact Inbox" | "Translations" | "Users and Permissions" | "Privacy & Data" | "Settings" | "System Health";
const menuSections: { name: Section; icon: typeof LayoutDashboard; ready: boolean }[] = [
  { name: "Overview", icon: LayoutDashboard, ready: true },
  { name: "Website", icon: Leaf, ready: true },
  { name: "Pages", icon: FileText, ready: true },
  { name: "Digital Menu", icon: UtensilsCrossed, ready: true },
  { name: "Media Studio", icon: Images, ready: true },
  { name: "Reservations", icon: CalendarDays, ready: true },
  { name: "Staff Orders", icon: ClipboardList, ready: true },
  { name: "Employees", icon: Users, ready: true },
  { name: "Zones and Tables", icon: MapIcon, ready: true },
  { name: "Marketing", icon: Megaphone, ready: true },
  { name: "Content Calendar", icon: CalendarDays, ready: true },
  { name: "Content Studio", icon: FileText, ready: true },
  { name: "Analytics", icon: ChartNoAxesCombined, ready: true },
  { name: "Customer Feedback", icon: MessageSquare, ready: true },
  { name: "Translations", icon: Languages, ready: true },
  { name: "Contact Inbox", icon: MessageSquare, ready: true },
  { name: "Users and Permissions", icon: Users, ready: true },
  { name: "Privacy & Data", icon: ShieldCheck, ready: true },
  { name: "Settings", icon: Settings, ready: true },
  { name: "System Health", icon: Activity, ready: true },
];
const mediaById = new Map(mediaManifest.assets.map((asset) => [asset.id, asset]));

export function AdminApp() {
  const localDevelopment = isLocalDevelopmentBrowser();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [accounts, setAccounts] = useState<DevelopmentAccount[]>([]);
  const [section, setSection] = useState<Section>(() => {
    const target = new URLSearchParams(window.location.search).get("section");
    return target === "privacy" ? "Privacy & Data" : target === "system-health" ? "System Health" : "Overview";
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    void getAdminSession().then(setSession).catch(async (reason: unknown) => {
      if (reason instanceof PublicApiError && reason.status === 401) {
        if (localDevelopment) {
          try { setAccounts(await getDevelopmentAccounts()); }
          catch { setError("บัญชีพัฒนาสังเคราะห์เปิดได้เฉพาะในเครื่องพัฒนาเท่านั้น"); }
        }
      } else {
        setError("เชื่อมต่อพื้นที่จัดการไม่ได้ ลองโหลดหน้าใหม่อีกครั้ง");
      }
    }).finally(() => setLoading(false));
  }, [localDevelopment]);

  async function signIn(userId: string) {
    setSigningIn(true);
    setError("");
    try { setSession(await createDevelopmentSession(userId)); }
    catch { setError("เปิดบัญชีพัฒนานี้ไม่ได้ ลองอีกครั้ง"); }
    finally { setSigningIn(false); }
  }

  async function signOut() {
    if (!session) return;
    try { await endAdminSession(session.csrfToken); }
    finally {
      setSession(null);
      setAccounts(localDevelopment ? await getDevelopmentAccounts().catch(() => []) : []);
    }
  }

  if (loading) return <main className="admin-loading" role="status">กำลังตรวจสอบบัญชี…</main>;
  if (!session) return localDevelopment
    ? <DevSignIn accounts={accounts} error={error} busy={signingIn} onSignIn={signIn} onAuthenticated={setSession} />
    : <ProtectedSignIn error={error} onAuthenticated={setSession} />;

  const canAccessPrivacy = localDevelopment
    ? session.user.role === "owner"
    : (session.user.role === "owner" || session.user.role === "manager") && can(session, "privacy:read");

  return (
    <div className="admin-app">
      <a className="admin-skip" href="#admin-main">ข้ามไปยังเนื้อหาหลัก</a>
      <header className="admin-topbar">
        <button className="admin-icon-button admin-sidebar-toggle" type="button" aria-label={sidebarOpen ? "ปิดเมนูจัดการ" : "เปิดเมนูจัดการ"} aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>
          {sidebarOpen ? <X /> : <MenuIcon />}
        </button>
        <a className="admin-brand" href="/admin/">
          <span className="admin-brand__seal"><Leaf aria-hidden="true" /></span>
          <span><strong>NONNA</strong><small>พื้นที่จัดการ</small></span>
        </a>
        <div className="admin-topbar__right">
          <span className="admin-local-pill"><i />{localDevelopment ? "LOCAL · SYNTHETIC DATA" : "PROTECTED SESSION"}</span>
          <span className="admin-user-chip"><b>{session.user.displayName}</b><small>{roleName[session.user.role]}</small></span>
          <button className="admin-icon-button" type="button" aria-label="ออกจากบัญชี" onClick={() => void signOut()}><LogOut /></button>
        </div>
      </header>

      <div className="admin-layout">
        <aside className={`admin-sidebar${sidebarOpen ? " is-open" : ""}`}>
          <p className="admin-sidebar__label">พื้นที่ทำงาน</p>
          <nav aria-label="เมนูจัดการ">
            {menuSections.filter((item) => item.name === "Employees" ? can(session, "employees:read") : item.name === "Staff Orders" ? !localDevelopment && can(session, "dining:write") : item.name === "Zones and Tables" ? can(session, "zones:read") : item.name === "Settings" ? can(session, "settings:read") : item.name === "Contact Inbox" ? can(session, "contacts:read") : item.name === "System Health" ? can(session, "system:health:read") || can(session, "rms:notifications:manage") : item.name === "Users and Permissions" ? session.user.role === "owner" : item.name === "Privacy & Data" ? canAccessPrivacy : true).map(({ name, icon: Icon, ready }) => (
              <button key={name} type="button" className={`admin-nav-item${section === name ? " is-active" : ""}`} aria-current={section === name ? "page" : undefined}
                onClick={() => { setSection(name); setSidebarOpen(false); }}>
                <Icon aria-hidden="true" size={18} />
                <span>{name}</span>
                {!ready && <small>เร็ว ๆ นี้</small>}
              </button>
            ))}
          </nav>
          <div className="admin-sidebar__footer"><ShieldCheck aria-hidden="true" size={16} /><span>{localDevelopment ? "ข้อมูลทดสอบในเครื่อง" : "พื้นที่เข้าถึงที่ได้รับการป้องกัน"}</span></div>
        </aside>

        {sidebarOpen && <button className="admin-sidebar-scrim" type="button" aria-label="ปิดเมนู" onClick={() => setSidebarOpen(false)} />}
        <main id="admin-main" className="admin-main">
          {section === "Overview" && <Overview session={session} />}
          {section === "Website" && (can(session, "content:read") ? <WebsiteWorkspace session={session} onNavigate={(target) => setSection(target)} /> : <RestrictedSection name="Website" />)}
          {section === "Pages" && (can(session, "content:read") ? <PagesCMS session={session} /> : <RestrictedSection name="Pages" />)}
          {section === "Digital Menu" && <MenuManagement session={session} />}
          {section === "Marketing" && (can(session, "campaigns:read") ? <MarketingWorkspace session={session} /> : <RestrictedSection name="Marketing" />)}
          {section === "Content Calendar" && (can(session, "campaigns:read") ? <ContentCalendar session={session} /> : <RestrictedSection name="Content Calendar" />)}
          {section === "Content Studio" && (can(session, "campaigns:read") ? <ContentCalendar session={session} mode="studio" /> : <RestrictedSection name="Content Studio" />)}
          {section === "Analytics" && (can(session, "analytics:read") ? <Suspense fallback={<main className="admin-loading" role="status">กำลังเปิดข้อมูลวิเคราะห์…</main>}><AnalyticsDashboard session={session} /></Suspense> : <RestrictedSection name="Analytics" />)}
          {section === "Reservations" && (can(session, "reservations:read") ? <ReservationManagement session={session} /> : <RestrictedSection name="Reservations" />)}
          {section === "Staff Orders" && (can(session, "dining:write") ? <ProtectedStaffOrderManagement session={session} /> : <RestrictedSection name="Staff Orders" />)}
          {section === "Employees" && (can(session, "employees:read") ? <EmployeeManagement session={session} /> : <RestrictedSection name="Employees" />)}
          {section === "Zones and Tables" && (can(session, "zones:read") ? <ZoneManagement session={session} /> : <RestrictedSection name="Zones and Tables" />)}
          {section === "Customer Feedback" && (can(session, "feedback:aggregate") || can(session, "feedback:read") ? <FeedbackManagement session={session} /> : <RestrictedSection name="Customer Feedback" />)}
          {section === "Translations" && (can(session, "content:read") ? <PagesCMS session={session} initialLocale="en" translationMode /> : <RestrictedSection name="Translations" />)}
          {section === "Contact Inbox" && (can(session, "contacts:read") ? <ContactManagement session={session} /> : <RestrictedSection name={section} />)}
          {section === "Settings" && (can(session, "settings:read") ? <><RestaurantSettingsManagement session={session} /><ConfigurationManagement session={session} onNavigate={(target) => setSection(target as Section)} /></> : <RestrictedSection name="Settings" />)}
          {section === "Users and Permissions" && (session.user.role === "owner" ? <UserManagement session={session} /> : <RestrictedSection name="Users and Permissions" />)}
          {section === "Privacy & Data" && (canAccessPrivacy ? <Suspense fallback={<main className="admin-loading" role="status">กำลังเปิดเครื่องมือความเป็นส่วนตัว…</main>}><PrivacyManagementView session={session} localDevelopment={localDevelopment} /></Suspense> : <RestrictedSection name="Privacy & Data" />)}
          {section === "Media Studio" && (can(session, "media:read") ? <MediaStudio session={session} /> : <RestrictedSection name="Media Studio" />)}
          {section === "System Health" && (can(session, "system:health:read") || can(session, "rms:notifications:manage") ? <Suspense fallback={<main className="admin-loading" role="status">กำลังตรวจสอบระบบ…</main>}><SystemHealthView session={session} /></Suspense> : <RestrictedSection name="System Health" />)}
          {!menuSections.find((item) => item.name === section)?.ready && <UnavailableSection section={section} />}
        </main>
      </div>
    </div>
  );
}

function DevSignIn({ accounts, error, busy, onSignIn, onAuthenticated }: { accounts: DevelopmentAccount[]; error: string; busy: boolean; onSignIn: (id: string) => void; onAuthenticated: (session: AdminSession) => void }) {
  return (
    <main className="admin-signin">
      <section className="admin-signin__card" aria-labelledby="admin-signin-title">
        <span className="admin-brand__seal"><Leaf aria-hidden="true" /></span>
        <p className="admin-kicker">NONNA · DEVELOPMENT WORKSPACE</p>
        <h1 id="admin-signin-title">พื้นที่จัดการร้าน</h1>
        <p className="admin-signin__intro">บัญชีสังเคราะห์นี้ใช้ทดสอบสิทธิ์และข้อมูลในฐานข้อมูล D1 เฉพาะเครื่องพัฒนา ไม่มีบัญชีจริงหรือข้อมูลลูกค้า</p>
        <EmployeePinSignIn onAuthenticated={onAuthenticated} />
        {error && <p className="admin-alert" role="alert">{error}</p>}
        {accounts.length > 0 ? (
          <div className="admin-signin__accounts" aria-label="เลือกบัญชีสังเคราะห์">
            {accounts.map((account) => (
              <button key={account.id} type="button" disabled={busy} onClick={() => onSignIn(account.id)}>
                <span><b>{account.displayName}</b><small>{roleName[account.role]}</small></span>
                <ChevronLeft aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : <p className="admin-empty-note">ระบบยืนยันตัวตนจริงยังไม่เปิดใช้งานในสภาพแวดล้อมนี้</p>}
        <p className="admin-signin__foot"><CircleHelp aria-hidden="true" size={15} />บัญชีพัฒนาไม่สามารถใช้บน staging หรือ production</p>
      </section>
    </main>
  );
}

function Overview({ session }: { session: AdminSession }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { void getAdminOverview().then(setData).catch(() => setError(true)); }, []);
  return (
    <section className="admin-view">
      <PageHeading eyebrow="ภาพรวมในเครื่อง" title="วันนี้ในพื้นที่จัดการ" note="ตัวเลขอ่านจากฐานข้อมูล D1 ในเครื่อง ข้อมูลเมนูเป็นข้อมูลสังเคราะห์" />
      {error && <p className="admin-alert" role="alert">โหลดข้อมูลภาพรวมไม่ได้ <button type="button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button></p>}
      {!data && !error && <p className="admin-inline-loading" role="status">กำลังอ่านข้อมูลจากฐานข้อมูล…</p>}
      {data && <>
        <div className="admin-metric-grid">
          <Metric label="หน้าที่มีในระบบ" value={data.counts.pages} icon={FileText} />
          <Metric label="รายการเมนู" value={data.counts.menuItems} icon={UtensilsCrossed} />
          <Metric label="เผยแพร่ในเครื่อง" value={data.counts.publishedMenuItems} icon={Leaf} />
          <Metric label="ภาพในคลัง" value={data.counts.mediaAssets} icon={Images} />
        </div>
        <div className="admin-panel admin-overview-note">
          <div className="admin-panel__icon"><ShieldCheck aria-hidden="true" /></div>
          <div><h2>ข้อมูลทดสอบ ไม่ใช่รายงานร้าน</h2><p>มีภาพ {data.counts.pendingMediaReview.toLocaleString("th-TH")} ภาพที่ยังรอการตรวจสอบสิทธิ์เผยแพร่โดยเจ้าของร้าน</p></div>
          <span className="admin-review-badge">รอตรวจสอบ</span>
        </div>
      </>}
      <AccountAccessPanel session={session} />
    </section>
  );
}

type PageDraft = { slug: string; kind: "page" | "experience"; title: string; description: string; blocks: ContentBlock[] };

function WebsiteWorkspace({ session, onNavigate }: { session: AdminSession; onNavigate: (target: Section) => void }) {
  return <section className="admin-view">
    <PageHeading eyebrow="เว็บไซต์ · revision และการอนุมัติ" title="Website & media" note="จัดการหน้าเว็บผ่าน editor เดิม และเลือกสื่อที่ผ่านการตรวจสิทธิ์ใน Media Studio; draft ยังไม่เผยแพร่" />
    <div className="admin-health-grid">
      <article className="admin-panel"><p>Pages</p><strong>Thai and English revisions</strong><small>แก้ไขเนื้อหา SEO และบล็อกสื่อ; ต้องผ่าน review, approve และ publish</small>
        <button className="admin-primary-button" type="button" disabled={!can(session, "content:read")} onClick={() => onNavigate("Pages")}>เปิด Page CMS</button></article>
      <article className="admin-panel"><p>Approved media</p><strong>Owner-reviewed assets</strong><small>จัดการ media review, replacement และ publication permissions ในระบบเดิม</small>
        <button className="admin-primary-button" type="button" disabled={!can(session, "media:read")} onClick={() => onNavigate("Media Studio")}>เปิด Media Studio</button></article>
    </div>
    <WebsiteNavigationEditor session={session} />
  </section>;
}

const websiteNavigationPaths = [
  { path: "/our-story", labelTh: "เรื่องราว", labelEn: "Our story" },
  { path: "/menu", labelTh: "เมนู", labelEn: "Menu" },
  { path: "/experiences", labelTh: "ประสบการณ์", labelEn: "Experiences" },
  { path: "/gallery", labelTh: "แกลเลอรี", labelEn: "Gallery" },
  { path: "/promotions", labelTh: "โปรโมชั่น", labelEn: "Promotions" },
  { path: "/visit", labelTh: "การเดินทาง", labelEn: "Visit" },
  { path: "/events", labelTh: "กิจกรรม", labelEn: "Events" },
  { path: "/journal", labelTh: "บทความ", labelEn: "Journal" },
  { path: "/contact", labelTh: "ติดต่อ", labelEn: "Contact" },
  { path: "/reservations", labelTh: "สำรองที่นั่ง", labelEn: "Reservations" },
  { path: "/feedback", labelTh: "ข้อเสนอแนะ", labelEn: "Feedback" },
  { path: "/policies/privacy", labelTh: "นโยบายความเป็นส่วนตัว", labelEn: "Privacy" },
  { path: "/policies/terms", labelTh: "ข้อกำหนด", labelEn: "Terms" },
] as const;

function WebsiteNavigationEditor({ session }: { session: AdminSession }) {
  const owner = session.user.role === "owner";
  const canWrite = can(session, "content:write");
  const [data, setData] = useState<AdminWebsiteNavigation | null>(null);
  const [links, setLinks] = useState<WebsiteNavigationSettings["links"]>([]);
  const [newPath, setNewPath] = useState<string>(websiteNavigationPaths[0].path);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function reload() {
    setLoading(true); setError("");
    try {
      const result = await getAdminWebsiteNavigation();
      setData(result);
      setLinks(result.latest?.settings.links ?? result.current?.settings.links ?? []);
    } catch { setError("โหลดเมนูเว็บไซต์ไม่ได้ ตรวจสิทธิ์หรือเชื่อมต่อแล้วลองใหม่"); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    void getAdminWebsiteNavigation().then((result) => {
      if (!active) return;
      setData(result);
      setLinks(result.latest?.settings.links ?? result.current?.settings.links ?? []);
    }).catch(() => {
      if (active) setError("โหลดเมนูเว็บไซต์ไม่ได้ ตรวจสิทธิ์หรือเชื่อมต่อแล้วลองใหม่");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function updateLink(index: number, value: Partial<WebsiteNavigationSettings["links"][number]>) {
    setLinks((current) => current.map((link, slot) => slot === index ? { ...link, ...value } : link));
  }

  function moveLink(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= links.length) return;
    setLinks((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  async function save() {
    if (!data) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await saveWebsiteNavigationDraft(data.latestRevision, { links }, session.csrfToken);
      await reload(); setNotice(`บันทึกเมนูเป็นร่าง revision ${result.revision} แล้ว ยังไม่แสดงต่อสาธารณะ`);
    } catch (reason) { setError(reason instanceof PublicApiError && reason.status === 409 ? "มี revision ใหม่กว่าแล้ว โหลดข้อมูลล่าสุดก่อนบันทึก" : "บันทึกเมนูไม่ได้ ตรวจป้ายชื่อสองภาษาแล้วลองอีกครั้ง"); }
    finally { setBusy(false); }
  }

  async function verify() {
    if (!data?.latest) return;
    setBusy(true); setError(""); setNotice("");
    try { await verifyWebsiteNavigation(data.latest.revision, session.csrfToken); await reload(); setNotice("เจ้าของตรวจสอบ revision นี้แล้ว"); }
    catch { setError("ตรวจสอบ revision ไม่สำเร็จ โหลดข้อมูลล่าสุดแล้วลองอีกครั้ง"); }
    finally { setBusy(false); }
  }

  async function transition(action: "approve" | "publish") {
    if (!data?.latest) return;
    setBusy(true); setError(""); setNotice("");
    try { await transitionWebsiteNavigation(data.latest.revision, action, session.csrfToken); await reload(); setNotice(action === "publish" ? "เผยแพร่เมนูเว็บไซต์แล้ว" : "อนุมัติ revision แล้ว"); }
    catch { setError("เปลี่ยนสถานะ revision ไม่สำเร็จ ตรวจสอบสิทธิ์และ revision ล่าสุด"); }
    finally { setBusy(false); }
  }

  const available = websiteNavigationPaths.filter((option) => !links.some((link) => link.path === option.path));
  return <section className="admin-panel admin-site-navigation" aria-labelledby="site-navigation-title">
    <header><div><p className="admin-kicker">เว็บไซต์ · การนำทาง</p><h2 id="site-navigation-title">เมนูและลิงก์ท้ายหน้า</h2><p>เลือกเฉพาะหน้าภายในที่มีอยู่ ปรับป้ายชื่อไทย/อังกฤษและลำดับได้ การบันทึกเป็นร่างยังไม่เปลี่ยนเว็บไซต์</p></div>
      {data?.latest && <StateBadge state={data.latest.state} />}</header>
    {loading && <p role="status">กำลังโหลด revision…</p>}
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {!loading && data && <>
      <p className="admin-site-navigation__state">เผยแพร่แล้ว: {data.current ? `revision ${data.current.revision}` : "ใช้เมนูมาตรฐานของเว็บไซต์"} · ฉบับล่าสุด: {data.latest ? `revision ${data.latest.revision}` : "ยังไม่มี"}</p>
      {links.length === 0 && <p className="admin-form-warning">ยังไม่มีฉบับที่บันทึกไว้ เมื่อเผยแพร่ครั้งแรก เมนูมาตรฐานปัจจุบันจะยังคงเป็น fallback จนกว่าจะมี revision ที่เผยแพร่</p>}
      <ol className="admin-site-navigation__list">
        {links.map((link, index) => <li key={link.path}>
          <div className="admin-site-navigation__order"><span>{index + 1}</span><button type="button" aria-label={`ย้าย ${link.labelTh} ขึ้น`} disabled={!canWrite || index === 0 || busy} onClick={() => moveLink(index, -1)}>↑</button><button type="button" aria-label={`ย้าย ${link.labelTh} ลง`} disabled={!canWrite || index === links.length - 1 || busy} onClick={() => moveLink(index, 1)}>↓</button></div>
          <div className="admin-site-navigation__fields"><strong>{link.path}</strong><div className="admin-form-grid">
            <label><span>ป้ายชื่อภาษาไทย</span><input maxLength={60} value={link.labelTh} disabled={!canWrite || busy} onChange={(event) => updateLink(index, { labelTh: event.target.value })} /></label>
            <label><span>English label</span><input maxLength={60} value={link.labelEn} disabled={!canWrite || busy} onChange={(event) => updateLink(index, { labelEn: event.target.value })} /></label>
          </div><div className="admin-checkbox-row"><label><input type="checkbox" checked={link.inHeader} disabled={!canWrite || busy} onChange={(event) => updateLink(index, { inHeader: event.target.checked })} />แสดงที่เมนูหลัก</label><label><input type="checkbox" checked={link.inFooter} disabled={!canWrite || busy} onChange={(event) => updateLink(index, { inFooter: event.target.checked })} />แสดงท้ายหน้า</label></div></div>
          <button className="admin-secondary-button" type="button" disabled={!canWrite || busy} onClick={() => setLinks((current) => current.filter((_, slot) => slot !== index))}>นำออก</button>
        </li>)}
      </ol>
      {canWrite && available.length > 0 && <div className="admin-site-navigation__add"><label><span>เพิ่มหน้าลงเมนู</span><select aria-label="เพิ่มหน้าลงเมนู" value={newPath} onChange={(event) => setNewPath(event.target.value)}>{available.map((option) => <option key={option.path} value={option.path}>{option.labelTh} · {option.path}</option>)}</select></label><button className="admin-secondary-button" type="button" disabled={busy} onClick={() => { const option = websiteNavigationPaths.find((item) => item.path === newPath); if (option) setLinks((current) => [...current, { ...option, inHeader: true, inFooter: false }]); }}>เพิ่มลิงก์</button></div>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {canWrite && <div className="admin-form-actions"><button className="admin-primary-button" type="button" disabled={busy} onClick={() => void save()}>{busy ? "กำลังบันทึก…" : "บันทึกร่าง revision ใหม่"}</button>
        {owner && data.latest?.state === "draft" && !data.latest.verified && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void verify()}>เจ้าของตรวจสอบข้อมูลนี้</button>}
        {owner && data.latest?.state === "draft" && data.latest.verified && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => void transition("approve")}>อนุมัติ revision</button>}
        {owner && data.latest?.state === "approved" && <button className="admin-primary-button" type="button" disabled={busy} onClick={() => void transition("publish")}>เผยแพร่เมนู</button>}
      </div>}
    </>}
  </section>;
}

function PagesCMS({ session, initialLocale = "th-TH", translationMode = false }: {
  session: AdminSession; initialLocale?: "th-TH" | "en"; translationMode?: boolean;
}) {
  const localDevelopment = isLocalDevelopmentBrowser();
  const protectedActual = !localDevelopment;
  const [pages, setPages] = useState<AdminPageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [media, setMedia] = useState<AdminMediaResponse["assets"]>([]);
  const [menuItems, setMenuItems] = useState<AdminMenuResponse["items"]>([]);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [locale, setLocale] = useState<"th-TH" | "en">(initialLocale);
  const [draftEdit, setDraftEdit] = useState<{ key: string; value: PageDraft } | null>(null);
  const [historyState, setHistoryState] = useState<{ key: string; revisions: Awaited<ReturnType<typeof getAdminPageRevisions>>["revisions"] }>({ key: "", revisions: [] });
  const [newBlockType, setNewBlockType] = useState<"heading" | "paragraph" | "image" | "gallery" | "menu-highlights" | "cta">("paragraph");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selectionMade = useRef(false);
  const selected = pages.find((page) => page.slug === selectedSlug && page.locale === locale) ?? null;
  const existing = pages.find((page) => page.slug === selectedSlug) ?? null;
  const thaiPages = pages.filter((page) => page.locale === "th-TH");
  const thaiSlugs = new Set(thaiPages.map((page) => page.slug));
  const englishBySlug = new Map(pages.filter((page) => page.locale === "en").map((page) => [page.slug, page]));
  const missingTranslations = thaiPages.filter((page) => !englishBySlug.has(page.slug));
  const translationsMissingSource = [...englishBySlug.values()].filter((page) => !thaiSlugs.has(page.slug));
  const unpublishedTranslations = thaiPages.flatMap((page) => {
    const translation = englishBySlug.get(page.slug);
    return translation && translation.publishedRevision === null ? [translation] : [];
  });
  const draftTranslationUpdates = thaiPages.flatMap((page) => {
    const translation = englishBySlug.get(page.slug);
    return translation && translation.publishedRevision !== null && translation.state !== "published" ? [translation] : [];
  });
  const draftKey = selected ? `${selected.slug}:${selected.locale}:${selected.revision}:${selected.state}` : `new:${selectedSlug}:${locale}:${existing?.kind ?? "page"}`;
  const initialDraft = selected
    ? { slug: selected.slug, kind: selected.kind, title: selected.title, description: selected.description ?? "", blocks: selected.blocks }
    : blankPageDraft(selectedSlug, existing?.kind ?? "page");
  const draft = draftEdit?.key === draftKey ? draftEdit.value : initialDraft;
  const setDraft: React.Dispatch<React.SetStateAction<PageDraft>> = (update) => setDraftEdit((current) => ({
    key: draftKey,
    value: typeof update === "function" ? update(current?.key === draftKey ? current.value : draft) : update,
  }));
  const historyKey = selected ? `${selected.slug}:${selected.locale}:${selected.revision}` : "";
  const history = historyState.key === historyKey ? historyState.revisions : [];
  const canWrite = can(session, "content:write") && (localDevelopment || session.user.role === "owner" || session.user.role === "manager");

  async function reload(selectFirst = false) {
    const [pageResult, mediaResult, menuResult] = await Promise.all([
      getAdminPages(),
      localDevelopment ? getAdminMedia() : Promise.resolve({ assets: [] } as AdminMediaResponse),
      localDevelopment ? getAdminMenu() : Promise.resolve({ categories: [], items: [] } as AdminMenuResponse),
    ]);
    setPages(pageResult.pages);
    setMedia(mediaResult.assets.filter(selectableMedia));
    setMenuItems(menuResult.items);
    if (selectFirst && !selectionMade.current) setSelectedSlug(pageResult.pages[0]?.slug ?? "");
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      getAdminPages(),
      localDevelopment ? getAdminMedia() : Promise.resolve({ assets: [] } as AdminMediaResponse),
      localDevelopment ? getAdminMenu() : Promise.resolve({ categories: [], items: [] } as AdminMenuResponse),
    ]).then(([pageResult, mediaResult, menuResult]) => {
      if (!active) return;
      setPages(pageResult.pages);
      setMedia(mediaResult.assets.filter(selectableMedia));
      setMenuItems(menuResult.items);
      if (!selectionMade.current) setSelectedSlug(pageResult.pages[0]?.slug ?? "");
    }).catch(() => { if (active) setError(protectedActual
      ? "พื้นที่แก้ไขเนื้อหาจริงยังไม่พร้อมใน staging หรือยังไม่ได้เปิดใช้งาน"
      : "โหลดหน้าและคลังสื่อไม่ได้"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [localDevelopment, protectedActual]);
  useEffect(() => {
    if (!historyKey) return;
    void getAdminPageRevisions(selectedSlug, locale).then((result) => setHistoryState({ key: historyKey, revisions: result.revisions })).catch(() => setHistoryState({ key: historyKey, revisions: [] }));
  }, [historyKey, selectedSlug, locale]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      if (selected) {
        const result = await editAdminPage(selected.slug, { locale, title: draft.title, description: draft.description || null, blocks: draft.blocks, expectedRevision: selected.revision }, session.csrfToken);
        setNotice(`บันทึกร่าง revision ${result.revision} แล้ว หน้าสาธารณะยังใช้ revision ที่เผยแพร่เดิม`);
      } else {
        const result = await createAdminPage({ ...draft, locale, description: draft.description || null }, session.csrfToken);
        selectionMade.current = true;
        setSelectedSlug(result.slug);
        setNotice("สร้างฉบับร่างแล้ว ยังไม่แสดงต่อสาธารณะ");
      }
      await reload();
    } catch (reason) {
      setError(reason instanceof PublicApiError && reason.status === 409 ? "มีการแก้ไขล่าสุดแล้ว โหลดข้อมูลใหม่ก่อนบันทึก" : "บันทึกไม่ได้ ตรวจสอบ slug, รูปภาพ และเนื้อหาบล็อกแล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function transition(action: "review" | "approve" | "publish") {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await transitionAdminPage(selected.slug, action, locale, selected.revision, session.csrfToken);
      await reload();
      setNotice(`อัปเดตสถานะเป็น ${result.state} แล้ว · revision ${result.revision}`);
    } catch (reason) {
      setError(reason instanceof PublicApiError && reason.status === 409 ? "revision เปลี่ยนไปแล้ว โหลดข้อมูลล่าสุดก่อนทำรายการต่อ" : "เปลี่ยนสถานะไม่ได้ ตรวจสอบสิทธิ์แล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function rollback(targetRevision: number) {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await rollbackAdminPage(selected.slug, locale, selected.revision, targetRevision, session.csrfToken);
      await reload();
      setNotice(`กู้คืน revision ${targetRevision} เป็น revision ${result.revision} แล้ว`);
    } catch { setError("กู้คืนฉบับเผยแพร่ไม่ได้ ข้อมูลปัจจุบันยังคงอยู่"); }
    finally { setBusy(false); }
  }

  function addBlock() {
    const firstAsset = media[0]?.id ?? "FB-000011";
    const block: ContentBlock = newBlockType === "heading" ? { type: "heading", level: 2, text: "หัวข้อใหม่" }
      : newBlockType === "paragraph" ? { type: "paragraph", text: "ข้อความใหม่" }
      : newBlockType === "image" ? { type: "image", assetId: firstAsset, alt: "" }
      : newBlockType === "gallery" ? { type: "gallery", assetIds: media.length ? [firstAsset] : [] }
      : newBlockType === "menu-highlights" ? { type: "menu-highlights", itemIds: [] }
      : { type: "cta", label: "ดูเมนู", href: "/menu" };
    setDraft((current) => ({ ...current, blocks: [...current.blocks, block] }));
  }

  return (
    <section className="admin-view">
      <PageHeading eyebrow={translationMode ? "Localization · English translation" : protectedActual ? "Protected staging · actual records" : "เนื้อหา · ฉบับสังเคราะห์ในเครื่อง"}
        title={translationMode ? "Translations · EN" : "Pages · ระบบจัดการเนื้อหา"}
        note={protectedActual
          ? "พื้นที่ staging ที่ป้องกันไว้ · การเผยแพร่มีผลเฉพาะ staging และไม่เปลี่ยน production · การแก้ไขสื่อจริงใช้ได้เมื่อ Protected Media CMS พร้อม"
          : "แก้ไขบล็อกข้อความและสื่อแยกตามภาษา บันทึกร่างจะไม่เปลี่ยนหน้าสาธารณะจนกว่าจะผ่านตรวจทานและเผยแพร่"} />
      {translationMode && !loading && <div className="admin-translation-summary admin-configuration-panel" role="status">
        <p>ต้นฉบับภาษาไทย {thaiPages.length} หน้า · มีฉบับภาษาอังกฤษ {thaiPages.length - missingTranslations.length} หน้า · เผยแพร่ภาษาอังกฤษ {thaiPages.length - missingTranslations.length - unpublishedTranslations.length} หน้า</p>
        {missingTranslations.length > 0 && <p>ยังไม่มีฉบับอังกฤษ: {missingTranslations.map((page) => page.slug).join(", ")} · เลือก slug เพื่อสร้างร่างคำแปล</p>}
        {translationsMissingSource.length > 0 && <p>หน้าอังกฤษที่ยังไม่มีต้นฉบับไทย: {translationsMissingSource.map((page) => page.slug).join(", ")}</p>}
        {unpublishedTranslations.length > 0 && <p>ร่างภาษาอังกฤษที่ยังไม่เผยแพร่: {unpublishedTranslations.map((page) => `${page.slug} (${page.state})`).join(", ")}</p>}
        {draftTranslationUpdates.length > 0 && <p>ร่างปรับปรุงภาษาอังกฤษ · ฉบับที่เผยแพร่ก่อนหน้ายังแสดงอยู่: {draftTranslationUpdates.map((page) => `${page.slug} (${page.state})`).join(", ")}</p>}
      </div>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {error && <p className="admin-alert" role="alert">{error}</p>}
      <div className="admin-cms-toolbar">
        <label><span>หน้าที่แก้ไข</span><select aria-label="หน้าที่แก้ไข" value={selectedSlug} onChange={(event) => setSelectedSlug(event.target.value)}>
          <option value="">เลือกหน้า</option>{[...new Set(pages.map((page) => page.slug))].map((slug) => <option key={slug} value={slug}>{slug}</option>)}
        </select></label>
        <label><span>ภาษา</span><select aria-label="ภาษาเนื้อหา" value={locale} onChange={(event) => setLocale(event.target.value as "th-TH" | "en")}><option value="th-TH">ไทย · th-TH</option><option value="en">English · en</option></select></label>
        {canWrite && <button className="admin-secondary-button" type="button" onClick={() => { selectionMade.current = true; setSelectedSlug(""); setNotice(""); setError(""); }}>＋ สร้างหน้า</button>}
      </div>
      {loading && !pages.length && !error && <p className="admin-inline-loading" role="status">กำลังอ่านหน้าจากฐานข้อมูล…</p>}
      {!loading && <div className="admin-cms-layout">
        <nav className="admin-page-list" aria-label="หน้าที่มีเนื้อหา">
          {pages.map((page) => <button key={`${page.slug}-${page.locale}`} type="button" className={page.slug === selectedSlug && page.locale === locale ? "is-current" : ""} onClick={() => { selectionMade.current = true; setSelectedSlug(page.slug); setLocale(page.locale); setError(""); }}>
            <span><b>{page.title}</b><small>{page.slug} · {page.locale === "th-TH" ? "ไทย" : "EN"}</small></span><StateBadge state={page.state} />
          </button>)}
          {!pages.length && <p className="admin-empty-note">ยังไม่มีหน้า · เริ่มด้วยการสร้างฉบับร่างใหม่</p>}
        </nav>
        <div className="admin-cms-editor">
          <form className="admin-menu-form" onSubmit={(event) => void save(event)}>
            <div className="admin-form-grid">
              <label><span>Slug</span><input required disabled={Boolean(selected || existing)} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} /></label>
              <label><span>ชนิดหน้า</span><select disabled={Boolean(existing)} value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as "page" | "experience" })}><option value="page">หน้าเว็บไซต์</option><option value="experience">ประสบการณ์</option></select></label>
              <label className="admin-cms-wide"><span>หัวเรื่อง</span><input required maxLength={160} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
              <label className="admin-cms-wide"><span>คำอธิบายสำหรับการค้นหา</span><textarea rows={2} maxLength={320} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
            </div>
            <div className="admin-block-toolbar"><h2>บล็อกเนื้อหา</h2><div><label><span>เพิ่มบล็อก</span><select aria-label="ชนิดบล็อกใหม่" value={newBlockType} onChange={(event) => setNewBlockType(event.target.value as typeof newBlockType)}>
              <option value="heading">หัวข้อ</option><option value="paragraph">ย่อหน้า</option>
              {localDevelopment && <><option value="image">ภาพ</option><option value="gallery">แกลเลอรี</option><option value="menu-highlights">เมนูแนะนำ</option></>}
              <option value="cta">ปุ่มเรียกดู</option>
            </select></label><button className="admin-secondary-button" type="button" onClick={addBlock}>เพิ่มบล็อก</button></div></div>
            <div className="admin-cms-blocks">
              {protectedActual && draft.blocks.some((block) => block.type === "image" || block.type === "gallery" || block.type === "menu-highlights") &&
                <p className="admin-inline-loading" role="status">บล็อกสื่อและเมนูเดิมจะถูกเก็บไว้ · เพิ่มหรือเปลี่ยนรายการได้เมื่อ Protected Media และ Menu CMS พร้อม</p>}
              {draft.blocks.map((block, index) => <PageBlockEditor key={`${selectedSlug}-${locale}-${index}`} block={block} media={media} menuItems={menuItems.filter((item) => item.publishedRevision !== null)} actualProtected={protectedActual} onChange={(next) => setDraft((current) => ({ ...current, blocks: current.blocks.map((old, slot) => slot === index ? next : old) }))} onRemove={() => setDraft((current) => ({ ...current, blocks: current.blocks.filter((_, slot) => slot !== index) }))} />)}
              {!draft.blocks.length && <p className="admin-empty-note">ยังไม่มีบล็อก เลือกชนิดบล็อกเพื่อเพิ่มเนื้อหา</p>}
            </div>
            {selected && <p className="admin-form-warning">แก้ไขสร้าง revision ใหม่ · ปัจจุบัน {selected.revision} · เผยแพร่แล้ว {selected.publishedRevision ?? "ไม่มี"}</p>}
            <button className="admin-primary-button" type="submit" disabled={!canWrite || busy}>{busy ? "กำลังบันทึก…" : "บันทึกร่าง"}</button>
          </form>
          {selected && <section className="admin-workflow" aria-label="ขั้นตอนการเผยแพร่หน้า">
            <p className="admin-kicker">เผยแพร่เนื้อหา · {locale}</p>
            <div className="admin-workflow__actions">
              {selected.state === "draft" && can(session, "content:review") && <button type="button" onClick={() => void transition("review")} disabled={busy}>ส่งตรวจทาน</button>}
              {selected.state === "review" && can(session, "content:review") && <button type="button" onClick={() => void transition("approve")} disabled={busy}>อนุมัติ revision</button>}
              {selected.state === "approved" && can(session, "content:publish") && <button className="admin-primary-button" type="button" onClick={() => void transition("publish")} disabled={busy}>{protectedActual ? "เผยแพร่ใน staging" : "เผยแพร่ในเครื่อง"}</button>}
            </div>
            {history.filter((revision) => revision.state === "published" && revision.revision !== selected.revision).map((revision) => <button className="admin-history-button" key={revision.revision} type="button" disabled={busy || !can(session, "content:publish")} onClick={() => void rollback(revision.revision)}>กู้คืน revision {revision.revision} · {revision.title}</button>)}
          </section>}
          <section className="admin-cms-preview" aria-labelledby="admin-cms-preview-title"><p className="admin-kicker">ตัวอย่างแสดงผล · {locale}</p><h2 id="admin-cms-preview-title">{draft.title || "หัวเรื่องตัวอย่าง"}</h2><PageBlockPreview blocks={draft.blocks} /></section>
        </div>
      </div>}
    </section>
  );
}

function PageBlockEditor({ block, media, menuItems, actualProtected, onChange, onRemove }: {
  block: ContentBlock; media: AdminMediaResponse["assets"]; menuItems: AdminMenuResponse["items"];
  actualProtected: boolean; onChange: (block: ContentBlock) => void; onRemove: () => void;
}) {
  return <fieldset className="admin-cms-block"><legend>{block.type}</legend>
    {block.type === "heading" && <><label><span>ระดับหัวข้อ</span><select value={block.level} onChange={(event) => onChange({ ...block, level: Number(event.target.value) as 2 | 3 })}><option value={2}>หัวข้อ 2</option><option value={3}>หัวข้อ 3</option></select></label><label><span>ข้อความหัวข้อ</span><input maxLength={500} value={block.text} onChange={(event) => onChange({ ...block, text: event.target.value })} /></label></>}
    {block.type === "paragraph" && <label><span>ข้อความย่อหน้า</span><textarea rows={3} maxLength={5000} value={block.text} onChange={(event) => onChange({ ...block, text: event.target.value })} /></label>}
    {block.type === "image" && <>{actualProtected
      ? <p>สื่อที่ผูกไว้: {block.assetId} · เปลี่ยนได้เมื่อ Protected Media CMS พร้อม</p>
      : <label><span>ภาพที่อนุมัติสำหรับพัฒนา</span><select value={block.assetId} onChange={(event) => onChange({ ...block, assetId: event.target.value })}>{media.map((asset) => <option key={asset.id} value={asset.id}>{asset.id}</option>)}</select></label>}
      <label><span>คำบรรยายภาพ</span><input maxLength={500} value={block.alt} onChange={(event) => onChange({ ...block, alt: event.target.value })} /></label></>}
    {block.type === "gallery" && (actualProtected
      ? <p>ภาพในแกลเลอรี: {block.assetIds.join(", ") || "ไม่มีภาพ"} · จัดการได้เมื่อ Protected Media CMS พร้อม</p>
      : <label><span>เลือกภาพ · กดค้างเพื่อเลือกหลายภาพ</span><select multiple value={block.assetIds} onChange={(event) => onChange({ ...block, assetIds: Array.from(event.currentTarget.selectedOptions, (option) => option.value) })}>{media.map((asset) => <option key={asset.id} value={asset.id}>{asset.id} · {asset.alt ?? "ไม่มีคำบรรยาย"}</option>)}</select></label>)}
    {block.type === "menu-highlights" && (actualProtected
      ? <p>รายการเมนูที่ผูกไว้: {block.itemIds.join(", ") || "ไม่มีรายการ"} · จัดการได้เมื่อ Protected Menu CMS พร้อม</p>
      : <label><span>เมนูที่เผยแพร่แล้ว · เลือกได้หลายรายการ</span><select multiple value={block.itemIds} onChange={(event) => onChange({ ...block, itemIds: Array.from(event.currentTarget.selectedOptions, (option) => option.value) })}>{menuItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>)}
    {block.type === "cta" && <><label><span>ข้อความปุ่ม</span><input maxLength={100} value={block.label} onChange={(event) => onChange({ ...block, label: event.target.value })} /></label><label><span>ปลายทาง · ใช้ URL ภายในหรือ HTTPS</span><input maxLength={2048} value={block.href} onChange={(event) => onChange({ ...block, href: event.target.value })} /></label></>}
    <button className="admin-text-button" type="button" onClick={onRemove}>ลบบล็อกนี้</button>
  </fieldset>;
}

function PageBlockPreview({ blocks }: { blocks: ContentBlock[] }) {
  return <div className="admin-preview-blocks">{blocks.map((block, index) => block.type === "heading"
    ? block.level === 2 ? <h3 key={index}>{block.text || "หัวข้อ"}</h3> : <h4 key={index}>{block.text || "หัวข้อย่อย"}</h4>
    : block.type === "paragraph" ? <p key={index}>{block.text || "ข้อความตัวอย่าง"}</p>
      : block.type === "image" ? <p key={index}>ภาพ {block.assetId} · {block.alt || "ยังไม่มีคำบรรยาย"}</p>
        : block.type === "gallery" ? <p key={index}>แกลเลอรี · {block.assetIds.length} ภาพที่เลือก</p>
          : block.type === "menu-highlights" ? <p key={index}>เมนูแนะนำ · {block.itemIds.length} รายการ</p>
            : <p key={index}>ปุ่ม “{block.label}” → {block.href}</p>)}</div>;
}

function Metric({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Leaf }) {
  return <article className="admin-metric"><span className="admin-metric__icon"><Icon aria-hidden="true" /></span><small>{label}</small><strong>{value.toLocaleString("th-TH")}</strong><span className="admin-metric__source">ข้อมูล D1 ในเครื่อง</span></article>;
}

function MenuManagement({ session }: { session: AdminSession }) {
  const [data, setData] = useState<MenuEditorData | null>(null);
  const [media, setMedia] = useState<{ assets: Array<{ id: string; alt: string | null }> } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historyState, setHistoryState] = useState<{ key: string; revisions: Awaited<ReturnType<typeof getAdminMenuRevisions>>["revisions"] }>({ key: "", revisions: [] });
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canWrite = can(session, "menu:write");
  const selected = data?.items.find((item) => item.id === selectedId) ?? null;
  const canRead = session.capabilities.includes("menu:read") || session.capabilities.includes("*");
  const historyKey = canRead && selected ? `${selected.id}:${selected.revision}` : "";
  const source = data?.source ?? "local_synthetic";
  const history = historyState.key === historyKey ? historyState.revisions : [];
  const draftKey = selected ? `${selected.id}:${selected.revision}` : `new:${data?.categories[0]?.id ?? ""}`;
  const initialDraft = selected ? {
    slug: selected.slug,
    categoryId: selected.categoryId,
    price: (selected.priceSatang / 100).toFixed(2),
    preparationStation: selected.preparationStation,
    available: selected.available,
    soldOut: selected.soldOut,
    imageId: selected.imageId ?? "",
    optionChoices: selected.optionChoices.map(({ addPriceSatang, ...choice }) => ({ ...choice, addPrice: (addPriceSatang / 100).toFixed(2) })),
    translations: selected.translations.map((translation) => ({ ...translation, allergenNote: translation.allergenNote ?? "" })),
  } : blankDraft(data?.categories[0]?.id ?? "");
  const [draftEdit, setDraftEdit] = useState<{ key: string; value: typeof initialDraft } | null>(null);
  const draft = draftEdit?.key === draftKey ? draftEdit.value : initialDraft;
  const setDraft: React.Dispatch<React.SetStateAction<typeof initialDraft>> = (update) => setDraftEdit((current) => ({
    key: draftKey,
    value: typeof update === "function" ? update(current?.key === draftKey ? current.value : draft) : update,
  }));

  async function reload() {
    const result = await getMenuEditorData();
    setData(result);
    setMedia({ assets: result.mediaAssets });
  }

  useEffect(() => {
    let active = true;
    void getMenuEditorData().then((menuResult) => {
      if (!active) return;
      setData(menuResult);
      setMedia({ assets: menuResult.mediaAssets });
    }).catch(() => { if (active) setError("โหลดข้อมูลเมนูหรือคลังภาพไม่ได้"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!historyKey || !selected) return;
    void getAdminMenuRevisions(selected.id, source).then((result) => setHistoryState({ key: historyKey, revisions: result.revisions })).catch(() => setHistoryState({ key: historyKey, revisions: [] }));
  }, [historyKey, selected, source]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const payload = { ...draft, imageId: draft.imageId || null,
      optionChoices: draft.optionChoices.map(({ addPrice, ...choice }) => ({ ...choice, addPriceSatang: priceToSatang(addPrice) })),
      translations: draft.translations.map((translation) => ({ ...translation, allergenNote: translation.allergenNote || null })) };
    try {
      if (selected) {
        const result = await editAdminMenuItem(selected.id, { ...payload, expectedRevision: selected.revision }, session.csrfToken, source);
        setNotice(`บันทึกร่างแล้ว · revision ${result.revision} ยังไม่แสดงบนเมนูสาธารณะ`);
      } else {
        const result = await createAdminMenuItem(payload, session.csrfToken, source);
        setSelectedId(result.id);
        setNotice("บันทึกร่างแล้ว รายการนี้ยังไม่ปรากฏในเมนูสาธารณะ");
      }
      await reload();
    } catch (reason) {
      setError(reason instanceof PublicApiError && reason.status === 409 ? "รายการนี้มีการแก้ไขจากบัญชีอื่น โหลดข้อมูลล่าสุดก่อนบันทึก" : "บันทึกร่างไม่ได้ ตรวจสอบช่องที่กรอกแล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function workflow(action: "review" | "approve" | "publish" | "archive", item = selected) {
    if (!item) return;
    if (action === "archive" && !window.confirm("เก็บรายการนี้เข้าคลังหรือไม่? รายการจะหายจากเมนูสาธารณะ แต่ประวัติจะยังอยู่")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await transitionAdminMenuItem(item.id, action, item.revision, session.csrfToken, source);
      await reload();
      setNotice(`อัปเดตสถานะเป็น ${result.state} แล้ว · revision ${result.revision}`);
    } catch (reason) {
      setError(reason instanceof PublicApiError && reason.status === 409 ? "revision เปลี่ยนไปแล้ว โหลดข้อมูลล่าสุดก่อนทำรายการต่อ" : "ทำรายการไม่สำเร็จ ตรวจสอบสิทธิ์แล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function rollback(targetRevision: number) {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await rollbackAdminMenuItem(selected.id, selected.revision, targetRevision, session.csrfToken, source);
      await reload();
      setNotice(`กู้คืนข้อมูลจาก revision ${targetRevision} เป็น revision ${result.revision} แล้ว`);
    } catch { setError("กู้คืน revision ไม่สำเร็จ ข้อมูลปัจจุบันยังคงอยู่"); }
    finally { setBusy(false); }
  }

  const filteredItems = useMemo(() => (data?.items ?? []).filter((item) => `${item.name} ${item.slug} ${item.categoryName}`.toLowerCase().includes(query.toLowerCase())), [data, query]);

  return (
    <section className="admin-view">
      <PageHeading eyebrow={source === "protected_actual" ? "การตั้งค่าร้าน · ข้อมูลจริง" : "เนื้อหา · ตัวอย่างในเครื่อง"} title="เมนูดิจิทัล"
        note={source === "protected_actual" ? "แก้ไขเมนูจริงผ่านพื้นที่จัดการที่ป้องกันไว้" : "ชื่อ ราคา และรายละเอียดในชุดตัวอย่างยังไม่ได้รับการยืนยันจากร้าน"} />
      <div className="admin-menu-toolbar">
        <label className="admin-search"><span>ค้นหาเมนู</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ชื่อรายการหรือหมวดหมู่" /></label>
        {canWrite && <button className="admin-primary-button" type="button" onClick={() => { setSelectedId(null); setNotice(""); setError(""); }}>{source === "protected_actual" ? "＋ เพิ่มรายการเมนู" : "＋ เพิ่มรายการตัวอย่าง"}</button>}
      </div>
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {!data && !error && <p className="admin-inline-loading" role="status">กำลังโหลดรายการและ revision…</p>}
      {data && <div className="admin-menu-workspace">
        <div className="admin-menu-list" aria-label="รายการเมนู">
          <div className="admin-menu-list__head"><span>รายการ</span><span>สถานะ</span></div>
          {filteredItems.map((item) => (
            <button key={item.id} type="button" className={`admin-menu-row${item.id === selectedId ? " is-selected" : ""}`} aria-pressed={item.id === selectedId} onClick={() => { setSelectedId(item.id); setError(""); }}>
              <span className="admin-menu-row__main"><b>{item.name}</b><small>{item.categoryName} · revision {item.revision}</small></span>
              <StateBadge state={item.state} />
            </button>
          ))}
          {filteredItems.length === 0 && <p className="admin-empty-note">ไม่พบรายการในตัวกรองนี้</p>}
        </div>
        <div className="admin-editor-panel">
          <div className="admin-editor-panel__head"><span className="admin-kicker">{selected ? `แก้ไข · revision ${selected.revision}` : "รายการใหม่ · ร่าง"}</span><span className={source === "protected_actual" ? "admin-state admin-state--published" : "admin-synthetic-tag"}>{source === "protected_actual" ? "ข้อมูลจริง" : "ข้อมูลสังเคราะห์"}</span></div>
          <form className="admin-menu-form" onSubmit={(event) => void save(event)}>
            <div className="admin-form-grid">
              <label><span>Slug สำหรับระบบ</span><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} /></label>
              <label><span>หมวดหมู่</span><select required value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}><option value="">เลือกหมวดหมู่</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <label><span>ราคา THB · ไม่เกิน 2 ตำแหน่ง</span><div className="admin-price-input"><span>฿</span><input required inputMode="decimal" pattern="(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></div></label>
              <label><span>จุดเตรียม · ต้องกำหนดก่อนเปิดสั่งผ่าน QR</span><select value={draft.preparationStation ?? ""} onChange={(event) => setDraft({ ...draft, preparationStation: event.target.value === "" ? null : event.target.value as "food" | "beverage" })}><option value="">ยังไม่กำหนด</option><option value="food">ครัวอาหาร</option><option value="beverage">จุดเตรียมเครื่องดื่ม</option></select></label>
              <label><span>{source === "protected_actual" ? "ภาพที่อนุมัติสำหรับเผยแพร่" : "ภาพที่อนุมัติสำหรับพัฒนา"}</span><select value={draft.imageId} onChange={(event) => setDraft({ ...draft, imageId: event.target.value })}><option value="">ไม่เลือกภาพ</option>{(media?.assets ?? []).map((asset) => <option key={asset.id} value={asset.id}>{asset.id} · {asset.alt ?? "ภาพไม่มีคำบรรยาย"}</option>)}</select></label>
            </div>
            <div className="admin-checkbox-row">
              <label><input type="checkbox" checked={draft.available} onChange={(event) => setDraft({ ...draft, available: event.target.checked })} /> พร้อมจำหน่าย</label>
              <label><input type="checkbox" checked={draft.soldOut} onChange={(event) => setDraft({ ...draft, soldOut: event.target.checked })} /> หมดชั่วคราว</label>
            </div>
            <fieldset className="admin-locale-fieldset">
              <legend>ตัวเลือกเพิ่มเติม · เว้นว่างหากไม่มี</legend>
              <p>เพิ่มเฉพาะตัวเลือกและราคาที่ร้านยืนยันแล้ว ลูกค้าสามารถเลือกหลายรายการได้</p>
              {draft.optionChoices.map((choice, index) => <div className="admin-form-grid" key={index}>
                <label><span>รหัสตัวเลือก</span><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={40} value={choice.id}
                  onChange={(event) => setDraft({ ...draft, optionChoices: draft.optionChoices.map((item, slot) => slot === index ? { ...item, id: event.target.value } : item) })} /></label>
                <label><span>ชื่อภาษาไทย</span><input required maxLength={100} value={choice.nameTh}
                  onChange={(event) => setDraft({ ...draft, optionChoices: draft.optionChoices.map((item, slot) => slot === index ? { ...item, nameTh: event.target.value } : item) })} /></label>
                <label><span>English label</span><input required maxLength={100} value={choice.nameEn}
                  onChange={(event) => setDraft({ ...draft, optionChoices: draft.optionChoices.map((item, slot) => slot === index ? { ...item, nameEn: event.target.value } : item) })} /></label>
                <label><span>ราคาเพิ่ม THB</span><input required inputMode="decimal" pattern="(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?" value={choice.addPrice}
                  onChange={(event) => setDraft({ ...draft, optionChoices: draft.optionChoices.map((item, slot) => slot === index ? { ...item, addPrice: event.target.value } : item) })} /></label>
                <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => setDraft({ ...draft, optionChoices: draft.optionChoices.filter((_, slot) => slot !== index) })}>นำตัวเลือกออก</button>
              </div>)}
              {draft.optionChoices.length < 12 && <button className="admin-secondary-button" type="button" disabled={busy} onClick={() => setDraft({ ...draft, optionChoices: [...draft.optionChoices, { id: "", nameTh: "", nameEn: "", addPrice: "" }] })}>＋ เพิ่มตัวเลือก</button>}
            </fieldset>
            {draft.translations.map((translation, index) => (
              <fieldset className="admin-locale-fieldset" key={translation.locale}>
                <legend>{translation.locale === "th-TH" ? "ภาษาไทย · ต้นฉบับ" : "English"}</legend>
                <label><span>ชื่อรายการ</span><input required maxLength={160} value={translation.name} onChange={(event) => updateTranslation(setDraft, draft, index, "name", event.target.value)} /></label>
                <label><span>คำอธิบาย · ใช้เฉพาะข้อมูลที่ยืนยันแล้ว</span><textarea rows={2} maxLength={600} value={translation.description} onChange={(event) => updateTranslation(setDraft, draft, index, "description", event.target.value)} /></label>
                <label><span>สารก่อภูมิแพ้ · เว้นว่างหากยังไม่ยืนยัน</span><input maxLength={400} value={translation.allergenNote ?? ""} onChange={(event) => updateTranslation(setDraft, draft, index, "allergenNote", event.target.value)} /></label>
              </fieldset>
            ))}
            {selected && <p className="admin-form-warning">การบันทึกจะสร้าง revision ร่างใหม่ ส่วน revision ที่เผยแพร่จะอยู่บนหน้าเมนูจนกว่าจะอนุมัติและเผยแพร่ revision ใหม่นี้</p>}
            <div className="admin-form-actions">
              <button className="admin-primary-button" type="submit" disabled={!canWrite || busy}>{busy ? "กำลังบันทึก…" : "บันทึกเป็นร่าง"}</button>
              {selected && <button className="admin-secondary-button" type="button" onClick={() => void workflow("archive")} disabled={busy || !can(session, "menu:archive")}>เก็บเข้าคลัง</button>}
            </div>
          </form>
          {selected && <WorkflowPanel item={selected} history={history} session={session} source={source} busy={busy} onAction={workflow} onRollback={rollback} />}
        </div>
      </div>}
      {data && <MenuCategoryManagement categories={data.categories} session={session} csrfToken={session.csrfToken} source={source} onReload={reload} />}
    </section>
  );
}

type MenuCategoryDraft = {
  slug: string;
  sortOrder: number;
  translations: AdminMenuCategory["translations"];
};

function MenuCategoryManagement({ categories, session, csrfToken, source, onReload }: {
  categories: AdminMenuCategory[]; session: AdminSession; csrfToken: string; source: MenuEditorSource; onReload: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draftEdit, setDraftEdit] = useState<{ key: string; value: MenuCategoryDraft } | null>(null);
  const [historyState, setHistoryState] = useState<{ key: string; revisions: Awaited<ReturnType<typeof getAdminMenuCategoryRevisions>>["revisions"] }>({ key: "", revisions: [] });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = categories.find((category) => category.id === selectedId) ?? null;
  const historyKey = selected ? `${selected.id}:${selected.revision}` : "";
  const history = historyState.key === historyKey ? historyState.revisions : [];
  const key = selected ? `${selected.id}:${selected.revision}` : creating ? "new" : "none";
  const fallback: MenuCategoryDraft = selected ? {
    slug: selected.slug, sortOrder: selected.sortOrder,
    translations: selected.translations.map((translation) => ({ ...translation })),
  } : { slug: "", sortOrder: categories.length, translations: [
    { locale: "th-TH", name: "", description: "" }, { locale: "en", name: "", description: "" },
  ] };
  const draft = draftEdit?.key === key ? draftEdit.value : fallback;
  const canWrite = can(session, "menu:write");

  const selectedRevision = selected?.revision;
  useEffect(() => {
    if (!selectedId || selectedRevision === undefined) return;
    const requestKey = `${selectedId}:${selectedRevision}`;
    void getAdminMenuCategoryRevisions(selectedId, source)
      .then((result) => setHistoryState({ key: requestKey, revisions: result.revisions }))
      .catch(() => setHistoryState({ key: requestKey, revisions: [] }));
  }, [selectedId, selectedRevision, source]);

  function update(next: (current: MenuCategoryDraft) => MenuCategoryDraft) {
    setDraftEdit((current) => ({ key, value: next(current?.key === key ? current.value : draft) }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const result = selected
        ? await editAdminMenuCategory(selected.id, { ...draft, expectedRevision: selected.revision }, csrfToken, source)
        : await createAdminMenuCategory(draft, csrfToken, source);
      setSelectedId(result.id); setCreating(false); setDraftEdit(null);
      await onReload();
      setNotice(`บันทึกร่างหมวดหมู่แล้ว · revision ${result.revision} ยังไม่เปลี่ยนหน้าเมนูสาธารณะ`);
    } catch (reason) {
      setError(reason instanceof PublicApiError && reason.status === 409 ? "หมวดหมู่นี้มีการเปลี่ยนแปลงหรือใช้ slug แล้ว โหลดข้อมูลล่าสุดก่อนบันทึก" : "บันทึกร่างหมวดหมู่ไม่ได้ ตรวจสอบข้อมูลแล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function transition(action: "review" | "approve" | "publish" | "archive") {
    if (!selected) return;
    if (action === "archive" && !window.confirm("เก็บหมวดหมู่นี้เข้าคลังหรือไม่? ต้องเก็บหรือย้ายรายการเมนูที่ยังใช้งานก่อน")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await transitionAdminMenuCategory(selected.id, action, selected.revision, csrfToken, source);
      await onReload();
      if (action === "archive") { setSelectedId(null); setCreating(false); }
      setNotice(`อัปเดตหมวดหมู่เป็น ${result.state} แล้ว · revision ${result.revision}`);
    } catch (reason) {
      setError(reason instanceof PublicApiError ? reason.message : "ทำรายการหมวดหมู่ไม่สำเร็จ");
    } finally { setBusy(false); }
  }

  return (
    <section className="admin-category-workspace" aria-labelledby="admin-category-title">
      <header className="admin-category-heading"><div><p className="admin-kicker">หมวดหมู่ · {source === "protected_actual" ? "ข้อมูลจริง" : "เนื้อหาสังเคราะห์"}</p><h2 id="admin-category-title">จัดการหมวดหมู่เมนู</h2><p>เปลี่ยนลำดับหรือเนื้อหาได้ในร่าง และเผยแพร่เมื่อผ่านการตรวจทานแล้ว</p></div>
        {canWrite && <button className="admin-secondary-button" type="button" onClick={() => { setSelectedId(null); setCreating(true); setDraftEdit(null); setError(""); }}>＋ เพิ่มหมวดหมู่</button>}
      </header>
      {notice && <p className="admin-success" role="status">{notice}</p>}{error && <p className="admin-alert" role="alert">{error}</p>}
      <div className="admin-category-layout">
        <nav className="admin-category-list" aria-label="หมวดหมู่เมนู">
          {categories.map((category) => <button type="button" key={category.id} aria-pressed={selected?.id === category.id} className={selected?.id === category.id ? "is-selected" : ""}
            onClick={() => { setSelectedId(category.id); setCreating(false); setDraftEdit(null); setError(""); }}>
            <span><b>{category.name || category.slug}</b><small>{category.slug} · ลำดับ {category.sortOrder}</small></span><StateBadge state={category.state} />
          </button>)}
        </nav>
        {(selected || creating) ? <div className="admin-category-editor">
          <p className="admin-kicker">{selected ? `revision ${selected.revision}${selected.publishedRevision ? ` · เผยแพร่แล้ว ${selected.publishedRevision}` : " · ยังไม่เผยแพร่"}` : "หมวดหมู่ใหม่ · ร่าง"}</p>
          <form className="admin-menu-form" onSubmit={(event) => void save(event)}>
            <label><span>Slug</span><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} value={draft.slug} onChange={(event) => update((value) => ({ ...value, slug: event.target.value }))} /></label>
            <label><span>ลำดับที่เผยแพร่</span><input type="number" min="0" max="10000" step="1" value={draft.sortOrder} onChange={(event) => update((value) => ({ ...value, sortOrder: Number(event.target.value) }))} /></label>
            <div className="admin-category-order" aria-label="ปรับลำดับหมวดหมู่">
              <button type="button" aria-label="เลื่อนหมวดหมู่ขึ้น" onClick={() => update((value) => ({ ...value, sortOrder: Math.max(0, value.sortOrder - 1) }))}>↑ เลื่อนขึ้น</button>
              <button type="button" aria-label="เลื่อนหมวดหมู่ลง" onClick={() => update((value) => ({ ...value, sortOrder: Math.min(10000, value.sortOrder + 1) }))}>↓ เลื่อนลง</button>
            </div>
            {draft.translations.map((translation, index) => <fieldset className="admin-locale-fieldset" key={translation.locale}>
              <legend>{translation.locale === "th-TH" ? "ภาษาไทย" : "English"}</legend>
              <label><span>ชื่อหมวดหมู่</span><input required maxLength={160} value={translation.name} onChange={(event) => update((value) => ({ ...value, translations: value.translations.map((item, i) => i === index ? { ...item, name: event.target.value } : item) }))} /></label>
              <label><span>คำอธิบาย</span><textarea rows={2} maxLength={500} value={translation.description} onChange={(event) => update((value) => ({ ...value, translations: value.translations.map((item, i) => i === index ? { ...item, description: event.target.value } : item) }))} /></label>
            </fieldset>)}
            <button className="admin-primary-button" type="submit" disabled={!canWrite || busy}>{busy ? "กำลังบันทึก…" : "บันทึกร่างหมวดหมู่"}</button>
          </form>
          {selected && <section className="admin-workflow" aria-label="เผยแพร่หมวดหมู่">
            <div className="admin-workflow__actions">
              {selected.state === "draft" && can(session, "menu:review") && <button type="button" onClick={() => void transition("review")} disabled={busy}>ส่งตรวจทาน</button>}
              {selected.state === "review" && can(session, "menu:review") && <button type="button" onClick={() => void transition("approve")} disabled={busy}>อนุมัติหมวดหมู่</button>}
              {selected.state === "approved" && can(session, "menu:publish") && <button className="admin-primary-button" type="button" onClick={() => void transition("publish")} disabled={busy}>{source === "protected_actual" ? "เผยแพร่หมวดหมู่" : "เผยแพร่หมวดหมู่ในเครื่อง"}</button>}
              {can(session, "menu:archive") && <button className="admin-secondary-button" type="button" onClick={() => void transition("archive")} disabled={busy}>เก็บเข้าคลัง</button>}
            </div>
            {history.length > 0 && <div className="admin-history"><strong>ประวัติ revision</strong>{history.map((revision) => <span key={revision.revision}>revision {revision.revision} · {revision.state} · ลำดับ {revision.sortOrder}</span>)}</div>}
          </section>}
        </div> : <p className="admin-empty-note">เลือกหมวดหมู่เพื่อแก้ไข หรือเพิ่มหมวดหมู่ใหม่</p>}
      </div>
    </section>
  );
}

function WorkflowPanel({ item, history, session, source, busy, onAction, onRollback }: {
  item: AdminMenuItem;
  history: Awaited<ReturnType<typeof getAdminMenuRevisions>>["revisions"];
  session: AdminSession;
  source: MenuEditorSource;
  busy: boolean;
  onAction: (action: "review" | "approve" | "publish" | "archive", item?: AdminMenuItem) => void;
  onRollback: (revision: number) => void;
}) {
  return (
    <section className="admin-workflow" aria-labelledby="admin-workflow-title">
      <div><p className="admin-kicker">เผยแพร่แบบมี revision</p><h3 id="admin-workflow-title">ขั้นตอนถัดไป</h3></div>
      <div className="admin-workflow__actions">
        {item.state === "draft" && can(session, "menu:review") && <button type="button" onClick={() => onAction("review")} disabled={busy}>ส่งตรวจทาน</button>}
        {item.state === "review" && can(session, "menu:review") && <button type="button" onClick={() => onAction("approve")} disabled={busy}>อนุมัติ revision</button>}
        {item.state === "approved" && can(session, "menu:publish") && <button type="button" className="admin-primary-button" onClick={() => onAction("publish")} disabled={busy}>{source === "protected_actual" ? "เผยแพร่เมนู" : "เผยแพร่ในเครื่อง"}</button>}
      </div>
      {history.length > 1 && <div className="admin-history"><strong>ประวัติ revision</strong>{history.filter((revision) => revision.state === "published" && revision.revision !== item.revision).map((revision) => <button key={revision.revision} type="button" onClick={() => onRollback(revision.revision)} disabled={busy || !can(session, "menu:publish")}>กู้คืน revision {revision.revision} · ฿{(revision.priceSatang / 100).toFixed(2)}</button>)}</div>}
      <ol className="admin-workflow__steps"><li className={item.state === "draft" ? "is-current" : "is-done"}>ร่าง</li><li className={item.state === "review" ? "is-current" : ["approved", "published"].includes(item.state) ? "is-done" : ""}>ตรวจทาน</li><li className={item.state === "approved" ? "is-current" : item.state === "published" ? "is-done" : ""}>อนุมัติ</li><li className={item.state === "published" ? "is-current" : ""}>เผยแพร่</li></ol>
    </section>
  );
}

function MediaStudio({ session }: { session: AdminSession }) {
  const [response, setResponse] = useState<AdminMediaResponse | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locale, setLocale] = useState<"th-TH" | "en">("th-TH");
  const [metadataEdit, setMetadataEdit] = useState<{ key: string; alt: string; focal: { x: number; y: number } } | null>(null);
  const [rightsEdit, setRightsEdit] = useState<{ key: string; holder: string; sourceUrl: string; restrictions: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [preparedUpload, setPreparedUpload] = useState<PreparedBrowserImage | null>(null);
  const [uploadTarget, setUploadTarget] = useState<Awaited<ReturnType<typeof createAdminMediaUpload>> | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [altTh, setAltTh] = useState("");
  const [altEn, setAltEn] = useState("");
  const [rightsHolder, setRightsHolder] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rightsRestrictions, setRightsRestrictions] = useState("");
  const [replacementOf, setReplacementOf] = useState("");
  const uploadAbort = useRef<AbortController | null>(null);
  const canWrite = can(session, "media:write");
  const canUpload = can(session, "media.upload");
  const canReview = can(session, "media:review");
  const assets = response?.assets ?? [];
  const selected = assets.find((asset) => asset.id === selectedId) ?? null;
  const replacementTarget = assets.find((asset) => asset.id === replacementOf) ?? null;
  const metadataKey = selected ? `${selected.id}:${selected.revision}:${locale}` : "";
  const initialMetadata = { alt: locale === "th-TH" ? selected?.alt ?? "" : selected?.altEn ?? "", focal: selected?.focalPoint ?? { x: 0.5, y: 0.5 } };
  const metadata = metadataEdit?.key === metadataKey ? metadataEdit : { key: metadataKey, ...initialMetadata };
  const rights = rightsEdit?.key === metadataKey ? rightsEdit : { key: metadataKey, holder: selected?.rightsHolder ?? "", sourceUrl: selected?.sourceUrl ?? "", restrictions: selected?.rightsRestrictions ?? "" };
  const alt = metadata.alt;
  const focal = metadata.focal;

  async function reload(archived = showArchived) {
    setResponse(await getAdminMedia(archived));
  }

  useEffect(() => {
    let active = true;
    void getAdminMedia().then((result) => { if (active) setResponse(result); }).catch(() => { if (active) setError("โหลดทะเบียนสื่อไม่ได้"); });
    return () => { active = false; };
  }, []);

  const categories = [...new Set(assets.map((asset) => asset.category))].sort();
  const filtered = assets.filter((asset) => (!category || asset.category === category)
    && `${asset.id} ${asset.alt ?? ""} ${asset.altEn ?? ""} ${asset.tags.join(" ")} ${asset.sourcePlatform} ${asset.venueReview}`.toLowerCase().includes(query.toLowerCase()));

  async function saveMetadata(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await updateAdminMedia(selected.id, {
        locale, alt, focalX: focal.x, focalY: focal.y, expectedRevision: selected.revision,
        rightsHolder: rights.holder.trim() || null, sourceUrl: rights.sourceUrl.trim() || null,
        rightsRestrictions: rights.restrictions.trim() || null,
      }, session.csrfToken);
      await reload();
      setNotice(`บันทึกข้อมูล ${selected.id} แล้ว · revision ${result.revision}`);
    } catch (reason) {
      setError(reason instanceof PublicApiError && reason.status === 409 ? "ข้อมูลเปลี่ยนจากอีกหน้าต่างแล้ว โหลดข้อมูลล่าสุดก่อนบันทึก" : "บันทึกข้อมูลสื่อไม่ได้ ตรวจคำบรรยายแล้วลองอีกครั้ง");
    } finally { setBusy(false); }
  }

  async function toggleArchive() {
    if (!selected) return;
    const next = !selected.archived;
    if (next && !window.confirm(`เก็บ ${selected.id} เข้าคลังหรือไม่? ไฟล์และประวัติจะไม่ถูกลบ`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await setAdminMediaArchived(selected.id, next, selected.revision, session.csrfToken);
      setSelectedId(null);
      await reload();
      setNotice(next ? `${selected.id} ถูกเก็บเข้าคลังแล้ว` : `${selected.id} กลับมาอยู่ในคลังแล้ว · revision ${result.revision}`);
    } catch { setError("เปลี่ยนสถานะคลังสื่อไม่ได้ ข้อมูลเดิมยังคงอยู่"); }
    finally { setBusy(false); }
  }

  async function startUpload() {
    const file = uploadFiles[0];
    if (!file) return;
    setUploadBusy(true); setUploadError(""); setError("");
    const controller = new AbortController();
    uploadAbort.current = controller;
    try {
      const prepared = preparedUpload ?? await prepareBrowserImage(file);
      if (!preparedUpload) setPreparedUpload(prepared);
      const target = uploadTarget ?? await createAdminMediaUpload({
        filename: file.name,
        source: prepared.source,
        derivative: prepared.derivativeInfo,
        sourceUrl: sourceUrl.trim() || null,
        rightsHolder: rightsHolder.trim() || null,
        rightsRestrictions: rightsRestrictions.trim() || null,
        replacementOf: replacementTarget ? { id: replacementTarget.id, expectedRevision: replacementTarget.revision } : null,
        altTh,
        altEn,
      }, session.csrfToken);
      if (!uploadTarget) setUploadTarget(target);
      await transferAdminMediaUpload(target.uploadId, "original", prepared.original, target.uploadToken, session.csrfToken,
        (loaded, total) => setUploadProgress(Math.round(loaded / total * 45)), controller.signal);
      await transferAdminMediaUpload(target.uploadId, "derivative", prepared.derivative, target.uploadToken, session.csrfToken,
        (loaded, total) => setUploadProgress(45 + Math.round(loaded / total * 55)), controller.signal);
      const result = await finalizeAdminMediaUpload(target.uploadId, target.uploadToken, session.csrfToken);
      setUploadProgress(0);
      setUploadTarget(null); setPreparedUpload(null); setUploadFiles((files) => files.slice(1));
      setAltTh(""); setAltEn(""); setSourceUrl(""); setRightsHolder(""); setRightsRestrictions(""); setReplacementOf("");
      await reload(); setSelectedId(result.assetId);
      setNotice(`${file.name} ถูกเก็บเป็นต้นฉบับส่วนตัวแล้ว · รอตรวจสิทธิ์และภาพแสดงผล`);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") setUploadError("ยกเลิกการส่งไฟล์แล้ว คุณสามารถลองใหม่หรือยกเลิกรายการนี้ได้");
      else setUploadError(reason instanceof Error ? reason.message : "ส่งไฟล์ไม่สำเร็จ ตรวจข้อมูลแล้วลองใหม่");
    } finally { uploadAbort.current = null; setUploadBusy(false); }
  }

  async function cancelUpload() {
    uploadAbort.current?.abort();
    if (uploadTarget) {
      try { await cancelAdminMediaUpload(uploadTarget.uploadId, uploadTarget.uploadToken, session.csrfToken); }
      catch { setUploadError("หยุดการส่งแล้ว แต่ยืนยันการลบไฟล์ชั่วคราวไม่ได้ โหลดรายการใหม่ก่อนเริ่มอีกครั้ง"); return; }
    }
    setUploadTarget(null); setPreparedUpload(null); setUploadFiles((files) => files.slice(1)); setUploadProgress(0);
    setUploadError(""); setNotice("ยกเลิกรายการอัปโหลดแล้ว ไฟล์ต้นฉบับไม่ถูกเผยแพร่");
  }

  async function reviewSelected(decision: "approve-local" | "reject") {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await reviewAdminMedia(selected.id, { expectedRevision: selected.revision, decision }, session.csrfToken);
      await reload();
      setNotice(decision === "approve-local"
        ? selected.replacementOfId ? `อนุมัติและแทนภาพ ${selected.replacementOfId} ในตำแหน่งเดิมสำหรับการพัฒนาแล้ว · การยอมรับจากเจ้าของร้านยังรออยู่` : "อนุมัติภาพแสดงผลสำหรับการพัฒนาในเครื่องแล้ว · การยอมรับจากเจ้าของร้านยังรออยู่"
        : "ปฏิเสธไฟล์นี้แล้ว ภาพจะไม่ปรากฏต่อสาธารณะ");
    } catch (reason) { setError(reason instanceof PublicApiError && reason.status === 409 ? "ข้อมูลเปลี่ยนหรือยังไม่พร้อมตรวจ โหลดข้อมูลล่าสุดก่อนลองอีกครั้ง" : "บันทึกผลการตรวจสื่อไม่ได้"); }
    finally { setBusy(false); }
  }

  return (
    <section className="admin-view">
      <PageHeading eyebrow="คลังสื่อ · ตรวจสอบสิทธิ์" title="Media Studio" note="ต้นฉบับและไฟล์ความละเอียดสูงยังคงเป็นส่วนตัว ภาพแสดงผลจาก responsive derivatives ที่ผ่านการตรวจ checksum แล้ว" />
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {canUpload && <form className="admin-media-upload" onSubmit={(event) => { event.preventDefault(); void startUpload(); }}>
        <div><p className="admin-kicker">นำเข้าภาพ · ต้นฉบับเป็นส่วนตัว</p><h2>อัปโหลดภาพ</h2><p>เลือก JPEG, PNG หรือ WebP ไม่เกิน 10 MB ระบบสร้าง WebP สำหรับเว็บในเบราว์เซอร์ และตรวจชนิดภาพกับ checksum ฝั่ง Worker อีกครั้ง</p></div>
        <label className="admin-media-upload__file"><span>ไฟล์จากอุปกรณ์</span><input aria-label="เลือกภาพจากอุปกรณ์" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadBusy || Boolean(uploadTarget)} onChange={(event) => { const files = [...(event.target.files ?? [])]; setUploadFiles(files); setPreparedUpload(null); setUploadTarget(null); setUploadProgress(0); setUploadError(""); }} /></label>
        <p className="admin-upload-queue" aria-live="polite">{uploadFiles.length ? `${uploadFiles[0]?.name} · คิว ${uploadFiles.length} ไฟล์` : "เลือกได้หลายไฟล์ ระบบส่งทีละไฟล์เพื่อให้ใส่คำบรรยายแยกภาพได้"}</p>
        <div className="admin-media-upload__fields">
          <label><span>คำบรรยายภาษาไทย</span><input required maxLength={500} value={altTh} onChange={(event) => setAltTh(event.target.value)} /></label>
          <label><span>English alt text</span><input required maxLength={500} value={altEn} onChange={(event) => setAltEn(event.target.value)} /></label>
          <label><span>ผู้ถือสิทธิ์ · ถ้าทราบ</span><input maxLength={200} value={rightsHolder} onChange={(event) => setRightsHolder(event.target.value)} /></label>
          <label><span>ที่มาของภาพ · URL หากมี</span><input type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} /></label>
          <label className="admin-media-upload__wide"><span>แทนที่ภาพที่มีตำแหน่งใช้งาน</span><select value={replacementOf} onChange={(event) => setReplacementOf(event.target.value)}><option value="">ไม่แทนที่ภาพเดิม</option>{assets.filter((asset) => selectableMedia(asset) && !asset.replacedById).map((asset) => <option key={asset.id} value={asset.id}>{asset.id} · {asset.placementReferences.length} ตำแหน่ง</option>)}</select></label>
          <label className="admin-media-upload__wide"><span>ข้อจำกัดหรือหมายเหตุสิทธิ์ · ถ้ามี</span><textarea rows={2} maxLength={1000} value={rightsRestrictions} onChange={(event) => setRightsRestrictions(event.target.value)} /></label>
        </div>
        {replacementTarget && <p className="admin-upload-expiry">ผลต่อหน้าเว็บ: {replacementTarget.placementReferences.length ? replacementTarget.placementReferences.map((item) => `${item.pageSlug ?? "หน้าเมนู"} · ${item.type} · ${item.locale ?? "ทุกภาษา"}`).join("; ") : "ยังไม่มีตำแหน่งที่อ้างถึงภาพนี้"}. ผู้จัดการจะตรวจภาพใหม่ก่อนสลับตำแหน่ง และระบบเก็บไฟล์เดิมไว้ในคลัง</p>}
        {uploadTarget && <p className="admin-upload-expiry">เป้าหมายส่งไฟล์หมดอายุ {new Date(uploadTarget.expiresAt).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok" })} · การส่งซ้ำใช้ checksum เดิมเท่านั้น</p>}
        {(uploadBusy || uploadProgress > 0) && <progress aria-label="ความคืบหน้าการอัปโหลด" max={100} value={uploadProgress} />}
        {uploadError && <p className="admin-alert" role="alert">{uploadError}</p>}
        <div className="admin-media-upload__actions"><button className="admin-primary-button" type="submit" disabled={!uploadFiles.length || uploadBusy || !altTh.trim() || !altEn.trim()}>{uploadBusy ? "กำลังอัปโหลด…" : uploadTarget ? "ลองส่งรายการนี้อีกครั้ง" : "อัปโหลดและส่งตรวจ"}</button>{(uploadBusy || uploadTarget) && <button className="admin-secondary-button" type="button" onClick={() => void cancelUpload()}>ยกเลิกไฟล์นี้</button>}</div>
      </form>}
      <div className="admin-media-toolbar">
        <label className="admin-search"><span>ค้นหาภาพ แท็ก หรือที่มา</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="รหัสภาพ คำบรรยาย แท็ก หรือแหล่งที่มา" /></label>
        <label><span>หมวดหมู่</span><select aria-label="หมวดหมู่สื่อ" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">ทุกหมวดหมู่</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="admin-media-archived"><input type="checkbox" checked={showArchived} onChange={(event) => { const archived = event.target.checked; setShowArchived(archived); setSelectedId(null); void reload(archived).catch(() => setError("โหลดทะเบียนสื่อไม่ได้")); }} /> แสดงภาพที่เก็บเข้าคลัง</label>
        <span>{filtered.length} / {assets.length} ภาพ</span>
      </div>
      {!response && !error && <p className="admin-inline-loading" role="status">กำลังอ่านทะเบียนสื่อ…</p>}
      <div className="admin-media-grid">{filtered.map((asset) => {
        const media = mediaById.get(asset.id);
        return <article className="admin-media-card" key={asset.id}>
          <button className="admin-media-card__select" type="button" aria-pressed={asset.id === selectedId} aria-label={`เลือกภาพ ${asset.id}`} onClick={() => { setSelectedId(asset.id); setError(""); }}>
            {media ? <ResponsivePhoto asset={media} locale="th" imageClassName="admin-media-card__image" sizes="(max-width: 700px) 90vw, 30vw" /> : asset.derivativeCount > 0 ? <img className="admin-media-card__image" src={adminMediaPreviewUrl(asset.id)} alt={asset.alt || asset.sourceFilename || "ภาพที่รอตรวจ"} /> : <span className="admin-media-card__placeholder">{asset.id}</span>}
          </button>
          <div className="admin-media-card__body"><div className="admin-media-card__id"><b>{asset.id}</b><span>{asset.localDevelopmentApproved ? "อนุมัติสำหรับพัฒนาในเครื่อง" : asset.rightsState === "rejected" ? "ปฏิเสธแล้ว" : "รอตรวจสิทธิ์"}</span></div><p>{asset.alt ?? "ยังไม่มีคำบรรยาย"}</p><div className="admin-media-tags"><span>{asset.category}</span>{asset.tags.map((tag) => <span key={tag}>{tag}</span>)}</div><dl><div><dt>ต้นฉบับ · pixels</dt><dd>{asset.width && asset.height ? `${asset.width} × ${asset.height}` : "ไม่ทราบ"}</dd></div><div><dt>เว็บ derivatives</dt><dd>{asset.derivativeCount} · {(asset.derivativeBytes / 1024).toFixed(0)} KB</dd></div><div><dt>สิทธิ์ใช้เชิงพาณิชย์</dt><dd>{asset.rightsState === "approved" ? "ผ่านการตรวจ" : "รอตรวจ"}</dd></div><div><dt>ผู้ถือสิทธิ์</dt><dd>{asset.rightsHolder ?? "ไม่ระบุ"}</dd></div><div><dt>แทนที่ภาพ</dt><dd>{asset.replacementOfId ?? asset.replacedById ?? "ไม่มี"}</dd></div><div><dt>ตรวจสถานที่</dt><dd>{reviewLabel(asset.venueReview)}</dd></div><div><dt>ตรวจบุคคล</dt><dd>{reviewLabel(asset.peopleReview)}</dd></div></dl>{asset.sourceUrl && <a href={asset.sourceUrl} target="_blank" rel="noreferrer">เปิดที่มาของภาพ</a>}</div>
        </article>;
      })}</div>
      {selected && <section className="admin-media-detail" aria-labelledby="admin-media-detail-title">
        <header><div><p className="admin-kicker">รายละเอียดภาพ · revision {selected.revision}</p><h2 id="admin-media-detail-title">{selected.id} · {selected.category}</h2></div><span className="admin-state">{selected.archived ? "เก็บเข้าคลัง" : selected.publicationStatus === "approved" ? "อนุมัติร้าน" : "รอเจ้าของร้าน"}</span></header>
        <div className="admin-media-detail__layout">
          <div className="admin-media-detail__preview">{mediaById.get(selected.id) ? <ResponsivePhoto asset={mediaById.get(selected.id)} locale={locale === "th-TH" ? "th" : "en"} alt={alt || (locale === "th-TH" ? "ยังไม่มีคำบรรยาย" : "No alt text yet")} focalPoint={{ desktop: focal, mobile: mediaById.get(selected.id)?.focalPoint.mobile ?? null }} sizes="(max-width: 800px) 90vw, 40vw" /> : selected.derivativeCount > 0 ? <img src={adminMediaPreviewUrl(selected.id)} alt={alt || selected.sourceFilename || "ภาพที่รอตรวจ"} /> : <p>{selected.sourceFilename ?? selected.id} · กำลังส่งไฟล์</p>}</div>
          <div className="admin-media-detail__body">
            <form className="admin-media-edit" onSubmit={(event) => void saveMetadata(event)}>
              <label><span>ภาษา alt text</span><select value={locale} onChange={(event) => setLocale(event.target.value as "th-TH" | "en")}><option value="th-TH">ไทย · th-TH</option><option value="en">English · en</option></select></label>
              <label><span>คำบรรยายภาพ</span><textarea required maxLength={500} rows={3} value={alt} onChange={(event) => setMetadataEdit({ ...metadata, alt: event.target.value })} /></label>
              <label><span>ผู้ถือสิทธิ์ · หากทราบ</span><input maxLength={200} value={rights.holder} onChange={(event) => setRightsEdit({ ...rights, holder: event.target.value })} /></label>
              <label><span>ที่มาของภาพ · URL หากมี</span><input type="url" value={rights.sourceUrl} onChange={(event) => setRightsEdit({ ...rights, sourceUrl: event.target.value })} /></label>
              <label><span>ข้อจำกัดหรือหมายเหตุสิทธิ์</span><textarea maxLength={1000} rows={2} value={rights.restrictions} onChange={(event) => setRightsEdit({ ...rights, restrictions: event.target.value })} /></label>
              <div className="admin-focal-controls"><h3>จุดโฟกัสภาพ · desktop preview</h3><label><span>แนวนอน · {Math.round(focal.x * 100)}%</span><input type="range" min="0" max="1" step="0.1" value={focal.x} onChange={(event) => setMetadataEdit({ ...metadata, focal: { ...focal, x: Number(event.target.value) } })} /></label><label><span>แนวตั้ง · {Math.round(focal.y * 100)}%</span><input type="range" min="0" max="1" step="0.1" value={focal.y} onChange={(event) => setMetadataEdit({ ...metadata, focal: { ...focal, y: Number(event.target.value) } })} /></label></div>
              <button className="admin-primary-button" type="submit" disabled={!canWrite || busy}>{busy ? "กำลังบันทึก…" : "บันทึกคำบรรยายและจุดโฟกัส"}</button>
            </form>
            <dl className="admin-media-rights"><div><dt>สถานะสิทธิ์</dt><dd>{selected.rightsState} · {selected.commercialStatus}</dd></div><div><dt>ข้อจำกัดเฉพาะภาพ</dt><dd>{selected.rightsRestrictions ?? "ไม่มีข้อจำกัดเฉพาะใน manifest"}</dd></div><div><dt>การตรวจวันที่ในแหล่งเดิม</dt><dd>{selected.publicationDateStatus ?? "ไม่มีข้อมูล"}</dd></div><div><dt>การอ้างอิงตำแหน่ง</dt><dd>{selected.placementReferences.length ? selected.placementReferences.map((item) => `${item.pageSlug} · ${item.type} · ${item.locale}`).join("; ") : "ยังไม่มีตำแหน่งในหน้า CMS"}</dd></div></dl>
            {selected.sourceFilename && <p className="admin-upload-expiry">ไฟล์ต้นฉบับส่วนตัว: {selected.sourceFilename} · การเผยแพร่จาก Media Studio ใช้ derivative เท่านั้น</p>}
            {selected.sourcePlatform === "browser-upload" && selected.rightsState === "review" && selected.derivativeCount > 0 && <div className="admin-media-upload__actions"><button className="admin-primary-button" type="button" disabled={!canReview || busy} onClick={() => void reviewSelected("approve-local")}>อนุมัติภาพสำหรับพัฒนาในเครื่อง</button><button className="admin-secondary-button" type="button" disabled={!canReview || busy} onClick={() => void reviewSelected("reject")}>ปฏิเสธภาพ</button></div>}
            <button className="admin-secondary-button" type="button" onClick={() => void toggleArchive()} disabled={!canWrite || busy}>{selected.archived ? "กู้คืนจากคลัง" : "เก็บเข้าคลังแบบไม่ลบไฟล์"}</button>
            {selected.sourceUrl && <a className="admin-media-source" href={selected.sourceUrl} target="_blank" rel="noreferrer">เปิดโพสต์ต้นทางและการระบุที่มา</a>}
          </div>
        </div>
      </section>}
      {!filtered.length && response && <p className="admin-empty-note">ไม่พบภาพตามตัวกรองนี้</p>}
      <p className="admin-media-footnote">ภาพใหม่จะไม่แสดงบนเว็บไซต์จนกว่าผู้มีสิทธิ์ตรวจสิทธิ์และอนุมัติ derivative สำหรับพัฒนาในเครื่อง การอนุมัตินี้ไม่ใช่การยอมรับจากเจ้าของร้าน</p>
    </section>
  );
}

function UnavailableSection({ section }: { section: Section }) {
  return <section className="admin-view"><PageHeading eyebrow="ยังไม่เปิดใช้งาน" title={section} note="ส่วนนี้จะแสดงเมื่อมี workflow และสิทธิ์ที่ตรวจสอบได้ครบถ้วน" /><div className="admin-panel admin-unavailable"><CircleHelp aria-hidden="true" /><p>ยังไม่มีข้อมูลหรือการดำเนินการจริงในส่วนนี้</p><span>ไม่มีตัวเลขจำลองหรือปุ่มที่ทำให้เข้าใจว่ารายการสำเร็จ</span></div></section>;
}

function RestrictedSection({ name }: { name: string }) {
  return <section className="admin-view"><PageHeading eyebrow="ต้องมีสิทธิ์เพิ่มเติม" title={name} note="บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลในส่วนนี้" /><p className="admin-alert" role="alert">การเข้าถึงถูกปฏิเสธโดยการตรวจสอบสิทธิ์ฝั่งเซิร์ฟเวอร์</p></section>;
}

function PageHeading({ eyebrow, title, note }: { eyebrow: string; title: string; note: string }) {
  return <header className="admin-page-heading"><p className="admin-kicker">{eyebrow}</p><h1>{title}</h1><p>{note}</p></header>;
}

function StateBadge({ state }: { state: string }) {
  const labels: Record<string, string> = { draft: "ร่าง", review: "รอตรวจ", approved: "อนุมัติแล้ว", published: "เผยแพร่", archived: "เก็บเข้าคลัง", unpublished: "ยังไม่เผยแพร่" };
  return <span className={`admin-state admin-state--${state}`}>{labels[state] ?? state}</span>;
}

function can(session: AdminSession, capability: string) {
  return session.capabilities.includes("*") || session.capabilities.includes(capability);
}

function selectableMedia(asset: AdminMediaResponse["assets"][number]) {
  return !asset.archived && asset.rightsState === "approved" && (asset.localDevelopmentApproved || asset.publicationStatus === "approved");
}

const roleName: Record<AdminSession["user"]["role"], string> = { owner: "เจ้าของ · สังเคราะห์", manager: "ผู้จัดการ · สังเคราะห์", marketing: "การตลาด · สังเคราะห์", staff: "พนักงาน · สังเคราะห์" };

type MenuOptionDraft = { id: string; nameTh: string; nameEn: string; addPrice: string };

function priceToSatang(value: string) {
  const [baht, fraction = ""] = value.split(".");
  return Number(baht) * 100 + Number(fraction.padEnd(2, "0"));
}

function blankDraft(categoryId = "") {
  return {
    slug: "",
    categoryId,
    price: "",
    preparationStation: null as "food" | "beverage" | null,
    available: true,
    soldOut: false,
    imageId: "",
    optionChoices: [] as MenuOptionDraft[],
    translations: [
      { locale: "th-TH" as const, name: "", description: "", allergenNote: "" },
      { locale: "en" as const, name: "", description: "", allergenNote: "" },
    ],
  };
}

function blankPageDraft(slug = "", kind: "page" | "experience" = "page"): PageDraft {
  return { slug, kind, title: "", description: "", blocks: [] };
}

function updateTranslation<T extends ReturnType<typeof blankDraft>>(
  setDraft: React.Dispatch<React.SetStateAction<T>>,
  draft: T,
  index: number,
  field: "name" | "description" | "allergenNote",
  value: string,
) {
  setDraft({ ...draft, translations: draft.translations.map((translation, slot) => slot === index ? { ...translation, [field]: value } : translation) });
}

function reviewLabel(text: string) {
  if (/uncertain|unverified/i.test(text) || text.includes("UNVERIFIED")) return "ยังไม่ยืนยัน";
  if (/no visible|not evident/i.test(text)) return "ตรวจแล้ว";
  return text;
}
