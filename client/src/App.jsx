import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Ticket, LogOut } from 'lucide-react';
import { useAuth } from './AuthContext';
import Events from './pages/Events';
import EventDetail from './pages/EventDetail';
import Checkout from './pages/Checkout';
import BookingTicket from './pages/BookingTicket';
import MyBookings from './pages/MyBookings';
import AuthForm from './pages/AuthForm';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  return user ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}

const navClass = ({ isActive }) =>
  `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
    isActive ? 'bg-slate-900/5 text-slate-900' : 'text-slate-600 hover:text-slate-900'
  }`;

function Navbar() {
  const { user, logout } = useAuth();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-lg">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link to="/" className="mr-2 flex items-center gap-2 sm:mr-4">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-sm">
            <Ticket size={17} />
          </span>
          <span className="text-lg font-bold tracking-tight">SeatSync</span>
        </Link>
        <span className="hidden sm:contents"><NavLink to="/" end className={navClass}>Explore</NavLink></span>
        {user && <NavLink to="/bookings" className={navClass}>My tickets</NavLink>}
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden items-center gap-2 text-sm text-slate-600 sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-violet-100 font-semibold text-violet-700">
                  {user.name[0].toUpperCase()}
                </span>
                {user.name}
              </span>
              <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Log out">
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={navClass}>Log in</NavLink>
              <Link to="/register" className="whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-700">
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Events />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/checkout/:id" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="/bookings" element={<RequireAuth><MyBookings /></RequireAuth>} />
          <Route path="/bookings/:id" element={<RequireAuth><BookingTicket /></RequireAuth>} />
          <Route path="/login" element={<AuthForm mode="login" />} />
          <Route path="/register" element={<AuthForm mode="register" />} />
          <Route path="*" element={<p className="p-10 text-center text-slate-500">Page not found.</p>} />
        </Routes>
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        SeatSync · Built with React, Node.js & PostgreSQL
      </footer>
    </div>
  );
}
