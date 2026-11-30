export type BillDiscount = {
  discountBeforeSatang: number;
  totalBeforeSatang: number;
  amountSatang: number;
};

export function calculateBillDiscount(input: BillDiscount) {
  const { discountBeforeSatang, totalBeforeSatang, amountSatang } = input;
  if (!Number.isSafeInteger(discountBeforeSatang) || discountBeforeSatang < 0
    || !Number.isSafeInteger(totalBeforeSatang) || totalBeforeSatang <= 0
    || !Number.isSafeInteger(amountSatang) || amountSatang <= 0 || amountSatang >= totalBeforeSatang) {
    throw new Error("The discount must be positive and leave a payable bill balance.");
  }
  const discountAfterSatang = discountBeforeSatang + amountSatang;
  const totalAfterSatang = totalBeforeSatang - amountSatang;
  if (!Number.isSafeInteger(discountAfterSatang) || !Number.isSafeInteger(totalAfterSatang)
    || discountAfterSatang + totalAfterSatang !== discountBeforeSatang + totalBeforeSatang) {
    throw new Error("The discount is outside the supported THB amount range.");
  }
  return { discountAfterSatang, totalAfterSatang };
}
