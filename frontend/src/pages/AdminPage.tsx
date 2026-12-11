import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiClientError, formatPrice } from '../api/client';
import { EventCategory, EventItem } from '../types';
import { Toast, ToastMessage } from '../components/Toast';

function toLocalDateTimeInput(isoString: string): string {
  const d = new Date(isoString);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const AdminPage: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Create form state
  const [eventCode, setEventCode] = useState('');
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [category, setCategory] = useState<EventCategory>('CONCERT');
  const [dateTime, setDateTime] = useState('');
  const [ticketPrice, setTicketPrice] = useState('45');
  const [seatsAvailable, setSeatsAvailable] = useState('50');

  // Edit modal state
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCategory, setEditCategory] = useState<EventCategory>('CONCERT');
  const [editDateTime, setEditDateTime] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editSeats, setEditSeats] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Custom add-seats per event
  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({});

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadEvents = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        events: EventItem[];
        pagination?: { page: number; totalPages: number; total: number };
      }>(`/events?page=${targetPage}&limit=12`);
      setEvents(data.events);
      setTotalPages(data.pagination?.totalPages ?? 1);
      setTotalCount(data.pagination?.total ?? data.events.length);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents(page);
  }, [loadEvents, page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setEditingEvent(null);
      }
    };
    if (editingEvent) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingEvent, submitting]);

  const openEditModal = (ev: EventItem) => {
    setEditingEvent(ev);
    setEditCode(ev.eventCode);
    setEditName(ev.name);
    setEditVenue(ev.venue);
    setEditCategory(ev.category);
    setEditDateTime(toLocalDateTimeInput(ev.dateTime));
    setEditPrice((ev.ticketPrice / 100).toFixed(2));
    setEditSeats(String(ev.seatsAvailable));
    setEditError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await apiFetch('/events', {
        method: 'POST',
        body: JSON.stringify({
          eventCode,
          name,
          venue,
          category,
          dateTime: new Date(dateTime).toISOString(),
          ticketPrice: Math.round(Number(ticketPrice) * 100),
          seatsAvailable: Number(seatsAvailable),
        }),
      });
      setEventCode('');
      setName('');
      setVenue('');
      showToast('success', 'Event created.');
      await loadEvents(page);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Create failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent || submitting) return;
    setEditError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        eventCode: editCode,
        name: editName,
        venue: editVenue,
        category: editCategory,
        dateTime: new Date(editDateTime).toISOString(),
        ticketPrice: Math.round(Number(editPrice) * 100),
      };
      if (Number(editSeats) !== editingEvent.seatsAvailable) {
        payload.seatsAvailable = Number(editSeats);
        payload.expectedSeatsAvailable = editingEvent.seatsAvailable;
      }

      await apiFetch(`/events/${editingEvent.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setEditingEvent(null);
      showToast('success', 'Event updated.');
      await loadEvents(page);
    } catch (err) {
      setEditError(err instanceof ApiClientError ? err.message : 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSeats = async (id: string, seatsToAdd: number) => {
    if (!Number.isInteger(seatsToAdd) || seatsToAdd <= 0) {
      showToast('error', 'Seats to add must be a positive whole number.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/events/${id}/add-seats`, {
        method: 'POST',
        body: JSON.stringify({ seats: seatsToAdd }),
      });
      showToast('success', `Added ${seatsToAdd} seat(s).`);
      await loadEvents(page);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Failed to add seats.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/events/${id}`, { method: 'DELETE' });
      setDeleteId(null);
      showToast('success', 'Event deleted.');
      await loadEvents(page);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Delete failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Admin Event Management</h1>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <h2 className="text-lg font-bold mb-4">Create New Event</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="create-code" className="block text-xs font-medium mb-1">
              Event Code
            </label>
            <input
              id="create-code"
              required
              placeholder="Event Code (e.g. ROCK-26)"
              value={eventCode}
              onChange={(e) => setEventCode(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="create-name" className="block text-xs font-medium mb-1">
              Event Name
            </label>
            <input
              id="create-name"
              required
              placeholder="Event Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="create-venue" className="block text-xs font-medium mb-1">
              Venue
            </label>
            <input
              id="create-venue"
              required
              placeholder="Venue"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="create-category" className="block text-xs font-medium mb-1">
              Category
            </label>
            <select
              id="create-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="CONCERT">CONCERT</option>
              <option value="CONFERENCE">CONFERENCE</option>
              <option value="SPORTS">SPORTS</option>
              <option value="THEATRE">THEATRE</option>
            </select>
          </div>
          <div>
            <label htmlFor="create-datetime" className="block text-xs font-medium mb-1">
              Date &amp; Time
            </label>
            <input
              id="create-datetime"
              required
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div className="flex gap-2">
            <div className="w-1/2">
              <label htmlFor="create-price" className="block text-xs font-medium mb-1">
                Price ($)
              </label>
              <input
                id="create-price"
                required
                type="number"
                min="0"
                step="0.01"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="w-1/2">
              <label htmlFor="create-seats" className="block text-xs font-medium mb-1">
                Seats
              </label>
              <input
                id="create-seats"
                required
                type="number"
                min="0"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-2 lg:col-span-3 py-2.5 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-60"
          >
            {submitting ? 'Creating...' : 'Create Event'}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Manage Events</h2>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-between"
          >
            <span className="text-sm text-rose-700 dark:text-rose-300">{error}</span>
            <button
              type="button"
              onClick={() => void loadEvents(page)}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2].map((n) => (
              <div key={n} className="h-20 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <p className="text-sm text-slate-500">No upcoming events to manage.</p>
        ) : (
          events.map((ev) => {
            const customVal = seatInputs[ev.id] ?? '10';
            return (
              <div
                key={ev.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-bold">
                    {ev.name}{' '}
                    <span className="text-xs font-mono text-slate-400">({ev.eventCode})</span>
                  </p>
                  <p className="text-sm text-slate-500">
                    {ev.venue} • {formatPrice(ev.ticketPrice)} • {ev.seatsAvailable} seats left
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    aria-label="Custom seats to add"
                    value={customVal}
                    onChange={(e) =>
                      setSeatInputs((prev) => ({ ...prev, [ev.id]: e.target.value }))
                    }
                    className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleAddSeats(ev.id, Number(customVal))}
                    className="px-3 py-1.5 rounded-xl border border-brand-300 dark:border-brand-700 text-brand-600 dark:text-brand-400 text-sm font-medium hover:bg-brand-50 dark:hover:bg-brand-950/40"
                  >
                    Add Seats
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => openEditModal(ev)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Edit
                  </button>
                  {deleteId === ev.id ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDelete(ev.id)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-sm font-medium"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteId(null)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 text-sm"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setDeleteId(ev.id)}
                      className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-600 text-sm font-medium hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        {!loading && totalPages > 1 && (
          <nav
            aria-label="Admin pagination"
            className="pt-4 flex items-center justify-between border-t border-slate-200 dark:border-slate-800"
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
      </section>

      {editingEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <h2 id="edit-modal-title" className="text-xl font-bold mb-4">
              Edit Event
            </h2>
            {editError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300"
              >
                {editError}
              </div>
            )}
            <form onSubmit={handleUpdate} className="space-y-3">
              <div>
                <label htmlFor="edit-code" className="block text-xs font-medium mb-1">
                  Edit Event Code
                </label>
                <input
                  id="edit-code"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-name" className="block text-xs font-medium mb-1">
                  Edit Event Name
                </label>
                <input
                  id="edit-name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-venue" className="block text-xs font-medium mb-1">
                  Edit Venue
                </label>
                <input
                  id="edit-venue"
                  required
                  value={editVenue}
                  onChange={(e) => setEditVenue(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-category" className="block text-xs font-medium mb-1">
                    Edit Category
                  </label>
                  <select
                    id="edit-category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as EventCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="CONCERT">CONCERT</option>
                    <option value="CONFERENCE">CONFERENCE</option>
                    <option value="SPORTS">SPORTS</option>
                    <option value="THEATRE">THEATRE</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-datetime" className="block text-xs font-medium mb-1">
                    Edit Date &amp; Time
                  </label>
                  <input
                    id="edit-datetime"
                    required
                    type="datetime-local"
                    value={editDateTime}
                    onChange={(e) => setEditDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-price" className="block text-xs font-medium mb-1">
                    Edit Price ($)
                  </label>
                  <input
                    id="edit-price"
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="edit-seats" className="block text-xs font-medium mb-1">
                    Edit Available Seats
                  </label>
                  <input
                    id="edit-seats"
                    required
                    type="number"
                    min="0"
                    value={editSeats}
                    onChange={(e) => setEditSeats(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="pt-3 flex gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setEditingEvent(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </main>
  );
};
