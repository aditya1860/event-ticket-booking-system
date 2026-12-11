import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiClientError, formatPrice } from '../api/client';
import { BookingItem } from '../types';
import { Toast, ToastMessage } from '../components/Toast';

export const MyBookingsPage: React.FC = () => {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ bookings: BookingItem[] }>('/bookings/me');
      setBookings(data.bookings);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleCancel = async (bookingId: string) => {
    if (cancellingId) return;
    setCancellingId(bookingId);
    try {
      await apiFetch(`/bookings/${bookingId}/cancel`, { method: 'POST' });
      setConfirmId(null);
      showToast('success', 'Booking cancelled and seats returned.');
      await loadBookings();
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Cancel failed.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-6">My Bookings</h1>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
          <p className="text-slate-600 dark:text-slate-400">You have no bookings yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const isCancellable =
              b.status === 'CONFIRMED' && new Date(b.event.dateTime).getTime() > nowMs;

            return (
              <article
                key={b.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {b.event.name}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        b.status === 'CONFIRMED'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 mt-1">
                    {b.event.venue} • {new Date(b.event.dateTime).toLocaleString()}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {b.tickets} ticket(s) • Total:{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatPrice(b.totalPrice)}
                    </span>{' '}
                    • Booked {new Date(b.bookedAt).toLocaleString()}
                  </p>
                </div>

                {isCancellable && (
                  <div>
                    {confirmId === b.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cancellingId === b.id}
                          onClick={() => handleCancel(b.id)}
                          className="px-3 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"
                        >
                          {cancellingId === b.id ? 'Cancelling...' : 'Confirm Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(b.id)}
                        className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-sm font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        Cancel Booking
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </main>
  );
};
