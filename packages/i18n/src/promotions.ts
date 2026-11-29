import type { Locale } from "./catalogs";

export const promotionsCopy: Record<Locale, {
  intro: string;
  empty: string;
  loading: string;
  error: string;
  synthetic: string;
  validity: string;
  expired: string;
}> = {
  th: {
    intro: "ข้อเสนอที่แสดงที่นี่ต้องผ่านการอนุมัติและอยู่ในช่วงเวลาที่กำหนด",
    empty: "ยังไม่มีโปรโมชันที่เผยแพร่ในขณะนี้",
    loading: "กำลังตรวจสอบโปรโมชัน…",
    error: "ยังโหลดโปรโมชันไม่ได้ กรุณาลองอีกครั้ง",
    synthetic: "ข้อมูลสังเคราะห์สำหรับพัฒนา · ไม่ใช่ข้อเสนอจากร้าน",
    validity: "ช่วงเวลาที่ระบุ",
    expired: "ข้อเสนอจากลิงก์นี้สิ้นสุดหรือหยุดแสดงแล้ว โปรดตรวจสอบข้อเสนอที่ยังมีผลด้านล่าง",
  },
  en: {
    intro: "Offers shown here must be approved and within their published validity dates.",
    empty: "There are no published offers right now.",
    loading: "Checking current offers…",
    error: "Offers could not be loaded. Please try again.",
    synthetic: "Synthetic development data · not a restaurant offer",
    validity: "Published validity",
    expired: "The offer from this link has ended or is paused. Check the currently available offers below.",
  },
};
