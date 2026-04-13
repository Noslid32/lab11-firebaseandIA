// =============================================================================
// FIRESTORE DATA LAYER - Module 5: EventPass Pro
// =============================================================================
//
// ## Educational Note: Capa de Datos con Firestore
//
// Este archivo implementa el patrón "Data Layer" o "Repository Pattern"
// que abstrae el acceso a Firestore. Los componentes y actions llaman
// a estas funciones sin conocer los detalles de Firestore.
//
// ### Arquitectura de Acceso a Datos
//
// ```
// ┌─────────────────────────────────────────────────────────────────────────┐
// │                    CAPA DE DATOS EN NEXT.JS + FIREBASE                  │
// ├─────────────────────────────────────────────────────────────────────────┤
// │                                                                          │
// │   CLIENTE (Browser)                 SERVIDOR (Node.js)                   │
// │   ─────────────────────────────────────────────────────────────────────  │
// │                                                                          │
// │   Client Components                 Server Actions / API Routes          │
// │         │                                     │                          │
// │         ▼                                     ▼                          │
// │   getEventsClient()                 getEvents()                          │
// │         │                                     │                          │
// │         ▼                                     ▼                          │
// │   firebase (SDK cliente)            firebase-admin (SDK servidor)        │
// │         │                                     │                          │
// │         └─────────────┬───────────────────────┘                          │
// │                       ▼                                                  │
// │                  FIRESTORE                                               │
// │                                                                          │
// └─────────────────────────────────────────────────────────────────────────┘
// ```
//
// ### ¿Por qué dos SDKs diferentes?
//
// 1. **firebase (cliente)**: Funciona en el browser, usa credenciales públicas
// 2. **firebase-admin (servidor)**: Funciona en Node.js, usa credenciales privadas
//
// Ambos acceden a la MISMA base de datos Firestore, pero con diferentes
// niveles de privilegio y contextos de ejecución.
//
// ### Conversión de Timestamps
//
// Firestore usa objetos `Timestamp` para fechas. Debemos convertirlos a
// strings ISO para que sean serializables en JSON (requerido por Server Actions).
//
// =============================================================================
import { adminDb } from '@/lib/firebase/admin';
import { db } from '@/lib/firebase/config';
import { Event } from '@/types/event';
import { collection, doc, getDoc, getDocs, query, where, orderBy, setDoc, deleteDoc, Timestamp } from 'firebase/firestore';

export async function getEventsClient(status?: string): Promise<Event[]> {
  const eventsRef = collection(db, 'events');
  let q = query(eventsRef, orderBy('date', 'asc'));

  if (status && status !== 'todos') {
    q = query(q, where('status', '==', status));
  }

  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Event));
}

const EVENTS_COLLECTION = 'events';

export async function getEvents(status?: string): Promise<Event[]> {
  const eventsRef = adminDb.collection(EVENTS_COLLECTION);
  let query = eventsRef.orderBy('date', 'asc');

  if (status && status !== 'todos') {
    query = query.where('status', '==', status);
  }

  const snapshot = await query.get();
  return snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id,
      ...data,
      date: data.date.toDate().toISOString(),
      createdAt: data.createdAt?.toDate().toISOString(),
      updatedAt: data.updatedAt?.toDate().toISOString(),
    } as Event;
  });
}

export async function getEventById(id: string): Promise<Event | null> {
  const doc = await adminDb.collection(EVENTS_COLLECTION).doc(id).get();
  if (!doc.exists) return null;

  const data = doc.data()!;
  return {
    id: doc.id,
    ...data,
    date: data.date.toDate().toISOString(),
    createdAt: data.createdAt?.toDate().toISOString(),
    updatedAt: data.updatedAt?.toDate().toISOString(),
  } as Event;
}

export async function createEvent(data: Omit<Event, 'id' | 'createdAt' | 'updatedAt'>): Promise<Event> {
  const docRef = adminDb.collection(EVENTS_COLLECTION).doc();
  const now = new Date();

  // Filtrar campos undefined para que Firestore no los rechace
  const cleanData = Object.fromEntries(
    Object.entries(data).filter(([_, v]) => v !== undefined)
  );

  const eventData = {
    ...cleanData,
    date: new Date(data.date),
    createdAt: now,
    updatedAt: now,
  };

  await docRef.set(eventData);

  return {
    id: docRef.id,
    ...data,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  } as Event;
}

export async function updateEvent(id: string, data: Partial<Event>): Promise<Event> {
  const docRef = adminDb.collection(EVENTS_COLLECTION).doc(id);
  const now = new Date();

  // Filtrar campos undefined
  const cleanData = Object.fromEntries(
    Object.entries(data).filter(([_, v]) => v !== undefined)
  );

  const updateData: any = {
    ...cleanData,
    updatedAt: now,
  };

  if (data.date) {
    updateData.date = new Date(data.date);
  }

  await docRef.update(updateData);

  return {
    id,
    ...data,
    updatedAt: now.toISOString(),
  } as Event;
}

export async function deleteEvent(id: string): Promise<void> {
  await adminDb.collection(EVENTS_COLLECTION).doc(id).delete();
}

export async function registerForEvent(eventId: string, userId: string): Promise<Event> {
  const eventRef = adminDb.collection(EVENTS_COLLECTION).doc(eventId);
  const registrationRef = eventRef.collection('registrations').doc(userId);

  return await adminDb.runTransaction(async (t) => {
    const eventDoc = await t.get(eventRef);
    if (!eventDoc.exists) {
      throw new Error('Evento no encontrado');
    }

    const registrationDoc = await t.get(registrationRef);
    if (registrationDoc.exists) {
      throw new Error('UserAlreadyRegistered');
    }

    const data = eventDoc.data()!;
    const currentCount = data.registeredCount || 0;
    const capacity = data.capacity || 0;

    if (currentCount >= capacity) {
      throw new Error('EventFull');
    }

    t.set(registrationRef, {
      userId,
      registeredAt: new Date(),
    });

    const newCount = currentCount + 1;
    t.update(eventRef, {
      registeredCount: newCount
    });

    return {
      id: eventDoc.id,
      ...data,
      registeredCount: newCount,
      date: data.date instanceof Timestamp ? data.date.toDate().toISOString() : new Date(data.date).toISOString(),
      createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : new Date(data.createdAt).toISOString(),
      updatedAt: new Date().toISOString(),
    } as Event;
  });
}