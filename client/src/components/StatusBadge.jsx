const STYLES = {
  confirmed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  expired: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};
const LABELS = { confirmed: 'Confirmed', pending: 'Awaiting payment', cancelled: 'Cancelled', expired: 'Expired' };

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}>
      {LABELS[status] || status}
    </span>
  );
}
