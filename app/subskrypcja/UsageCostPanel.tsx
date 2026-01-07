"use client";

import { useEffect, useMemo, useState } from "react";

import type {
  Currency,
  Subscription,
  UsageFlag,
} from "../lib/subscriptionsStore";
import { monthlyEquivalent, getCycleLabel } from "../lib/subscriptionsStore";
import { getStorageOwner } from "../lib/StorageOwner";

type PersistedState = {
  currency: Currency;
  selected: Record<string, boolean>;
  hours: Record<string, number>;
  people: Record<string, number>;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function normalizeOwner(owner: string) {
  return (owner || "guest").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
}

function defaultHoursForUsage(u?: UsageFlag): number {
  if (u === "often") return 30;
  if (u === "rare") return 5;
  if (u === "unused") return 0;
  return 10;
}

function formatMoney(value: number, currency: Currency) {
  try {
    return new Intl.NumberFormat("pl-PL", {
      style: "currency",
      currency,
    }).format(value);
  } catch {
    return `${round2(value)} ${currency}`;
  }
}

function verdictFor(perHour: number) {
  if (!Number.isFinite(perHour) || perHour <= 0) return "—";
  if (perHour < 1) return "Bardzo opłacalne";
  if (perHour < 5) return "Średnio opłacalne";
  return "Mało opłacalne";
}

export default function UsageCostPanel(props: {
  profileId: string;
  defaultCurrency?: Currency;
  subscriptions: Subscription[]; // najlepiej: aktywne i nie-archiwalne
}) {
  const owner = useMemo(() => normalizeOwner(getStorageOwner()), []);
  const storageKey = useMemo(
    () => `submanager:${owner}:usage_cost_calc:${props.profileId || "default"}`,
    [owner, props.profileId]
  );

  const [currency, setCurrency] = useState<Currency>(
    props.defaultCurrency ?? "PLN"
  );

  const list = useMemo(() => {
    return (props.subscriptions ?? []).filter((s) => s.currency === currency);
  }, [props.subscriptions, currency]);

  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [hours, setHours] = useState<Record<string, number>>({});
  const [people, setPeople] = useState<Record<string, number>>({});

  // 1) wczytaj stan (jeśli był zapisany) dla profilu
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedState>;

      if (parsed.currency) setCurrency(parsed.currency);
      if (parsed.selected) setSelected(parsed.selected);
      if (parsed.hours) setHours(parsed.hours);
      if (parsed.people) setPeople(parsed.people);
    } catch {
      // ignoruj uszkodzony zapis
    }
  }, [storageKey]);

  // 2) dopnij brakujące ID (nowe subskrypcje), ustaw sensowne defaulty
  useEffect(() => {
    if (!list.length) return;

    setSelected((prev) => {
      const next = { ...prev };
      for (const s of list) if (next[s.id] == null) next[s.id] = true;
      return next;
    });

    setHours((prev) => {
      const next = { ...prev };
      for (const s of list)
        if (next[s.id] == null) next[s.id] = defaultHoursForUsage(s.usage);
      return next;
    });

    setPeople((prev) => {
      const next = { ...prev };
      for (const s of list) if (next[s.id] == null) next[s.id] = 1;
      return next;
    });
  }, [list]);

  // 3) zapisuj stan na bieżąco
  useEffect(() => {
    if (typeof window === "undefined") return;
    const payload: PersistedState = { currency, selected, hours, people };
    try {
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // jeśli localStorage pełny – trudno
    }
  }, [currency, selected, hours, people, storageKey]);

  const selectedList = useMemo(
    () => list.filter((s) => selected[s.id] !== false),
    [list, selected]
  );

  const summary = useMemo(() => {
    let totalMonthly = 0;
    let totalHours = 0;

    for (const s of selectedList) {
      const m = monthlyEquivalent(s);
      const monthly =
        Number.isFinite(m as number) && m != null ? (m as number) : 0;
      const ppl = Math.max(1, Number(people[s.id]) || 1);
      const h = Math.max(0, Number(hours[s.id]) || 0);

      totalMonthly += monthly / ppl;
      totalHours += h;
    }

    const perHour = totalHours > 0 ? totalMonthly / totalHours : 0;
    return {
      totalMonthly: round2(totalMonthly),
      totalHours: round2(totalHours),
      perHour: round2(perHour),
      verdict: verdictFor(perHour),
    };
  }, [selectedList, people, hours]);

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-sm font-bold text-zinc-950">
            Kalkulator kosztu / godzinę
          </div>
          <div className="mt-1 text-xs font-semibold text-zinc-700">
            Liczy Twoją część kosztu (podział na osoby) i dzieli przez Twoje
            godziny użycia w miesiącu.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:border-zinc-400"
            title="Waluta"
          >
            <option value="PLN">PLN</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
          </select>

          <button
            type="button"
            onClick={() => {
              const next: Record<string, boolean> = {};
              for (const s of list) next[s.id] = true;
              setSelected(next);
            }}
            className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-zinc-900 shadow-sm ring-1 ring-zinc-200 hover:bg-zinc-50"
          >
            Zaznacz wszystko
          </button>

          <button
            type="button"
            onClick={() => {
              const next: Record<string, boolean> = {};
              for (const s of list) next[s.id] = false;
              setSelected(next);
            }}
            className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-zinc-900 shadow-sm ring-1 ring-zinc-200 hover:bg-zinc-50"
          >
            Odznacz
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="mt-4 rounded-xl bg-zinc-50 p-3 text-sm font-semibold text-zinc-700 ring-1 ring-zinc-200">
          Brak aktywnych subskrypcji w walucie {currency}.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
              <div className="text-[11px] font-bold tracking-wide text-zinc-700">
                Suma / miesiąc (Twoja część)
              </div>
              <div className="mt-1 text-lg font-bold text-zinc-950">
                {formatMoney(summary.totalMonthly, currency)}
              </div>
            </div>

            <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
              <div className="text-[11px] font-bold tracking-wide text-zinc-700">
                Godziny (Twoje, mies.)
              </div>
              <div className="mt-1 text-lg font-bold text-zinc-950">
                {summary.totalHours}
              </div>
            </div>

            <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
              <div className="text-[11px] font-bold tracking-wide text-zinc-700">
                Koszt / godz.
              </div>
              <div className="mt-1 text-lg font-bold text-zinc-950">
                {summary.perHour > 0
                  ? `${summary.perHour.toFixed(2)} ${currency}`
                  : "—"}
              </div>
            </div>

            <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
              <div className="text-[11px] font-bold tracking-wide text-zinc-700">
                Ocena
              </div>
              <div className="mt-1 text-lg font-bold text-zinc-950">
                {summary.verdict}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {list.map((s) => {
              const m = monthlyEquivalent(s) ?? 0;
              const ppl = Math.max(1, Number(people[s.id]) || 1);
              const h = Math.max(0, Number(hours[s.id]) || 0);
              const myMonthly = m / ppl;
              const myPerHour = h > 0 ? myMonthly / h : 0;

              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-zinc-200 p-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <label className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={selected[s.id] !== false}
                        onChange={(e) =>
                          setSelected((p) => ({
                            ...p,
                            [s.id]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4"
                      />
                      <div>
                        <div className="text-sm font-bold text-zinc-950">
                          {s.name}
                        </div>
                        <div className="text-xs font-semibold text-zinc-700">
                          {s.price} {s.currency} • {getCycleLabel(s)}
                        </div>
                      </div>
                    </label>

                    <div className="text-xs font-semibold text-zinc-700">
                      Twoja część / mies.:{" "}
                      <span className="font-bold text-zinc-950">
                        {formatMoney(round2(myMonthly), currency)}
                      </span>
                      {h > 0 ? (
                        <>
                          {" "}
                          • koszt/godz.:{" "}
                          <span className="font-bold text-zinc-950">
                            {round2(myPerHour).toFixed(2)} {currency}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-12">
                    <label className="md:col-span-5">
                      <div className="text-xs font-bold text-zinc-700">
                        Twoje godziny użycia / miesiąc
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={hours[s.id] ?? 0}
                        onChange={(e) =>
                          setHours((p) => ({
                            ...p,
                            [s.id]: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:border-zinc-400"
                      />
                    </label>

                    <label className="md:col-span-3">
                      <div className="text-xs font-bold text-zinc-700">
                        Podział na osoby
                      </div>
                      <input
                        type="number"
                        min={1}
                        value={people[s.id] ?? 1}
                        onChange={(e) =>
                          setPeople((p) => ({
                            ...p,
                            [s.id]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:border-zinc-400"
                      />
                      <div className="mt-1 text-[11px] font-semibold text-zinc-600">
                        Ile osób się składa na abonament.
                      </div>
                    </label>

                    <div className="md:col-span-4">
                      <div className="text-xs font-bold text-zinc-700">
                        Miesięcznie (przybliż.)
                      </div>
                      <div className="mt-1 rounded-xl bg-zinc-50 p-3 text-sm font-semibold text-zinc-800 ring-1 ring-zinc-200">
                        {formatMoney(round2(m), currency)} / mies. • Twoja
                        część:{" "}
                        <span className="font-bold text-zinc-950">
                          {formatMoney(round2(myMonthly), currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
