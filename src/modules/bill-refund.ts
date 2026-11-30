export type BillRefundBalance = {
  totalSatang: number;
  tipTotalSatang: number;
  paidSatang: number;
  tipPaidSatang: number;
  amountSatang: number;
  tipSatang: number;
};

export function calculateRefundStatus(input: BillRefundBalance) {
  const values = Object.values(input);
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0)
    || input.paidSatang > input.totalSatang || input.tipPaidSatang > input.tipTotalSatang
    || input.amountSatang > input.paidSatang || input.tipSatang > input.tipPaidSatang
    || input.amountSatang + input.tipSatang <= 0) {
    throw new Error("The refund exceeds the verified balance or is outside the supported satang range.");
  }

  const billPaidAfter = input.paidSatang - input.amountSatang;
  const tipPaidAfter = input.tipPaidSatang - input.tipSatang;
  if (billPaidAfter >= input.totalSatang && tipPaidAfter >= input.tipTotalSatang) return "settled" as const;
  if (billPaidAfter + tipPaidAfter > 0) return "partially_paid" as const;
  return "outstanding" as const;
}
