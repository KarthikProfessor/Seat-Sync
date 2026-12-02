import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Ticket } from 'lucide-react';
import { api, dateParts, formatPrice, seatLabel } from '../api';
import Cover from '../components/Cover';
import StatusBadge from '../components/StatusBadge';
import Spinner from '../components/Spinner';

const TABS = {
  upcoming: (b) => ['confirmed', 'pending'].includes(b.status) && new Date(b.starts_at) > new Date(),
  past: (b) => !TABS.upcoming(b),
};

export default function MyBookings() {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('upcoming');

  useEffect(() => {
    api('/bookings/me').then(setBookings).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="p-10 text-center text-rose-600">{error}</p>;
  if (!bookings) return <div className="flex justify-center p-20 text-slate-400"><Spinner size={28} /></div>;

  const shown = bookings.filter(TABS[tab]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">My tickets</h1>
      <div className="mt-6 inline-flex rounded-xl bg-slate-200/60 p-1">
        {[
          ['upcoming', 'Upcoming'],
          ['past', 'Past & cancelled'],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${tab === key ? 'bg-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {label} <span className="ml-1 text-xs text-slate-400">{bookings.filter(TABS[key]).length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 py-16 text-center">
          <Ticket size={36} className="text-slate-400" />
          <p className="mt-3 font-medium">{tab === 'upcoming' ? 'No upcoming tickets' : 'Nothing here yet'}</p>
          {tab === 'upcoming' && (
            <Link to="/" className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">
              Explore events
            </Link>
          )}
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {shown.map((b, i) => {
          const { day, month, time } = dateParts(b.starts_at);
          return (
            <li key={b.id} className="animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
              <Link
                to={b.status === 'pending' ? `/checkout/${b.id}` : `/bookings/${b.id}`}
                className="group flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
              >
                <Cover category={b.category} className="flex w-24 shrink-0 flex-col items-center justify-center text-white sm:w-28" iconSize={0}>
                  <span className="relative text-xs font-bold tracking-wider opacity-90">{month}</span>
                  <span className="relative text-3xl font-bold">{day}</span>
                  <span className="relative text-xs opacity-90">{time}</span>
                </Cover>
                <div className="flex flex-1 items-center gap-4 p-4 sm:p-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-semibold">{b.event_title}</h3>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-500">{b.venue}</p>
                    <p className="mt-2 text-sm">
                      <span className="font-medium">{b.seats.map(seatLabel).join(', ')}</span>
                      <span className="text-slate-400"> · {formatPrice(b.total_cents)}</span>
                    </p>
                    {b.status === 'pending' && <p className="mt-1 text-xs font-medium text-amber-700">Tap to complete payment</p>}
                  </div>
                  <ChevronRight size={20} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
