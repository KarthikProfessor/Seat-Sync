import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Ticket, ShieldCheck, Zap, Armchair } from 'lucide-react';
import { useAuth } from '../AuthContext';
import Spinner from '../components/Spinner';

const PERKS = [
  { icon: Armchair, text: 'Pick your exact seat on a live seat map' },
  { icon: ShieldCheck, text: 'Seats held for you while you pay. No double-booking.' },
  { icon: Zap, text: 'Instant e-tickets with a scannable QR code' },
];

export default function AuthForm({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await (isLogin ? login({ email: form.email, password: form.password }) : register(form));
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const field = (name, label, type = 'text', extra = {}) => (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input
        type={type}
        required
        value={form[name]}
        onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm shadow-sm outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15"
        {...extra}
      />
    </label>
  );

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
      <div className="relative hidden overflow-hidden rounded-3xl bg-slate-950 p-10 text-white lg:block">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-violet-600/40 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-fuchsia-500/30 blur-3xl" />
        <div className="relative">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <Ticket size={22} />
          </span>
          <h2 className="mt-8 text-3xl font-semibold leading-tight tracking-tight">
            Your next favourite night out is a few taps away.
          </h2>
          <ul className="mt-8 space-y-4">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-slate-300">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10"><Icon size={16} /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-col justify-center">
        <h1 className="text-2xl font-semibold tracking-tight">{isLogin ? 'Welcome back' : 'Create your account'}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isLogin ? 'Log in to book seats and see your tickets.' : 'It takes less than a minute.'}
        </p>
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {!isLogin && field('name', 'Full name', 'text', { autoComplete: 'name' })}
          {field('email', 'Email', 'email', { autoComplete: 'email' })}
          {field('password', 'Password', 'password', {
            autoComplete: isLogin ? 'current-password' : 'new-password',
            minLength: isLogin ? undefined : 8,
          })}
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <button
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-60"
          >
            {submitting && <Spinner size={16} />}
            {isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>
        <p className="mt-6 text-sm text-slate-500">
          {isLogin ? "Don't have an account? " : 'Already have an account? '}
          <Link to={isLogin ? '/register' : '/login'} state={location.state} className="font-medium text-violet-600 hover:text-violet-700">
            {isLogin ? 'Sign up' : 'Log in'}
          </Link>
        </p>
      </div>
    </div>
  );
}
