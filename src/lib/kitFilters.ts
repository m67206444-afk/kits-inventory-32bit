export type StatusFilter = 'all' | 'serviceable' | 'unserviceable';

export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'הכל' },
  { value: 'serviceable', label: 'שמישים' },
  { value: 'unserviceable', label: 'לא שמישים' },
];

export function parseStatusFilter(value: string | string[] | undefined): StatusFilter {
  const v = Array.isArray(value) ? value[0] : value;
  return v === 'serviceable' || v === 'unserviceable' ? v : 'all';
}

export function statusFilterLabel(filter: StatusFilter): string {
  return STATUS_FILTERS.find((f) => f.value === filter)!.label;
}
