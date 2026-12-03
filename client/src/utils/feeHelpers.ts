export const PRESET_FEE_CATEGORIES = [
  "Registration Fee",
  "Monthly Fee",
  "Training Fee",
  "Kit Fee",
] as const;

export interface FeeDisplayLike {
  feeTitle?: string;
  feeCategory?: string;
  feeType?: string;
  installments?: Array<{ installmentNumber: number; title?: string }>;
}

export function formatPlanTypeLabel(feeType?: string): string {
  if (feeType === "one_time") return "One-time";
  if (feeType === "installment") return "Installment Plan";
  if (feeType === "early_bird") return "One-time";
  return (feeType || "Fee").replace(/_/g, " ");
}

export function getFeeCategoryLabel(fee: FeeDisplayLike): string {
  if (fee.feeCategory && fee.feeCategory.trim()) {
    return fee.feeCategory.trim();
  }
  return formatPlanTypeLabel(fee.feeType);
}

export function getFeeDisplayTitle(fee: FeeDisplayLike): string {
  if (fee.feeTitle && fee.feeTitle.trim()) {
    return fee.feeTitle.trim();
  }
  if (fee.feeCategory && fee.feeCategory.trim()) {
    return fee.feeCategory.trim();
  }
  return formatPlanTypeLabel(fee.feeType);
}

export function getInstallmentDisplayLabel(
  fee: FeeDisplayLike,
  installment?: { installmentNumber: number; title?: string },
): string {
  if (installment?.title && installment.title.trim()) {
    return installment.title.trim();
  }
  const title = getFeeDisplayTitle(fee);
  const totalCount = fee.installments?.length ?? 1;
  if (fee.feeType === "one_time" || totalCount <= 1 || !installment) {
    return title;
  }
  return `${title} (${installment.installmentNumber} of ${totalCount})`;
}

export function isPresetFeeCategory(value?: string): boolean {
  if (!value) return true;
  return (PRESET_FEE_CATEGORIES as readonly string[]).includes(value);
}
