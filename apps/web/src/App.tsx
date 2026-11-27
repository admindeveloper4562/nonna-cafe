import { useRef } from "react";
import { ActionLink } from "../../../packages/ui/src";

const moments = [
  {
    time: "แสงแรก",
    title: "เริ่มวันอย่างช้า ๆ",
    art: "moment-card__art--morning",
  },
  {
    time: "แสงเย็น",
    title: "พักใจในช่วงบ่าย",
    art: "moment-card__art--evening",
  },
  {
    time: "ยามค่ำ",
    title: "ปล่อยวันให้ผ่านไป",
    art: "moment-card__art--night",
  },
] as const;

export function App() {
  const navigationDialog = useRef<HTMLDialogElement>(null);
  const closeNavigation = () => navigationDialog.current?.close();

  return (
    <>
      <a className="skip-link" href="#main-content">
        ข้ามไปยังเนื้อหาหลัก
      </a>

      <p className="prototype-note">
        <span className="prototype-note__dot" aria-hidden="true" />
        เว็บไซต์ต้นแบบ · เนื้อหาและภาพประกอบรอการยืนยันจากร้าน
      </p>

      <header className="site-header">
        <a className="wordmark" href="#top">
          <span className="wordmark__thai">นอนนา</span>
          <span className="wordmark__latin">NONNA CAFE · KHON KAEN</span>
        </a>

        <nav className="desktop-nav" aria-label="เมนูหลัก">
          <a href="#story">เรื่องราว</a>
          <a href="#menu">เมนู</a>
          <a href="#moments">บรรยากาศ</a>
          <a href="#visit">การมาเยือน</a>
        </nav>

        <a className="header-reserve" href="#visit">
          ช่องทางสำรองที่นั่ง <span aria-hidden="true">↗</span>
        </a>

        <button
          className="menu-toggle"
          type="button"
          aria-haspopup="dialog"
          aria-label="เปิดเมนูหลัก"
          onClick={() => navigationDialog.current?.showModal()}
        >
          <span />
          <span />
        </button>

        <dialog
          className="mobile-navigation"
          aria-labelledby="mobile-navigation-title"
          ref={navigationDialog}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeNavigation();
          }}
        >
          <div className="mobile-navigation__top">
            <p id="mobile-navigation-title">นอนนา คาเฟ่</p>
            <button type="button" onClick={closeNavigation}>
              ปิด <span aria-hidden="true">×</span>
            </button>
          </div>
          <nav aria-label="เมนูหลัก">
            <a href="#story" onClick={closeNavigation}>เรื่องราว</a>
            <a href="#menu" onClick={closeNavigation}>เมนู</a>
            <a href="#moments" onClick={closeNavigation}>บรรยากาศ</a>
            <a href="#visit" onClick={closeNavigation}>การมาเยือน</a>
          </nav>
          <p>ข้อมูลจริงและช่องทางติดต่อจะเพิ่มหลังร้านยืนยัน</p>
        </dialog>
      </header>

      <main id="main-content">
        <section className="hero" id="top" aria-labelledby="hero-title">
          <img
            className="hero__artwork"
            src="/artwork/rice-field-evening.svg"
            alt=""
            aria-hidden="true"
            width="1800"
            height="1200"
            fetchPriority="high"
          />
          <div className="hero__veil" aria-hidden="true" />
          <div className="hero__content page-width">
            <p className="eyebrow">นอนนา คาเฟ่ · ขอนแก่น</p>
            <h1 id="hero-title">
              ความสุขกลาง
              <br />
              <span>ทุ่งนา</span>
            </h1>
            <p className="hero__description">
              ช่วงเวลาเรียบง่ายที่ค่อย ๆ พาใจกลับมาอยู่กับปัจจุบัน
            </p>
            <div className="hero__actions">
              <ActionLink href="#menu">สำรวจเมนู</ActionLink>
              <ActionLink appearance="outline" href="#visit">
                ช่องทางสำรองที่นั่ง
              </ActionLink>
            </div>
          </div>
          <p className="hero__caption">
            ภาพประกอบแนวคิด · ไม่ใช่ภาพถ่ายสถานที่จริง
          </p>
          <a className="hero__scroll" href="#story">
            <span aria-hidden="true" />
            เลื่อนลงไปอ่านเรื่องราว
          </a>
        </section>

        <section className="story section-pad" id="story" aria-labelledby="story-title">
          <div className="story__layout page-width">
            <p className="section-index">01 <span>แนวคิด</span></p>
            <div className="story__copy">
              <p className="eyebrow eyebrow--dark">พื้นที่ของเรา</p>
              <h2 id="story-title">เว้นที่ว่างให้วันธรรมดา</h2>
              <p>
                ถ้อยคำนี้เป็นแนวทางสำหรับหน้าแรกเท่านั้น เรื่องราวจริงของร้านจะเล่าจากข้อมูล
                และประสบการณ์ที่เจ้าของร้านยืนยัน
              </p>
              <a className="text-link" href="#moments">
                มองบรรยากาศในแต่ละช่วงเวลา <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div className="story__ornament" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        </section>

        <section className="menu-section section-pad" id="menu" aria-labelledby="menu-title">
          <div className="menu-section__layout page-width">
            <div className="menu-section__intro">
              <p className="section-index">02 <span>เมนู</span></p>
              <p className="eyebrow eyebrow--dark">เมนู</p>
              <h2 id="menu-title">รสชาติที่รอให้คุณค้นพบ</h2>
              <p>
                รายการอาหาร เครื่องดื่ม ราคา และข้อมูลสารก่อภูมิแพ้จะแสดงหลังได้รับการยืนยันจากร้าน
              </p>
            </div>
            <div className="menu-placeholder">
              <span className="menu-placeholder__number">01 / เมนู</span>
              <span className="menu-placeholder__line" aria-hidden="true" />
              <p>เมนูและราคาฉบับล่าสุด</p>
              <p className="menu-placeholder__status">รอข้อมูลที่ร้านอนุมัติ</p>
            </div>
          </div>
        </section>

        <section className="moments-section section-pad" id="moments" aria-labelledby="moments-title">
          <div className="page-width">
            <div className="moments-section__heading">
              <div>
                <p className="section-index">03 <span>บรรยากาศ</span></p>
                <p className="eyebrow eyebrow--dark">จากกลางวันถึงค่ำ</p>
                <h2 id="moments-title">ทุกช่วงเวลา มีจังหวะของตัวเอง</h2>
              </div>
              <p className="moments-section__note">
                ภาพกราฟิกด้านล่างเป็นภาพประกอบแนวคิด ไม่ได้แสดงสภาพสถานที่จริง
              </p>
            </div>

            <div className="moments-grid">
              {moments.map((moment, index) => (
                <article className="moment-card" key={moment.time}>
                  <div className={"moment-card__art " + moment.art} aria-hidden="true">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="moment-card__copy">
                    <p>{moment.time}</p>
                    <h3>{moment.title}</h3>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="visit-section section-pad" id="visit" aria-labelledby="visit-title">
          <div className="visit-section__layout page-width">
            <div>
              <p className="section-index section-index--light">04 <span>การมาเยือน</span></p>
              <p className="eyebrow">วางแผนการมาเยือน</p>
              <h2 id="visit-title">แล้วพบกันที่ขอนแก่น</h2>
              <p className="visit-section__intro">
                ที่อยู่ เวลาเปิดบริการ ช่องทางติดต่อ และการสำรองที่นั่ง
                อยู่ระหว่างรอการยืนยันจากร้าน
              </p>
            </div>
            <dl className="visit-details">
              <div>
                <dt>ที่ตั้ง</dt>
                <dd>ขอนแก่น · รอยืนยันพิกัด</dd>
              </div>
              <div>
                <dt>เวลาเปิดบริการ</dt>
                <dd>รอยืนยันจากร้าน</dd>
              </div>
              <div>
                <dt>สำรองที่นั่ง</dt>
                <dd>ยังไม่เปิดรับจองผ่านเว็บไซต์ต้นแบบ</dd>
              </div>
            </dl>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-footer__main page-width">
          <a className="wordmark wordmark--footer" href="#top">
            <span className="wordmark__thai">นอนนา</span>
            <span className="wordmark__latin">NONNA CAFE</span>
          </a>
          <p>ต้นแบบเว็บไซต์ภาษาไทย · ขอนแก่น</p>
          <a href="#top" className="back-to-top">
            กลับขึ้นด้านบน <span aria-hidden="true">↑</span>
          </a>
        </div>
        <div className="site-footer__note page-width">
          <p>
            ภาพประกอบเป็นกราฟิกแนวคิด ไม่ใช่ภาพถ่ายของสถานที่จริง
            เมนู ราคา เวลาเปิด พิกัด และข้อความทั้งหมดรอการตรวจทานจากร้าน
          </p>
          <span>ต้นแบบ · ยังไม่เปิดรับจอง</span>
        </div>
      </footer>
    </>
  );
}
