"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "../components/AppShell";

type Plan = "none" | "basic" | "pro" | "elite";
type PlanStatus = { ok: true; plan: Plan; active: boolean } | { ok: false; error?: string };

function label(plan: Plan) {
  if (plan === "basic") return "Basic";
  if (plan === "pro") return "Pro";
  if (plan === "elite") return "Elite";
  return "Brak";
}

export default function PlanyPage() {
  const [status, setStatus] = useState<PlanStatus | null>(null);

  useRefetchStatus(setStatus);

  const current = status && status.ok && status.active ? status.plan : "none";

  return (
    <AppShell title="Plany">
      <div className="mx-auto w-full max-w-6xl px-4 py-6">
        <div className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-black">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(70%_60%_at_15%_0%,rgba(99,102,241,0.20),transparent_60%),radial-gradient(60%_60%_at_85%_10%,rgba(16,185,129,0.16),transparent_55%),radial-gradient(65%_60%_at_55%_110%,rgba(14,165,233,0.16),transparent_55%)]" />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-2xl font-black text-zinc-950 dark:text-white">Plany i dostęp</div>
              <div className="mt-1 text-sm font-semibold text-zinc-700 dark:text-white/60">
                Aktualny plan: <span className="font-black">{label(current)}</span>
              </div>
            </div>

            <Link
              href="/subskrypcja"
              className="rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-black hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:hover:bg-white/5"
            >
              Przejdź do Subskrypcji
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <PlanCard
            title="Basic"
            price="dla startu"
            active={current === "basic"}
            features={[
              "1 profil",
              "do 20 subskrypcji",
              "eksport CSV",
              "brak Insights",
              "brak eksportu ICS",
            ]}
          />
          <PlanCard
            title="Pro"
            price="najlepszy stosunek"
            active={current === "pro"}
            features={[
              "do 5 profili",
              "subskrypcje bez limitu",
              "eksport CSV + ICS",
              "Insights (analiza)",
              "historia zmian",
            ]}
          />
          <PlanCard
            title="Elite"
            price="full opcja"
            active={current === "elite"}
            features={[
              "do 10 profili",
              "wszystko z Pro",
              "priorytet nowe funkcje",
              "moduł Rules/automatyzacje (kolejny krok)",
            ]}
          />
        </div>

        <div className="mt-6 rounded-3xl border border-zinc-200 bg-white p-6 text-sm font-semibold text-zinc-700 dark:border-white/10 dark:bg-black dark:text-white/70">
          Uwaga: realne blokady planów (limity + dostęp) będą działać w panelu Subskrypcji po podpięciu UI do “plan”.
          Ten ekran jest po to, żebyś nie miał 404 i widział, co oznaczają plany.
        </div>
      </div>
    </AppShell>
  );
}

function PlanCard(props: { title: string; price: string; active: boolean; features: string[] }) {
  return (
    <div
      className={[
        "rounded-3xl border p-6 shadow-sm",
        props.active
          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-black"
          : "border-zinc-200 bg-white text-zinc-950 dark:border-white/10 dark:bg-black dark:text-white",
      ].join(" ")}
    >
      <div className="text-xl font-black">{props.title}</div>
      <div className={["mt-1 text-sm font-semibold", props.active ? "opacity-90" : "text-zinc-700 dark:text-white/60"].join(" ")}>
        {props.price}
      </div>

      <ul className="mt-4 space-y-2 text-sm font-semibold">
        {props.features.map((f) => (
          <li key={f} className="flex gap-2">
            <span className="font-black">•</span>
            <span>{f}</span>
          </li>
        ))}
      </ul>

      {props.active ? (
        <div className="mt-5 rounded-2xl bg-white/15 px-4 py-2 text-center text-sm font-black dark:bg-black/10">
          Aktualny plan
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-white/15 px-4 py-2 text-center text-sm font-black opacity-80">
          Zmiana planu – do podpięcia
        </div>
      )}
    </div>
  );
}

function useRefetchStatus(setStatus: (s: any) => void) {
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/billing/status", { cache: "no-store" });
        const j = await r.json();
        setStatus(j);
      } catch {
        setStatus({ ok: false, error: "Nie udało się pobrać statusu." });
      }
    })();
  }, [setStatus]);
}
