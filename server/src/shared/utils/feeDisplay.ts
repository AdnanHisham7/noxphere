export interface FeeLabelSource {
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

export function getFeeCategoryLabel(fee: FeeLabelSource): string {
  if (fee.feeCategory && fee.feeCategory.trim()) {
    return fee.feeCategory.trim();
  }
  return formatPlanTypeLabel(fee.feeType);
}

export function getFeeDisplayTitle(fee: FeeLabelSource): string {
  if (fee.feeTitle && fee.feeTitle.trim()) {
    return fee.feeTitle.trim();
  }
  if (fee.feeCategory && fee.feeCategory.trim()) {
    return fee.feeCategory.trim();
  }
  return formatPlanTypeLabel(fee.feeType);
}

export function getInstallmentDisplayLabel(
  fee: FeeLabelSource,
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
