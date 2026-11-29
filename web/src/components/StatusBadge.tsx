import { STATUS_LABELS, type LeadStatus } from '../lib/labels';

export default function StatusBadge({ status }: { status: LeadStatus }) {
  return <span className={`badge st-${status}`}>{STATUS_LABELS[status]}</span>;
}
