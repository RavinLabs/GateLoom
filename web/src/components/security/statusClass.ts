export function statusClass(status: string): string {
  if (status === 'fixed_verified' || status === 'mitigated_verified' || status === 'passed') return 'badge-green';
  if (status === 'manual_review' || status === 'partial') return 'badge-amber';
  if (status === 'suppressed_context') return 'badge-slate';
  return 'badge-red';
}
