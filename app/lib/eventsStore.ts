import { getStorageOwner } from "./storageOwner";

export type CalendarEvent = {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  notes?: string;

  /** "event" = wydarzenie w kalendarzu, "task" = plan/zadanie do odhaczenia */
  kind?: "event" | "task";

  /** prosta kategoria (np. work/school/health/fun/money/other) */
  tag?: string;

  /** identyfikator koloru UI (np. "violet", "emerald") */
  color?: string;

  /** tylko dla zadań */
  done?: boolean;

  /** przypomnienie w minutach przed wydarzeniem (działa, gdy jest data + godzina) */
  reminderMins?: number;

  createdAt: string;
  updatedAt: string;
};

function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

function normOwner(owner: string) {
  return (owner || "guest").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
}

function keyFor(profileId: string) {
  const owner = normOwner(getStorageOwner());
  const pid = String(profileId || "default").trim() || "default";
  return `submanager:${owner}:events:v1:${pid}`;
}

function sortEvents(items: CalendarEvent[]) {
  return [...items].sort((a, b) => {
    const ad = a.date.localeCompare(b.date);
    if (ad !== 0) return ad;
    const at = (a.time || "99:99").localeCompare(b.time || "99:99");
    if (at !== 0) return at;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function loadEvents(profileId: string): CalendarEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(keyFor(profileId));
    const parsed = raw ? (JSON.parse(raw) as CalendarEvent[]) : [];
    if (!Array.isArray(parsed)) return [];
    return sortEvents(
      parsed
        .filter(Boolean)
        .map((e) => ({
          id: String((e as any).id || uid()),
          title: String((e as any).title || "Wydarzenie"),
          date: String((e as any).date || ""),
          time: (e as any).time ? String((e as any).time) : undefined,
          notes: (e as any).notes ? String((e as any).notes) : undefined,
          kind: (e as any).kind === "task" ? "task" : "event",
          tag: (e as any).tag ? String((e as any).tag) : undefined,
          color: (e as any).color ? String((e as any).color) : undefined,
          done: Boolean((e as any).done),
          reminderMins:
            typeof (e as any).reminderMins === "number" && Number.isFinite((e as any).reminderMins)
              ? Math.max(0, Math.floor((e as any).reminderMins))
              : undefined,
          createdAt: String((e as any).createdAt || new Date().toISOString()),
          updatedAt: String((e as any).updatedAt || new Date().toISOString()),
        }))
        .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date))
    );
  } catch {
    return [];
  }
}

export function saveEvents(profileId: string, items: CalendarEvent[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(keyFor(profileId), JSON.stringify(sortEvents(items)));
}

export function createEvent(input: {
  title: string;
  date: string;
  time?: string;
  notes?: string;
  kind?: "event" | "task";
  tag?: string;
  color?: string;
  done?: boolean;
  reminderMins?: number;
}): CalendarEvent {
  const now = new Date().toISOString();
  return {
    id: uid(),
    title: String(input.title || "").trim() || "Wydarzenie",
    date: input.date,
    time: input.time ? String(input.time) : undefined,
    notes: input.notes ? String(input.notes) : undefined,
    kind: input.kind === "task" ? "task" : "event",
    tag: input.tag ? String(input.tag) : undefined,
    color: input.color ? String(input.color) : undefined,
    done: Boolean(input.done),
    reminderMins:
      typeof input.reminderMins === "number" && Number.isFinite(input.reminderMins)
        ? Math.max(0, Math.floor(input.reminderMins))
        : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateEvent(items: CalendarEvent[], id: string, patch: Partial<CalendarEvent>): CalendarEvent[] {
  const now = new Date().toISOString();
  return items.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: now } : e));
}
