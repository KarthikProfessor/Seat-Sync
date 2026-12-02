import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, Flame, CalendarX } from 'lucide-react';
import { api, dateParts, formatPrice } from '../api';
import Cover from '../components/Cover';
import { CATEGORIES } from '../components/theme';

function EventCard({ event, index }) {
  const { day, month, weekday, time } = dateParts(event.starts_at);
  const left = event.available_seats;
  const pctLeft = event.total_seats ? left / event.total_seats : 0;
  return (
    <Link
      to={`/events/${event.id}`}
      style={{ animationDelay: `${index * 50}ms` }}
      className="animate-fade-up group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/80"
    >
      <Cover category={event.category} className="h-40">
        <div className="absolute top-3 left-3 rounded-xl bg-white/95 px-3 py-1.5 text-center shadow-sm">
          <div className="text-[10px] font-bold tracking-wider text-violet-600">{month}</div>
          <div className="text-xl leading-none font-bold">{day}</div>
        </div>
        <span className="absolute top-3 right-3 rounded-full bg-black/25 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          {event.category}
        </span>
        {left > 0 && pctLeft <= 0.3 && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 shadow">
            <Flame size={13} /> Selling fast
          </span>
        )}
      </Cover>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-semibold leading-snug tracking-tight group-hover:text-violet-700">{event.title}</h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">
          <MapPin size={14} className="shrink-0" /> <span className="truncate">{event.venue}</span>
        </p>
        <p className="mt-0.5 text-sm text-slate-500">{weekday} · {time}</p>
        <div className="mt-auto pt-5">
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${pctLeft <= 0.3 ? 'bg-rose-500' : 'bg-emerald-500'}`}
              style={{ width: `${Math.max(4, (1 - pctLeft) * 100)}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm font-semibold">
              {event.price_cents ? <><span className="font-normal text-slate-500">from </span>{formatPrice(event.price_cents)}</> : 'Free entry'}
            </span>
            <span className={`text-xs font-medium ${left ? 'text-slate-500' : 'text-rose-600'}`}>
              {left ? `${left} seats left` : 'Sold out'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="h-40 animate-pulse bg-slate-200" />
      <div className="space-y-3 p-5">
        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
      </div>
    </div>
  );
}

export default function Events() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Debounce typing so we don't query on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const params = new URLSearchParams({ page, limit: 9 });
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    let active = true;
    api(`/events?${params}`)
      .then((r) => active && setResult(r))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [page, q, category]);

  const pickCategory = (c) => {
    setCategory(c === category ? '' : c);
    setPage(1);
  };

  return (
    <>
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div className="absolute -top-32 left-1/4 h-96 w-96 rounded-full bg-violet-600/40 blur-3xl" />
        <div className="absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-fuchsia-600/30 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-sm font-medium text-violet-300">Concerts · Comedy · Sports · Tech · Theatre</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            Grab the best seats{' '}
            <span className="bg-gradient-to-r from-violet-300 to-fuchsia-300 bg-clip-text text-transparent">before anyone else.</span>
          </h1>
          <p className="mt-4 max-w-xl text-slate-300">
            Pick your exact seat, pay securely, and get an instant e-ticket.
          </p>
          <div className="mt-8 flex max-w-xl items-center gap-3 rounded-2xl bg-white p-2 shadow-2xl shadow-violet-900/30">
            <Search size={20} className="ml-2 shrink-0 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events or venues"
              className="w-full bg-transparent py-2 text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight">
            {q ? `Results for "${q}"` : category ? `${category} events` : 'Upcoming events'}
          </h2>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => pickCategory(c)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                  category === c
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="mt-8 text-rose-600">{error}</p>}
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {!result && !error && Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}
          {result?.data.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
        </div>
        {result && result.data.length === 0 && (
          <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 py-16 text-center">
            <CalendarX size={36} className="text-slate-400" />
            <p className="mt-3 font-medium">No events found</p>
            <p className="text-sm text-slate-500">Try a different search or category.</p>
          </div>
        )}
        {result && result.pagination.totalPages > 1 && (
          <div className="mt-10 flex items-center justify-center gap-2">
            {Array.from({ length: result.pagination.totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                className={`h-9 w-9 rounded-lg text-sm font-medium ${n === page ? 'bg-slate-900 text-white' : 'bg-white ring-1 ring-slate-200 hover:bg-slate-50'}`}
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
