export function formatDecimalQuantity(value: number): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatCurrency(value: number): string {
  const sign = value <= -0.005 ? '-' : '';
  return `${sign}$${formatDecimalQuantity(Math.abs(value))}`;
}

export function formatPercentageOneDecimal(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatUsageAccount({ user, appClientId }: { user: string; appClientId?: string }): string {
  return appClientId === undefined ? user : `GitHub App: ${appClientId}`;
}

export function formatUtcDateLabel(dateKey: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${dateKey}T00:00:00Z`));
}
