"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildICS } from "@/app/lib/ics";
import { loadProfiles, getActiveProfileId, setActiveProfileId } from "@/app/lib/profilesStore";

import {
  CalendarEvent,
  loadEvents as loadEventsStore,
  saveEvents as saveEventsStore,
  createEvent,
  updateEvent,
} from "@/app/lib/eventsStore";

import {
  loadSubscriptionsFor,
  computeNextRenewalDate,
  daysUntil,
  Subscription,
} from "@/app/lib/subscriptionsStore";

type TabFilter = "all" | "events" | "tasks";

type SubChip = {
  id: string;
  name: string;
  dateISO: string;
  priceLabel: string;
  daysLeft: number;
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function toISO(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}
function addDaysISO(dateISO: string, days: number) {
  const d = new Date(dateISO + "T00:00:00");
  d.setDate(d.getDate() + days);
  return toISO(d);
}
function addMonthsISO(dateISO: string, months: number) {
  const d = new Date(dateISO + "T00:00:00");
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toISO(d);
}

const TAGS = [
  { id: "work", label: "Praca" },
  { id: "school", label: "Szkoła" },
  { id: "health", label: "Zdrowie" },
  { id: "money", label: "Finanse" },
  { id: "fun", label: "Rozrywka" },
  { id: "other", label: "Inne" },
] as const;

const COLORS = [
  { id: "violet", label: "Fiolet", hex: "#8b5cf6" },
  { id: "emerald", label: "Zieleń", hex: "#10b981" },
  { id: "sky", label: "Niebieski", hex: "#0ea5e9" },
  { id: "amber", label: "Pomarańcz", hex: "#f59e0b" },
  { id: "rose", label: "Róż", hex: "#f43f5e" },
  { id: "slate", label: "Szary", hex: "#64748b" },
] as const;

function hexToRgba(hex: string, a: number) {
  const h = hex.replace("#", "").trim();
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp(a, 0, 1)})`;
}

function colorClasses(color?: string) {
  const c = (color || "slate") as (typeof COLORS)[number]["id"];

  // UWAGA: tailwind nie lubi dynamicznych klas – wszystko musi być “na sztywno”.
  switch (c) {
    case "violet":
      return {
        chip: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/25 dark:bg-violet-500/15 dark:text-violet-200",
        dot: "bg-violet-500",
        ring: "ring-violet-500/40",
      };
    case "emerald":
      return {
        chip: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-200",
        dot: "bg-emerald-500",
        ring: "ring-emerald-500/40",
      };
    case "sky":
      return {
        chip: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/15 dark:text-sky-200",
        dot: "bg-sky-500",
        ring: "ring-sky-500/40",
      };
    case "amber":
      return {
        chip: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-200",
        dot: "bg-amber-500",
        ring: "ring-amber-500/40",
      };
    case "rose":
      return {
        chip: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-200",
        dot: "bg-rose-500",
        ring: "ring-rose-500/40",
      };
    default:
      return {
        chip: "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-white/10 dark:bg-white/5 dark:text-white/80",
        dot: "bg-zinc-500",
        ring: "ring-white/20",
      };
  }
}

function kindLabel(k?: CalendarEvent["kind"]) {
  return k === "task" ? "Zadanie" : "Wydarzenie";
}

function formatTimeTitle(e: CalendarEvent) {
  const t = e.time ? `${e.time} ` : "";
  return `${t}${e.title}`;
}

function matchesQuery(e: CalendarEvent, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return (
    e.title.toLowerCase().includes(s) ||
    (e.notes ? e.notes.toLowerCase().includes(s) : false) ||
    (e.tag ? e.tag.toLowerCase().includes(s) : false)
  );
}

export default function EventsCalendar() {
  const [profiles, setProfiles] = useState<{ id: string; name: string }[]>([]);
  const [profileId, setProfileId] = useState<string>("");

  const [month, setMonth] = useState<Date>(() => new Date());
  const [filter, setFilter] = useState<TabFilter>("all");
  const [query, setQuery] = useState("");

  const [items, setItems] = useState<CalendarEvent[]>([]);
  const [showSubs, setShowSubs] = useState(true);

  // “Karta dnia” (modal)
  const [dayOpen, setDayOpen] = useState(false);
  const [activeDate, setActiveDate] = useState<string>(() => toISO(new Date()));
  const [editId, setEditId] = useState<string | null>(null);

  // formularz
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [kind, setKind] = useState<"event" | "task">("event");
  const [tag, setTag] = useState<string>("other");
  const [color, setColor] = useState<string>("violet");
  const [reminderMins, setReminderMins] = useState<number | "">("");
  const [repeat, setRepeat] = useState<"none" | "weekly4" | "monthly3">("none");

  const titleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const ps = loadProfiles().map((p) => ({ id: p.id, name: p.name }));
    setProfiles(ps);
    const active = getActiveProfileId() || ps[0]?.id || "default";
    setProfileId(active);
  }, []);

  useEffect(() => {
    if (!profileId) return;
    setActiveProfileId(profileId);
    setItems(loadEventsStore(profileId));
  }, [profileId]);

  const monthLabel = useMemo(
    () => month.toLocaleDateString("pl-PL", { month: "long", year: "numeric" }),
    [month]
  );

  const monthStart = useMemo(() => startOfMonth(month), [month]);
  const monthEnd = useMemo(() => endOfMonth(month), [month]);

  const daysGrid = useMemo(() => {
    const start = new Date(monthStart);
    const day = start.getDay();
    const mondayBased = (day + 6) % 7;
    start.setDate(start.getDate() - mondayBased);

    const end = new Date(monthEnd);
    const endDay = end.getDay();
    const endMondayBased = (endDay + 6) % 7;
    end.setDate(end.getDate() + (6 - endMondayBased));

    const out: Date[] = [];
    const cur = new Date(start);
    for (let i = 0; i < 42; i++) {
      out.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
      if (cur.getTime() > end.getTime() && i >= 27) break;
    }
    return out;
  }, [monthStart, monthEnd]);

  const filtered = useMemo(() => {
    return items.filter((e) => {
      if (!matchesQuery(e, query)) return false;
      if (filter === "events") return (e.kind ?? "event") !== "task";
      if (filter === "tasks") return (e.kind ?? "event") === "task";
      return true;
    });
  }, [items, filter, query]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const it of filtered) {
      const arr = map.get(it.date) ?? [];
      arr.push(it);
      map.set(it.date, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
      map.set(k, arr);
    }
    return map;
  }, [filtered]);

  const activeDayItems = useMemo(() => {
    const list = (itemsByDate.get(activeDate) ?? []).slice();
    list.sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
    return list;
  }, [itemsByDate, activeDate]);

  // SUBSKRYPCJE jako chipy w kalendarzu (opcjonalnie)
  const subsInMonth = useMemo<SubChip[]>(() => {
    if (!showSubs) return [];
    const subs = loadSubscriptionsFor(profileId);
    const out: SubChip[] = [];

    for (const s of subs) {
      if (!s || s.archived) continue;
      if (s.subscribed === false) continue;

      const d = computeNextRenewalDate(s, new Date(monthStart));
      if (!d) continue;

      if (d.getTime() < monthStart.getTime() || d.getTime() > monthEnd.getTime()) continue;

      out.push({
        id: s.id,
        name: s.name,
        dateISO: toISO(d),
        priceLabel: `${String(s.price ?? "")} ${String(s.currency ?? "PLN")}`,
        daysLeft: daysUntil(d, new Date()),
      });
    }

    out.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    return out;
  }, [profileId, monthStart, monthEnd, showSubs]);

  const subsByDate = useMemo(() => {
    const map = new Map<string, SubChip[]>();
    for (const s of subsInMonth) {
      const arr = map.get(s.dateISO) ?? [];
      arr.push(s);
      map.set(s.dateISO, arr);
    }
    return map;
  }, [subsInMonth]);

  function prevMonth() {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1));
  }
  function nextMonth() {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1));
  }

  function openDay(dateISO: string) {
    setActiveDate(dateISO);
    setDayOpen(true);

    // tryb dodawania
    setEditId(null);
    setTitle("");
    setTime("");
    setNotes("");
    setKind("event");
    setTag("other");
    setColor("violet");
    setReminderMins("");
    setRepeat("none");

    // fokus w input po wyrenderowaniu
    setTimeout(() => titleRef.current?.focus(), 60);
  }

  function openEdit(ev: CalendarEvent) {
    setActiveDate(ev.date);
    setDayOpen(true);

    setEditId(ev.id);
    setTitle(ev.title);
    setTime(ev.time || "");
    setNotes(ev.notes || "");
    setKind((ev.kind ?? "event") === "task" ? "task" : "event");
    setTag(ev.tag || "other");
    setColor(ev.color || "violet");
    setReminderMins(typeof ev.reminderMins === "number" ? ev.reminderMins : "");
    setRepeat("none");

    setTimeout(() => titleRef.current?.focus(), 60);
  }

  function persist(next: CalendarEvent[]) {
    setItems(next);
    saveEventsStore(profileId, next);
  }

  function toggleDone(id: string) {
    const next = updateEvent(items, id, { done: !items.find((x) => x.id === id)?.done });
    persist(next);
  }

  function remove(id: string) {
    const next = items.filter((x) => x.id !== id);
    persist(next);
  }

  function save() {
    const t = title.trim();
    if (!t) return;

    const base = createEvent({
      title: t,
      date: activeDate,
      time: time.trim() || undefined,
      notes: notes.trim() || undefined,
      kind,
      tag,
      color,
      reminderMins: reminderMins === "" ? undefined : Number(reminderMins),
      done: kind === "task" ? false : undefined,
    });

    // EDIT
    if (editId) {
      const next = updateEvent(items, editId, {
        title: t,
        date: activeDate,
        time: time.trim() || undefined,
        notes: notes.trim() || undefined,
        kind,
        tag,
        color,
        reminderMins: reminderMins === "" ? undefined : Number(reminderMins),
      });
      persist(next);
      setEditId(null);
      setTitle("");
      setTime("");
      setNotes("");
      setRepeat("none");
      setTimeout(() => titleRef.current?.focus(), 60);
      return;
    }

    // CREATE (+ powtarzanie)
    const out: CalendarEvent[] = [...items, base];

    if (repeat === "weekly4") {
      for (let i = 1; i <= 3; i++) {
        out.push(
          createEvent({
            ...base,
            title: base.title,
            date: addDaysISO(activeDate, 7 * i),
            time: base.time,
            notes: base.notes,
            kind: base.kind,
            tag: base.tag,
            color: base.color,
            reminderMins: base.reminderMins,
            done: base.kind === "task" ? false : undefined,
          })
        );
      }
    }

    if (repeat === "monthly3") {
      for (let i = 1; i <= 2; i++) {
        out.push(
          createEvent({
            ...base,
            title: base.title,
            date: addMonthsISO(activeDate, i),
            time: base.time,
            notes: base.notes,
            kind: base.kind,
            tag: base.tag,
            color: base.color,
            reminderMins: base.reminderMins,
            done: base.kind === "task" ? false : undefined,
          })
        );
      }
    }

    persist(out);

    // zostaw modal otwarty (karta dnia), reset formularza
    setTitle("");
    setTime("");
    setNotes("");
    setKind("event");
    setTag("other");
    setColor("violet");
    setReminderMins("");
    setRepeat("none");
    setTimeout(() => titleRef.current?.focus(), 60);
  }

  function exportICSMonth() {
    const list = items.filter((x) => {
      const d = new Date(x.date + "T00:00:00");
      return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
    });

    const ics = buildICS(
      list.map((x) => ({
        uid: x.id,
        dateISO: x.date,
        summary: (x.kind === "task" ? "🧩 " : "") + (x.time ? `${x.time} ${x.title}` : x.title),
        description: [
          x.tag ? `Tag: ${x.tag}` : "",
          typeof x.reminderMins === "number" ? `Przypomnienie: ${x.reminderMins} min` : "",
          x.notes || "",
        ]
          .filter(Boolean)
          .join("\n"),
      }))
    );

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SubManager_Kalendarz_${month.getFullYear()}-${pad2(month.getMonth() + 1)}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const accentHex = useMemo(() => {
    const found = COLORS.find((c) => c.id === (color as any));
    return found?.hex ?? "#64748b";
  }, [color]);

  const headerBg = useMemo(() => {
    const a1 = hexToRgba(accentHex, 0.26);
    const a2 = hexToRgba(accentHex, 0.14);
    return {
      backgroundImage: `radial-gradient(75% 65% at 15% 0%, ${a1}, transparent 60%), radial-gradient(55% 55% at 90% 10%, ${a2}, transparent 55%), radial-gradient(70% 60% at 55% 115%, rgba(16,185,129,0.14), transparent 60%)`,
    } as const;
  }, [accentHex]);

  const upcoming = useMemo(() => {
    const nowISO = toISO(new Date());
    const next = filtered
      .filter((e) => e.date >= nowISO)
      .filter((e) => (e.kind === "task" ? !e.done : true))
      .slice()
      .sort((a, b) => (a.date + (a.time || "99:99")).localeCompare(b.date + (b.time || "99:99")))
      .slice(0, 10);

    const subs = showSubs
      ? subsInMonth
          .filter((s) => s.dateISO >= nowISO)
          .slice()
          .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
          .slice(0, 10)
      : [];

    return { next, subs };
  }, [filtered, showSubs, subsInMonth]);

  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
      {/* LEWA: KALENDARZ */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-black">
        <div className="relative overflow-hidden rounded-3xl border border-zinc-200 p-5 dark:border-white/10" style={headerBg}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xl font-black text-zinc-950 dark:text-white">Kalendarz wydarzeń</div>
              <div className="mt-1 text-sm font-semibold text-zinc-700 dark:text-white/60">
                Kliknij dzień w siatce → otwiera się karta dnia (dodawanie/edycja bez panelu z boku).
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black"
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    Profil: {p.name}
                  </option>
                ))}
              </select>

              <button
                onClick={exportICSMonth}
                className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
              >
                Eksport .ics
              </button>

              <button
                onClick={prevMonth}
                className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
              >
                ←
              </button>
              <button
                onClick={nextMonth}
                className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
              >
                →
              </button>

              <div className="ml-2 text-lg font-black text-zinc-950 dark:text-white">{monthLabel}</div>
            </div>
          </div>

          {/* Filtry */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(["all", "events", "tasks"] as TabFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={[
                    "rounded-2xl border px-3 py-2 text-xs font-black transition",
                    filter === f
                      ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-black"
                      : "border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:text-white dark:hover:bg-white/5",
                  ].join(" ")}
                >
                  {f === "all" ? "Wszystko" : f === "events" ? "Wydarzenia" : "Zadania"}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-black text-zinc-900 dark:border-white/10 dark:bg-black dark:text-white">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={showSubs}
                  onChange={(e) => setShowSubs(e.target.checked)}
                />
                Subskrypcje w siatce
              </label>

              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Szukaj: tytuł / notatki / tag…"
                className="w-[260px] rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-zinc-900 dark:border-white/10 dark:bg-black dark:text-white dark:focus:ring-white/50"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-2 text-xs font-bold text-zinc-700 dark:text-white/60">
          {["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Ndz"].map((x) => (
            <div key={x} className="px-2 py-1">
              {x}
            </div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-2">
          {daysGrid.map((d) => {
            const iso = toISO(d);
            const inMonth = d.getMonth() === month.getMonth();
            const isToday = iso === toISO(new Date());

            const dayEvents = itemsByDate.get(iso) ?? [];
            const daySubs = subsByDate.get(iso) ?? [];

            const badgeCount = dayEvents.length + daySubs.length;

            return (
              <button
                key={iso}
                onClick={() => openDay(iso)}
                className={[
                  "group min-h-[110px] rounded-2xl border p-2 text-left transition",
                  inMonth
                    ? "border-zinc-200 bg-white hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                    : "border-zinc-100 bg-zinc-50 text-zinc-400 dark:border-white/5 dark:bg-white/5 dark:text-white/30",
                  isToday ? "ring-2 ring-zinc-950/20 dark:ring-white/20" : "",
                ].join(" ")}
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-black">{d.getDate()}</div>

                  <div className="flex items-center gap-2">
                    {badgeCount ? (
                      <div className="rounded-full bg-zinc-950 px-2 py-0.5 text-[10px] font-black text-white dark:bg-white dark:text-black">
                        {badgeCount}
                      </div>
                    ) : null}

                    <div className="opacity-0 transition group-hover:opacity-100">
                      <div className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-black text-zinc-900 dark:border-white/10 dark:bg-black dark:text-white">
                        + dodaj
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  {/* subskrypcje */}
                  {daySubs.slice(0, 1).map((s) => (
                    <div
                      key={"sub:" + s.id}
                      className="truncate rounded-xl border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-black text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/15 dark:text-sky-200"
                      title={`${s.name} • ${s.priceLabel}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openDay(iso);
                      }}
                    >
                      💳 {s.name}
                    </div>
                  ))}

                  {/* wydarzenia / zadania */}
                  {dayEvents.slice(0, 2).map((it) => {
                    const cc = colorClasses(it.color);
                    const isTask = (it.kind ?? "event") === "task";
                    const done = Boolean(it.done);

                    return (
                      <div
                        key={it.id}
                        className={[
                          "flex items-center gap-2 truncate rounded-xl border px-2 py-1 text-[11px] font-semibold",
                          cc.chip,
                          done ? "opacity-60 line-through" : "",
                        ].join(" ")}
                        title={formatTimeTitle(it)}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(it);
                        }}
                      >
                        <span className={["h-2 w-2 shrink-0 rounded-full", cc.dot].join(" ")} />
                        <span className="truncate">
                          {isTask ? "🧩 " : ""}
                          {it.time ? `${it.time} ` : ""}
                          {it.title}
                        </span>
                      </div>
                    );
                  })}

                  {(dayEvents.length + daySubs.length) > 3 ? (
                    <div className="text-[11px] font-bold text-zinc-700 dark:text-white/60">
                      +{(dayEvents.length + daySubs.length) - 3} więcej
                    </div>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* PRAWA: AGENDA / PODGLĄD */}
      <aside className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-black">
        <div className="text-sm font-black text-zinc-950 dark:text-white">Nadchodzące</div>
        <div className="mt-1 text-xs font-semibold text-zinc-700 dark:text-white/60">
          Najbliższe elementy z Twojego kalendarza (i subskrypcji, jeśli włączone).
        </div>

        <div className="mt-4 space-y-2">
          {upcoming.next.length === 0 && (!showSubs || upcoming.subs.length === 0) ? (
            <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-4 text-sm font-semibold text-zinc-700 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
              Brak nadchodzących elementów (albo filtr/szukaj je ukrywa).
            </div>
          ) : null}

          {upcoming.subs.slice(0, 4).map((s) => (
            <div key={"u-sub:" + s.id} className="rounded-3xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-500/25 dark:bg-sky-500/10">
              <div className="text-xs font-black text-sky-900 dark:text-sky-200">💳 Subskrypcja</div>
              <div className="mt-1 text-sm font-black text-zinc-950 dark:text-white">{s.name}</div>
              <div className="mt-1 text-xs font-semibold text-zinc-700 dark:text-white/60">
                {s.dateISO} • {s.priceLabel} • {s.daysLeft >= 0 ? `za ${s.daysLeft} dni` : `${Math.abs(s.daysLeft)} dni temu`}
              </div>
            </div>
          ))}

          {upcoming.next.slice(0, 6).map((e) => {
            const cc = colorClasses(e.color);
            const isTask = (e.kind ?? "event") === "task";
            return (
              <button
                key={"u:" + e.id}
                onClick={() => openEdit(e)}
                className={[
                  "w-full rounded-3xl border p-4 text-left transition hover:opacity-95",
                  cc.chip,
                  "dark:hover:opacity-95",
                ].join(" ")}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black">
                    {isTask ? "🧩 Zadanie" : "📅 Wydarzenie"} • {e.date}
                  </div>
                  {isTask ? (
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-black text-zinc-900 dark:border-white/10 dark:bg-black dark:text-white">
                      {e.done ? "zrobione" : "do zrobienia"}
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-sm font-black">{formatTimeTitle(e)}</div>
                {e.tag ? (
                  <div className="mt-1 text-xs font-semibold opacity-80">Tag: {e.tag}</div>
                ) : null}
              </button>
            );
          })}
        </div>
      </aside>

      {/* MODAL: karta dnia */}
      {dayOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/45" onClick={() => setDayOpen(false)} />

          <div className="relative w-full max-w-3xl overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-black">
            <div className="p-5" style={headerBg}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-lg font-black text-zinc-950 dark:text-white">
                    Karta dnia: {activeDate}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-zinc-700 dark:text-white/60">
                    {activeDayItems.length ? `${activeDayItems.length} elementów` : "Brak elementów — dodaj pierwszy."}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setDayOpen(false)}
                    className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                  >
                    Zamknij
                  </button>
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-5 lg:grid-cols-[1fr_1fr]">
              {/* lista dnia */}
              <div>
                <div className="text-xs font-black text-zinc-700 dark:text-white/60">LISTA DNIA</div>

                <div className="mt-3 space-y-2">
                  {activeDayItems.length === 0 ? (
                    <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-4 text-sm font-semibold text-zinc-700 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                      Kliknij w kalendarzu dzień i dodaj element po prawej.
                    </div>
                  ) : (
                    activeDayItems.map((e) => {
                      const cc = colorClasses(e.color);
                      const isTask = (e.kind ?? "event") === "task";
                      const done = Boolean(e.done);

                      return (
                        <div key={"d:" + e.id} className="rounded-3xl border border-zinc-200 p-4 dark:border-white/10">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={["h-2 w-2 rounded-full", cc.dot].join(" ")} />
                                <div className={["text-sm font-black text-zinc-950 dark:text-white", done ? "line-through opacity-70" : ""].join(" ")}>
                                  {isTask ? "🧩 " : ""}
                                  {formatTimeTitle(e)}
                                </div>
                              </div>
                              <div className="mt-1 text-xs font-semibold text-zinc-700 dark:text-white/60">
                                {e.tag ? `Tag: ${e.tag}` : "—"}{" "}
                                {typeof e.reminderMins === "number" ? ` • przyp.: ${e.reminderMins} min` : ""}
                              </div>
                              {e.notes ? (
                                <div className="mt-2 text-xs font-semibold text-zinc-700 dark:text-white/70">
                                  {e.notes}
                                </div>
                              ) : null}
                            </div>

                            <div className="flex flex-col gap-2">
                              {isTask ? (
                                <button
                                  onClick={() => toggleDone(e.id)}
                                  className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                                >
                                  {done ? "Cofnij" : "Zrobione"}
                                </button>
                              ) : null}

                              <button
                                onClick={() => openEdit(e)}
                                className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                              >
                                Edytuj
                              </button>

                              <button
                                onClick={() => remove(e.id)}
                                className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                              >
                                Usuń
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* formularz */}
              <div>
                <div className="text-xs font-black text-zinc-700 dark:text-white/60">
                  {editId ? "EDYCJA" : "DODAJ NOWE"}
                </div>

                <div className="mt-3 grid gap-3">
                  <div>
                    <label className="text-xs font-black text-zinc-900 dark:text-white">Tytuł</label>
                    <input
                      ref={titleRef}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") save();
                      }}
                      className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-zinc-900 dark:border-white/10 dark:bg-black dark:text-white dark:focus:ring-white/60"
                      placeholder="Np. Trening, spotkanie, termin…"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-black text-zinc-900 dark:text-white">Godzina</label>
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-black text-zinc-900 dark:text-white">Typ</label>
                      <select
                        value={kind}
                        onChange={(e) => setKind(e.target.value as any)}
                        className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black dark:text-white"
                      >
                        <option value="event">Wydarzenie</option>
                        <option value="task">Zadanie (do odhaczenia)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-black text-zinc-900 dark:text-white">Tag</label>
                      <select
                        value={tag}
                        onChange={(e) => setTag(e.target.value)}
                        className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black dark:text-white"
                      >
                        {TAGS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-black text-zinc-900 dark:text-white">Przypomnienie</label>
                      <select
                        value={reminderMins}
                        onChange={(e) => {
                          const v = e.target.value;
                          setReminderMins(v === "" ? "" : Number(v));
                        }}
                        className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black dark:text-white"
                      >
                        <option value="">Brak</option>
                        <option value="5">5 min</option>
                        <option value="15">15 min</option>
                        <option value="30">30 min</option>
                        <option value="60">60 min</option>
                      </select>
                    </div>
                  </div>

                  {!editId ? (
                    <div>
                      <label className="text-xs font-black text-zinc-900 dark:text-white">Powtarzanie (wow)</label>
                      <select
                        value={repeat}
                        onChange={(e) => setRepeat(e.target.value as any)}
                        className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black dark:text-white"
                      >
                        <option value="none">Brak</option>
                        <option value="weekly4">Co tydzień (4 razy)</option>
                        <option value="monthly3">Co miesiąc (3 razy)</option>
                      </select>
                      <div className="mt-1 text-xs font-semibold text-zinc-600 dark:text-white/60">
                        Dodaje automatycznie kopie wydarzenia (bez żadnego konfigu – szybkie i efektowne).
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <label className="text-xs font-black text-zinc-900 dark:text-white">Kolor</label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {COLORS.map((c) => {
                        const is = color === c.id;
                        const cc = colorClasses(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setColor(c.id)}
                            className={[
                              "rounded-2xl border px-3 py-2 text-xs font-black transition",
                              cc.chip,
                              is ? ["ring-2 ring-offset-2 ring-offset-white dark:ring-offset-black", cc.ring].join(" ") : "",
                            ].join(" ")}
                          >
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-black text-zinc-900 dark:text-white">Notatki</label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="mt-1 min-h-[90px] w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-zinc-900 dark:border-white/10 dark:bg-black dark:text-white dark:focus:ring-white/60"
                      placeholder="Link, szczegóły, co przygotować…"
                    />
                  </div>

                  <div className="mt-1 flex justify-end gap-2">
                    {editId ? (
                      <button
                        onClick={() => {
                          setEditId(null);
                          setTitle("");
                          setTime("");
                          setNotes("");
                          setKind("event");
                          setTag("other");
                          setColor("violet");
                          setReminderMins("");
                          setRepeat("none");
                          setTimeout(() => titleRef.current?.focus(), 60);
                        }}
                        className="rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                      >
                        Tryb dodawania
                      </button>
                    ) : null}

                    <button
                      onClick={save}
                      className="rounded-2xl bg-zinc-950 px-4 py-2 text-sm font-black text-white hover:opacity-90 dark:bg-white dark:text-black"
                    >
                      {editId ? "Zapisz zmiany" : "Dodaj"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-200 p-4 text-xs font-semibold text-zinc-700 dark:border-white/10 dark:text-white/60">
              Tip: klik w chip wydarzenia → edycja. Klik w dzień → karta dnia. Eksport .ics działa dla całego miesiąca.
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
