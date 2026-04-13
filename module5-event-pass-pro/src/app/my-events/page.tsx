'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getEvents } from '@/lib/firebase/firestore';
import Link from 'next/link';
import { EventOwnerActions } from '@/components/EventOwnerActions';

export default function MyEventsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [events, setEvents] = useState<any[]>([]);
  const [fetching, setFetching] = useState(true);

  // Redirige si no está autenticado
  useEffect(() => {
    if (!loading && !user) {
      router.push('/auth');
    }
  }, [user, loading, router]);

  // Carga los eventos del usuario
  useEffect(() => {
    if (!user) return;

    const load = async () => {
      try {
        const response = await fetch(`/api/my-events?userId=${user.uid}`);
        const data = await response.json();
        setEvents(data.events ?? []);
      } catch (error) {
        console.error('Error cargando eventos:', error);
      } finally {
        setFetching(false);
      }
    };

    load();
  }, [user]);

  // Loading state - skeleton
  if (loading || fetching) {
    return (
      <div className="max-w-4xl mx-auto p-8 space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 bg-gray-200 animate-pulse rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Mis Eventos</h1>
        <Link
          href="/events/new"
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          + Crear evento
        </Link>
      </div>

      {/* Empty state */}
      {events.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg mb-4">Aún no tienes eventos creados.</p>
          <Link href="/events/new" className="text-blue-600 underline">
            Crea tu primer evento
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {events.map(event => (
            <li
              key={event.id}
              className="border rounded-lg p-4 flex justify-between items-center"
            >
              <div>
                <p className="font-semibold">{event.title}</p>
                <p className="text-sm text-gray-500">
                  {new Date(event.date).toLocaleDateString()}
                </p>
                <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                  {event.status}
                </span>
              </div>
              <EventOwnerActions
                eventId={event.id}
                eventTitle={event.title}
                organizerId={event.organizerId}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}