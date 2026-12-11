import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Moon, Sun, Ticket, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [dark]);

  const navLinkClass = (path: string) =>
    `px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
      location.pathname === path
        ? 'bg-brand-600 text-white'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
      <nav
        aria-label="Main navigation"
        className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 min-h-16 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-4"
      >
        <Link
          to="/"
          className="flex items-center gap-1.5 font-bold text-base sm:text-lg text-brand-600 dark:text-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 rounded-lg px-1"
        >
          <Ticket className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
          <span>EventBook</span>
        </Link>

        <div className="flex flex-wrap items-center gap-1 sm:gap-3">
          {user && (
            <>
              <Link to="/" className={navLinkClass('/')}>
                Events
              </Link>
              <Link to="/bookings" className={navLinkClass('/bookings')}>
                My Bookings
              </Link>
              {user.role === 'ADMIN' && (
                <Link to="/admin" className={`${navLinkClass('/admin')} flex items-center gap-1`}>
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Admin</span>
                </Link>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-700">
              <span className="hidden sm:inline text-sm text-slate-600 dark:text-slate-300">
                {user.name}
              </span>
              <button
                type="button"
                onClick={logout}
                aria-label="Log out"
                className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" className={navLinkClass('/login')}>
                Login
              </Link>
              <Link
                to="/register"
                className="px-3 py-2 rounded-lg text-sm font-medium bg-brand-600 text-white hover:bg-brand-700 transition-colors"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
};
