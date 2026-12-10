import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiClientError, formatPrice } from '../api/client';
import { EventCategory, EventItem } from '../types';
import { Toast, ToastMessage } from '../components/Toast';

export const AdminPage: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [eventCode, setEventCode] = useState('');
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [category, setCategory] = useState<EventCategory>('CONCERT');
  const [dateTime, setDateTime] = useState('');
  const [ticketPrice, setTicketPrice] = useState('45');
  const [seatsAvailable, setSeatsAvailable] = useState('50');

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadEvents = useCallback(async () => {
    try {
      const data = await apiFetch<{ events: EventItem[] }>('/events?limit=50');
      setEvents(data.events);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Failed to load events.');
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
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
      await loadEvents();
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Create failed.');
    }
  };

  const handleAddSeats = async (id: string) => {
    try {
      await apiFetch(`/events/${id}/add-seats`, {
        method: 'POST',
        body: JSON.stringify({ seats: 10 }),
      });
      showToast('success', 'Added 10 seats.');
      await loadEvents();
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Failed to add seats.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/events/${id}`, { method: 'DELETE' });
      setDeleteId(null);
      showToast('success', 'Event deleted.');
      await loadEvents();
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Delete failed.');
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Admin Event Management</h1>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <h2 className="text-lg font-bold mb-4">Create New Event</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <input
            required
            placeholder="Event Code (e.g. ROCK-26)"
            value={eventCode}
            onChange={(e) => setEventCode(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <input
            required
            placeholder="Event Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <input
            required
            placeholder="Venue"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as EventCategory)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="CONCERT">CONCERT</option>
            <option value="CONFERENCE">CONFERENCE</option>
            <option value="SPORTS">SPORTS</option>
            <option value="THEATRE">THEATRE</option>
          </select>
          <input
            required
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <div className="flex gap-2">
            <input
              required
              type="number"
              min="0"
              placeholder="Price ($)"
              value={ticketPrice}
              onChange={(e) => setTicketPrice(e.target.value)}
              className="w-1/2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              required
              type="number"
              min="0"
              placeholder="Seats"
              value={seatsAvailable}
              onChange={(e) => setSeatsAvailable(e.target.value)}
              className="w-1/2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            className="sm:col-span-2 lg:col-span-3 py-2.5 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700"
          >
            Create Event
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Manage Events</h2>
        {events.map((ev) => (
          <div
            key={ev.id}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <p className="font-bold">
                {ev.name} <span className="text-xs font-mono text-slate-400">({ev.eventCode})</span>
              </p>
              <p className="text-sm text-slate-500">
                {ev.venue} • {formatPrice(ev.ticketPrice)} • {ev.seatsAvailable} seats left
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddSeats(ev.id)}
                className="px-3 py-1.5 rounded-xl border border-brand-300 dark:border-brand-700 text-brand-600 dark:text-brand-400 text-sm font-medium hover:bg-brand-50 dark:hover:bg-brand-950/40"
              >
                +10 Seats
              </button>
              {deleteId === ev.id ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleDelete(ev.id)}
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
                  onClick={() => setDeleteId(ev.id)}
                  className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-600 text-sm font-medium hover:bg-rose-50"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </main>
  );
};
