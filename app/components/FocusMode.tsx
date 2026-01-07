"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { loadProfiles, getActiveProfileId, setActiveProfileId } from "@/app/lib/profilesStore";
import { getStorageOwner } from "@/app/lib/storageOwner";

type Task = {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
  updatedAt: string;
};

function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function mmss(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${pad2(r)}`;
}

type Preset = { id: string; label: string; focusMin: number; breakMin: number };

const PRESETS: Preset[] = [
  { id: "p25", label: "Pomodoro 25/5", focusMin: 25, breakMin: 5 },
  { id: "d50", label: "Deep Work 50/10", focusMin: 50, breakMin: 10 },
  { id: "s15", label: "Sprint 15/3", focusMin: 15, breakMin: 3 },
];

function tasksKey(owner: string, profileId: string) {
  const o = String(owner || "guest").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  const pid = String(profileId || "default");
  return `submanager:${o}:focusTasks:v1:${pid}:${todayISO()}`;
}

function loadTasks(owner: string, profileId: string): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(tasksKey(owner, profileId));
    const arr = raw ? (JSON.parse(raw) as Task[]) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveTasks(owner: string, profileId: string, tasks: Task[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(tasksKey(owner, profileId), JSON.stringify(tasks));
}

export default function FocusMode() {
  const owner = useMemo(() => getStorageOwner(), []);
  const [profiles, setProfiles] = useState<{ id: string; name: string }[]>([]);
  const [profileId, setProfileId] = useState<string>("");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTitle, setNewTitle] = useState("");

  const [presetId, setPresetId] = useState<string>("p25");
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);

  const [phase, setPhase] = useState<"focus" | "break">("focus");
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(preset.focusMin * 60);

  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const ps = loadProfiles().map((p) => ({ id: p.id, name: p.name }));
    setProfiles(ps);
    const active = getActiveProfileId() || ps[0]?.id || "default";
    setProfileId(active);
  }, []);

  useEffect(() => {
    if (!profileId) return;
    setActiveProfileId(profileId);
    setTasks(loadTasks(owner, profileId));
  }, [owner, profileId]);

  useEffect(() => {
    if (running) return;
    setSecondsLeft((phase === "focus" ? preset.focusMin : preset.breakMin) * 60);
  }, [presetId, phase, running, preset.focusMin, preset.breakMin]);

  function stopInterval() {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  useEffect(() => {
    if (!running) {
      stopInterval();
      return;
    }
    stopInterval();
    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => stopInterval();
  }, [running]);

  useEffect(() => {
    if (!running) return;
    if (secondsLeft > 0) return;

    setRunning(false);
    stopInterval();

    const nextPhase = phase === "focus" ? "break" : "focus";
    setPhase(nextPhase);
  }, [secondsLeft, running, phase]);

  function addTask() {
    const t = newTitle.trim();
    if (!t) return;

    const now = new Date().toISOString();
    const next: Task[] = [
      {
        id: uid(),
        title: t,
        done: false,
        createdAt: now,
        updatedAt: now,
      },
      ...tasks,
    ];
    setTasks(next);
    saveTasks(owner, profileId, next);
    setNewTitle("");
  }

  function toggleDone(id: string) {
    const now = new Date().toISOString();
    const next = tasks.map((x) => (x.id === id ? { ...x, done: !x.done, updatedAt: now } : x));
    setTasks(next);
    saveTasks(owner, profileId, next);
  }

  const doneCount = useMemo(() => tasks.filter((t) => t.done).length, [tasks]);

  const totalSeconds = useMemo(
    () => (phase === "focus" ? preset.focusMin : preset.breakMin) * 60,
    [phase, preset.focusMin, preset.breakMin]
  );

  const progress = useMemo(() => {
    const done = totalSeconds - secondsLeft;
    return Math.max(0, Math.min(1, done / Math.max(1, totalSeconds)));
  }, [secondsLeft, totalSeconds]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_0.95fr]">
      <section className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-black">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(65%_60%_at_15%_0%,rgba(99,102,241,0.22),transparent_60%),radial-gradient(55%_55%_at_90%_10%,rgba(14,165,233,0.18),transparent_55%),radial-gradient(70%_60%_at_55%_110%,rgba(16,185,129,0.18),transparent_58%)]" />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xl font-black text-zinc-950 dark:text-white">Tryb Focus</div>
            <div className="mt-1 text-sm font-semibold text-zinc-600 dark:text-white/60">
              Timer + lista zadań na dziś (profil per użytkownik).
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

            <select
              className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold dark:border-white/10 dark:bg-black"
              value={presetId}
              onChange={(e) => {
                setRunning(false);
                setPresetId(e.target.value);
                setPhase("focus");
              }}
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 rounded-3xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-black">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-black text-zinc-600 dark:text-white/60">
                {phase === "focus" ? "FOCUS" : "PRZERWA"}
              </div>
              <div className="mt-1 text-4xl font-black tracking-tight text-zinc-950 dark:text-white">
                {mmss(secondsLeft)}
              </div>
              <div className="mt-1 text-sm font-semibold text-zinc-600 dark:text-white/60">
                Dziś: {doneCount}/{tasks.length} ukończone
              </div>
            </div>

            <div className="min-w-[240px]">
              <div className="h-3 w-full overflow-hidden rounded-full border border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-white/5">
                <div
                  className="h-full bg-zinc-950 dark:bg-white"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => setRunning((r) => !r)}
                  className="rounded-2xl bg-zinc-950 px-4 py-2 text-sm font-black text-white hover:opacity-90 dark:bg-white dark:text-black"
                >
                  {running ? "Pauza" : "Start"}
                </button>

                <button
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft((phase === "focus" ? preset.focusMin : preset.breakMin) * 60);
                  }}
                  className="rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                >
                  Reset
                </button>

                <button
                  onClick={() => {
                    setRunning(false);
                    setPhase((p) => (p === "focus" ? "break" : "focus"));
                  }}
                  className="rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
                >
                  Przełącz
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Dodaj zadanie na dziś..."
              className="flex-1 min-w-[240px] rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-zinc-900 dark:border-white/10 dark:bg-black dark:text-white dark:focus:ring-white/70"
            />
            <button
              onClick={addTask}
              className="rounded-2xl bg-zinc-950 px-4 py-2 text-sm font-black text-white hover:opacity-90 dark:bg-white dark:text-black"
            >
              + Dodaj
            </button>
          </div>
        </div>
      </section>

      <aside className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-black">
        <div className="text-sm font-black text-zinc-950 dark:text-white">
          Zadania na dziś ({todayISO()})
        </div>

        <div className="mt-4 space-y-2">
          {tasks.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-4 text-sm font-semibold text-zinc-700 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
              Dodaj pierwsze zadanie i odpal Focus.
            </div>
          ) : (
            tasks.map((t) => (
              <button
                key={t.id}
                onClick={() => toggleDone(t.id)}
                className={[
                  "w-full text-left rounded-3xl border p-4 transition",
                  "border-zinc-200 bg-white hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5",
                  t.done ? "opacity-60" : "",
                ].join(" ")}
              >
                <div className={["text-sm font-black", t.done ? "line-through" : "", "text-zinc-950 dark:text-white"].join(" ")}>
                  {t.title}
                </div>
                <div className="mt-1 text-xs font-semibold text-zinc-600 dark:text-white/60">
                  {t.done ? "Ukończone" : "Do zrobienia"}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
