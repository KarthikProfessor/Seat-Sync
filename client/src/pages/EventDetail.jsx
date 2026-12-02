import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, MapPin, Ticket, X, ShieldCheck } from 'lucide-react';
import { api, formatDate, formatPrice, seatLabel } from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from '../components/Toast';
import Cover from '../components/Cover';
import Spinner from '../components/Spinner';

const MAX_SEATS = 10;
const REFRESH_MS = 5000;

function Seat({ seat, selected, onToggle }) {
  const base = 'grid h-7 w-7 shrink-0 place-items-center rounded-t-xl rounded-b-md text-[11px] font-semibold transition-all duration-150 sm:h-9 sm:w-9';
  if (seat.booked) {
    return (
      <button disabled className={`${base} cursor-not-allowed bg-slate-200 text-slate-400`} title={`${seatLabel(seat)} · taken`}>
        <X size={12} />
      </button>
    );
  }
  return (
    <button
      onClick={() => onToggle(seat)}
      title={seatLabel(seat)}
      aria-pressed={selected}
      className={`${base} ${
        selected
          ? 'scale-110 bg-violet-600 text-white shadow-lg shadow-violet-500/40'
          : 'bg-white text-slate-600 ring-1 ring-slate-300 ring-inset hover:-translate-y-0.5 hover:bg-violet-50 hover:ring-violet-400'
      }`}
    >
      {seat.seat_number}
    </button>
  );
}

function SeatMap({ seats, selected, onToggle }) {
  const rows = Object.entries(
    seats.reduce((acc, s) => ({ ...acc, [s.row_label]: [...(acc[s.row_label] || []), s] }), {}),
  );
  return (
    <div className="overflow-x-auto">
      <div className="mx-auto w-fit min-w-full px-2">
        <div className="mx-auto mb-10 w-4/5">
          <div className="h-2 rounded-t-[100%] bg-gradient-to-r from-violet-400 via-fuchsia-400 to-violet-400 shadow-[0_8px_30px_-4px] shadow-violet-400/60" />
          <p className="mt-2 text-center text-[11px] font-semibold tracking-[0.3em] text-slate-400">STAGE</p>
        </div>
        <div className="space-y-2.5">
          {rows.map(([row, rowSeats]) => {
            const mid = Math.ceil(rowSeats.length / 2);
            return (
              <div key={row} className="flex items-center justify-center gap-1 sm:gap-1.5">
                <span className="w-6 text-center text-xs font-semibold text-slate-400">{row}</span>
                {rowSeats.map((s, i) => (
                  <div key={s.id} className={i === mid ? 'ml-3 sm:ml-5' : ''}>
                    <Seat seat={s} selected={selected.includes(s.id)} onToggle={onToggle} />
                  </div>
                ))}
                <span className="w-6 text-center text-xs font-semibold text-slate-400">{row}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-8 flex justify-center gap-6 text-xs text-slate-500">
        <span className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-white ring-1 ring-slate-300 ring-inset" />Available</span>
        <span className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-violet-600" />Selected</span>
        <span className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-slate-200" />Taken</span>
      </div>
    </div>
  );
}

export default function EventDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  // One key per checkout attempt: a double-click or network retry won't create two bookings.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const load = useCallback(
    () =>
      api(`/events/${id}`)
        .then((ev) => {
          setEvent(ev);
          // Drop selections that someone else booked in the meantime.
          const taken = new Set(ev.seats.filter((s) => s.booked).map((s) => s.id));
          setSelected((sel) => sel.filter((sid) => !taken.has(sid)));
        })
        .catch((e) => setError(e.message)),
    [id],
  );

  // Poll so seats taken by other users show up without a manual refresh.
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  if (error && !event) return <p className="p-10 text-center text-rose-600">{error}</p>;
  if (!event) {
    return (
      <div className="flex justify-center p-20 text-slate-400"><Spinner size={28} /></div>
    );
  }

  const toggle = (seat) =>
    setSelected((sel) => {
      if (sel.includes(seat.id)) return sel.filter((s) => s !== seat.id);
      if (sel.length >= MAX_SEATS) {
        toast(`You can book up to ${MAX_SEATS} seats at a time`, 'error');
        return sel;
      }
      return [...sel, seat.id];
    });

  const selectedSeats = event.seats.filter((s) => selected.includes(s.id));
  const total = event.price_cents * selected.length;
  const available = event.seats.filter((s) => !s.booked).length;

  const onContinue = async () => {
    if (!user) return navigate('/login', { state: { from: `/events/${id}` } });
    setSubmitting(true);
    try {
      const booking = await api('/bookings', {
        method: 'POST',
        body: { eventId: event.id, seatIds: selected },
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      if (booking.status === 'confirmed') {
        toast('You’re in! Your tickets are confirmed.');
        navigate(`/bookings/${booking.id}`);
      } else {
        navigate(`/checkout/${booking.id}`);
      }
    } catch (e) {
      toast(e.message, 'error');
      setIdempotencyKey(crypto.randomUUID());
      load();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Cover category={event.category} className="text-white" iconSize={160}>
        <div className="relative mx-auto max-w-6xl px-4 pt-6 pb-10 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 text-sm backdrop-blur hover:bg-black/30">
            <ArrowLeft size={15} /> All events
          </Link>
          <span className="mt-8 block w-fit rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur">
            {event.category}
          </span>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">{event.title}</h1>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/90">
            <span className="flex items-center gap-1.5"><CalendarDays size={16} />{formatDate(event.starts_at)}</span>
            <span className="flex items-center gap-1.5"><MapPin size={16} />{event.venue}</span>
            <span className="flex items-center gap-1.5"><Ticket size={16} />{formatPrice(event.price_cents)}{event.price_cents ? ' per seat' : ''}</span>
          </div>
          {event.description && <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/80">{event.description}</p>}
        </div>
      </Cover>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_340px]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-8 flex items-center justify-between">
            <h2 className="font-semibold">Choose your seats</h2>
            <span className="text-sm text-slate-500">{available} of {event.seats.length} available</span>
          </div>
          <SeatMap seats={event.seats} selected={selected} onToggle={toggle} />
        </section>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-24">
          <h2 className="font-semibold">Your order</h2>
          {selectedSeats.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
              Tap seats on the map to add them here.
            </p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                {selectedSeats.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => toggle(s)}
                    className="group inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1 text-sm font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    {seatLabel(s)} <X size={13} className="opacity-50 group-hover:opacity-100" />
                  </button>
                ))}
              </div>
              <dl className="mt-5 space-y-2 border-t border-dashed border-slate-200 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <dt>{selected.length} × {formatPrice(event.price_cents)}</dt>
                  <dd>{formatPrice(total)}</dd>
                </div>
                <div className="flex justify-between text-base font-semibold">
                  <dt>Total</dt>
                  <dd>{formatPrice(total)}</dd>
                </div>
              </dl>
            </>
          )}
          <button
            disabled={!selected.length || submitting}
            onClick={onContinue}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {submitting && <Spinner size={16} />}
            {event.price_cents === 0 ? 'Reserve free seats' : 'Continue to payment'}
          </button>
          {event.price_cents > 0 && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck size={14} /> Seats are held for 10 minutes while you pay
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
