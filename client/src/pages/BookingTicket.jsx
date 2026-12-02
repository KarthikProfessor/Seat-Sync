import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, CalendarDays, MapPin, CreditCard } from 'lucide-react';
import { api, formatDate, formatPrice, seatLabel } from '../api';
import { useToast } from '../components/Toast';
import Cover from '../components/Cover';
import StatusBadge from '../components/StatusBadge';
import Spinner from '../components/Spinner';

export default function BookingTicket() {
  const { id } = useParams();
  const toast = useToast();
  const [b, setB] = useState(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    api(`/bookings/${id}`).then(setB).catch((e) => setError(e.message));
  }, [id]);

  const cancel = async () => {
    if (!window.confirm('Cancel this booking? Your seats will be released.')) return;
    setCancelling(true);
    try {
      const updated = await api(`/bookings/${id}/cancel`, { method: 'POST' });
      setB(updated);
      toast(updated.refund_status === 'initiated' ? 'Booking cancelled. Your refund has been initiated.' : 'Booking cancelled.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (error) return <p className="p-10 text-center text-rose-600">{error}</p>;
  if (!b) return <div className="flex justify-center p-20 text-slate-400"><Spinner size={28} /></div>;

  const upcoming = new Date(b.starts_at) > new Date();
  const ref = `SS-${String(b.id).padStart(6, '0')}`;
  const valid = b.status === 'confirmed';

  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      <Link to="/bookings" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> My tickets
      </Link>

      <div className="animate-fade-up mt-4 overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-200/80 ring-1 ring-slate-200">
        <Cover category={b.category} className="p-6 text-white" iconSize={96}>
          <div className="relative">
            <StatusBadge status={b.status} />
            <h1 className="mt-3 text-2xl font-bold tracking-tight">{b.event_title}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-white/90"><CalendarDays size={15} />{formatDate(b.starts_at)}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-white/90"><MapPin size={15} />{b.venue}</p>
          </div>
        </Cover>

        <div className="grid grid-cols-3 gap-4 p-6 text-sm">
          <div>
            <p className="text-xs text-slate-400">Seats</p>
            <p className="mt-0.5 font-semibold">{b.seats.map(seatLabel).join(', ')}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Tickets</p>
            <p className="mt-0.5 font-semibold">{b.seats.length}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Paid</p>
            <p className="mt-0.5 font-semibold">{formatPrice(b.total_cents)}</p>
          </div>
        </div>

        {/* perforated tear line */}
        <div className="relative flex items-center">
          <span className="absolute -left-3 h-6 w-6 rounded-full bg-slate-50 ring-1 ring-slate-200" />
          <div className="mx-5 w-full border-t-2 border-dashed border-slate-200" />
          <span className="absolute -right-3 h-6 w-6 rounded-full bg-slate-50 ring-1 ring-slate-200" />
        </div>

        <div className="flex flex-col items-center p-6">
          <div className={`rounded-2xl bg-white p-3 ring-1 ring-slate-200 ${valid ? '' : 'opacity-25 grayscale'}`}>
            <QRCodeSVG value={`SEATSYNC:${ref}:${b.payment_id || 'free'}`} size={148} />
          </div>
          <p className="mt-3 font-mono text-sm font-semibold tracking-wider">{ref}</p>
          <p className="mt-1 text-center text-xs text-slate-500">
            {valid ? 'Show this QR code at the entrance.' : b.status === 'pending' ? 'Complete payment to activate your ticket.' : 'This ticket is no longer valid.'}
          </p>
          {b.payment_id && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400"><CreditCard size={13} />Payment {b.payment_id}</p>
          )}
          {b.refund_status && (
            <p className="mt-2 rounded-lg bg-sky-50 px-3 py-1.5 text-xs text-sky-700">
              Refund {b.refund_status === 'initiated' ? 'initiated: it usually reaches you in 5–7 working days' : 'failed: our team will process it manually'}
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        {b.status === 'pending' && (
          <Link to={`/checkout/${b.id}`} className="flex-1 rounded-xl bg-violet-600 py-2.5 text-center text-sm font-semibold text-white hover:bg-violet-700">
            Complete payment
          </Link>
        )}
        {['pending', 'confirmed'].includes(b.status) && upcoming && (
          <button
            onClick={cancel}
            disabled={cancelling}
            className="flex-1 rounded-xl py-2.5 text-sm font-medium text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-60"
          >
            {cancelling ? 'Cancelling…' : 'Cancel booking'}
          </button>
        )}
      </div>
    </div>
  );
}
