import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, MapPin, Search, Ticket, XCircle } from 'lucide-react';
import { apiFetch, ApiClientError, formatPrice } from '../api/client';
import { EventCategory, EventItem } from '../types';
import { BookingModal } from '../components/BookingModal';
import { Toast, ToastMessage } from '../components/Toast';

const CATEGORIES: EventCategory[] = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'];

export const DashboardPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [dateFrom, setDateFrom] = useState(searchParams.get('dateFrom') ?? '');
  const [dateTo, setDateTo] = useState(searchParams.get('dateTo') ?? '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') ?? '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') ?? '');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const requestSeqRef = React.useRef(0);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchEvents = useCallback(
    async (targetPage: number, signal?: AbortSignal) => {
      const seq = ++requestSeqRef.current;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set('page', String(targetPage));
        params.set('limit', '12');
        if (q.trim()) params.set('q', q.trim());
        if (category) params.set('category', category);
        if (dateFrom) params.set('dateFrom', new Date(`${dateFrom}T00:00:00`).toISOString());
        if (dateTo) params.set('dateTo', new Date(`${dateTo}T23:59:59.999`).toISOString());
        if (minPrice) params.set('minPrice', String(Math.round(Number(minPrice) * 100)));
        if (maxPrice) params.set('maxPrice', String(Math.round(Number(maxPrice) * 100)));

        const hasFilters = Boolean(
          q.trim() || category || dateFrom || dateTo || minPrice || maxPrice,
        );
        const endpoint = hasFilters
          ? `/events/search?${params.toString()}`
          : `/events?page=${targetPage}&limit=12`;
        const data = await apiFetch<{
          events: EventItem[];
          pagination?: { page: number; totalPages: number; total: number };
        }>(endpoint, { signal });
        if (seq !== requestSeqRef.current) return;
        setEvents(data.events);
        setTotalPages(data.pagination?.totalPages ?? 1);
        setTotalCount(data.pagination?.total ?? data.events.length);
      } catch (err) {
        if ((err as Error).name === 'AbortError' || seq !== requestSeqRef.current) return;
        setError(err instanceof ApiClientError ? err.message : 'Failed to load events.');
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [q, category, dateFrom, dateTo, minPrice, maxPrice],
  );

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [q, category, dateFrom, dateTo, minPrice, maxPrice]);

  // Debounce filter changes, cancel stale requests, and sync URL query string
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const next = new URLSearchParams();
      if (q.trim()) next.set('q', q.trim());
      if (category) next.set('category', category);
      if (dateFrom) next.set('dateFrom', dateFrom);
      if (dateTo) next.set('dateTo', dateTo);
      if (minPrice) next.set('minPrice', minPrice);
      if (maxPrice) next.set('maxPrice', maxPrice);
      setSearchParams(next, { replace: true });
      void fetchEvents(page, controller.signal);
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, category, dateFrom, dateTo, minPrice, maxPrice, page, fetchEvents, setSearchParams]);

  const clearFilters = () => {
    setQ('');
    setCategory('');
    setDateFrom('');
    setDateTo('');
    setMinPrice('');
    setMaxPrice('');
  };

  const handleBookConfirm = async (eventId: string, tickets: number) => {
    try {
      await apiFetch(`/events/${eventId}/book`, {
        method: 'POST',
        body: JSON.stringify({ tickets }),
      });
      setSelectedEvent(null);
      showToast('success', `Booked ${tickets} ticket(s) successfully!`);
      await fetchEvents(page);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Booking failed.');
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Upcoming Events</h1>
        <p className="text-slate-600 dark:text-slate-400 mt-1">
          Discover live concerts, conferences, sports, and theatre near you.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filter events"
        className="mb-8 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search events by name or venue"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by event name or venue..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={clearFilters}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <XCircle className="w-4 h-4" aria-hidden="true" />
            <span>Clear Filters</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="date-from" className="block text-xs text-slate-500 mb-1">
              From Date
            </label>
            <input
              id="date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label htmlFor="date-to" className="block text-xs text-slate-500 mb-1">
              To Date
            </label>
            <input
              id="date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label htmlFor="min-price" className="block text-xs text-slate-500 mb-1">
              Min Price ($)
            </label>
            <input
              id="min-price"
              type="number"
              min="0"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="0"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label htmlFor="max-price" className="block text-xs text-slate-500 mb-1">
              Max Price ($)
            </label>
            <input
              id="max-price"
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="500"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 mb-6"
        >
          {error}
        </div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="text-center py-16 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
          <Ticket className="w-12 h-12 mx-auto text-slate-400 mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold">No upcoming events found</h2>
          <p className="text-sm text-slate-500 mt-1">Try adjusting or clearing your filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => {
            const isSoldOut = ev.seatsAvailable <= 0;
            const isPast = new Date(ev.dateTime).getTime() <= nowMs;
            const disabled = isSoldOut || isPast;
            const disabledLabel = isSoldOut
              ? 'Sold Out'
              : isPast
                ? 'Event Started'
                : 'Book Tickets';

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-100">
                      {ev.category}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{ev.eventCode}</span>
                  </div>

                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">{ev.name}</h2>

                  <div className="mt-3 space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
                    <p className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{ev.venue}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{new Date(ev.dateTime).toLocaleString()}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">
                      {formatPrice(ev.ticketPrice)}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        isSoldOut ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isSoldOut ? '0 seats left' : `${ev.seatsAvailable} seats left`}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    title={disabled ? disabledLabel : 'Reserve seats'}
                    onClick={() => setSelectedEvent(ev)}
                    className="px-4 py-2.5 rounded-xl font-semibold text-sm bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {disabled ? disabledLabel : 'Book'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BookingModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onConfirm={handleBookConfirm}
      />

      {!loading && totalPages > 1 && (
        <nav
          aria-label="Event pagination"
          className="mt-8 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4"
        >
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Page {page} of {totalPages} ({totalCount} total)
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </nav>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </main>
  );
};
