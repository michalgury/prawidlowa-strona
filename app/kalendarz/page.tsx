"use client";

import AppShell from "../components/AppShell";
import { useEffect, useState } from "react";
import SubscriptionsCalendar from "../components/SubscriptionsCalendar";
import EventsCalendar from "../components/EventsCalendar";
import FocusMode from "../components/FocusMode";

type Tab = "focus" | "events" | "subs";

const STORAGE_KEY = "submanager:kalendarzTab:v1";

export default function KalendarzPage() {
  const [tab, setTab] = useState<Tab>("focus");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) as Tab | null;
      if (raw === "focus" || raw === "events" || raw === "subs") setTab(raw);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, tab);
    } catch {}
  }, [tab]);

  function TabBtn(props: { id: Tab; label: string; accent: string }) {
    const active = tab === props.id;
    return (
      <button
        type="button"
        onClick={() => setTab(props.id)}
        className={[
          "rounded-2xl px-4 py-2 text-sm font-black border transition",
          active
            ? `border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-black`
            : `border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:text-white dark:hover:bg-white/5`,
        ].join(" ")}
      >
        <span className={["mr-2 inline-block h-2 w-2 rounded-full", props.accent].join(" ")} />
        {props.label}
      </button>
    );
  }

  return (
    <AppShell title="Kalendarz">
      <div className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-black">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(70%_60%_at_15%_0%,rgba(99,102,241,0.20),transparent_60%),radial-gradient(60%_60%_at_85%_10%,rgba(16,185,129,0.16),transparent_55%),radial-gradient(65%_60%_at_55%_110%,rgba(14,165,233,0.16),transparent_55%)]" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-2xl font-black text-zinc-950 dark:text-white">Centrum planowania</div>
            <div className="mt-1 text-sm font-semibold text-zinc-700 dark:text-white/60">
              Focus + wydarzenia + subskrypcje. Jedno miejsce do ogarniania życia.
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <TabBtn id="focus" label="Focus" accent="bg-emerald-500" />
            <TabBtn id="events" label="Wydarzenia" accent="bg-violet-500" />
            <TabBtn id="subs" label="Subskrypcje" accent="bg-sky-500" />
          </div>
        </div>
      </div>

      <div className="mt-5">
        {tab === "focus" ? <FocusMode /> : tab === "events" ? <EventsCalendar /> : <SubscriptionsCalendar />}
      </div>
    </AppShell>
  );
}
