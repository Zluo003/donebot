export function formatRmbAmount(
  value: number,
  options: { minFractionDigits?: number; maxFractionDigits?: number } = {},
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const minimumFractionDigits = options.minFractionDigits ?? 2;
  const maximumFractionDigits = Math.max(minimumFractionDigits, options.maxFractionDigits ?? 2);
  return `¥${new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(safe)}`;
}

export function formatRmbBalance(value: number): string {
  return formatRmbAmount(value, { minFractionDigits: 2, maxFractionDigits: 4 });
}

export function formatRmbBalanceFull(value: number): string {
  return formatRmbAmount(value, { minFractionDigits: 2, maxFractionDigits: 10 });
}

export function formatRmbPlanPrice(raw: string | number): string {
  const numeric = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(numeric)) return `¥${String(raw).trim()}`;
  return formatRmbAmount(numeric, { minFractionDigits: 2, maxFractionDigits: 6 });
}
