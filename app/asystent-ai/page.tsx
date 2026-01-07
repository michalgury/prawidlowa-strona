"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AppShell from "../components/AppShell";

type Msg = { id: string; role: "user" | "assistant"; text: string; at: number };
type Img = { id: string; name: string; dataUrl: string; kb: number };

function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

function bubbleClass(role: Msg["role"]) {
  if (role === "user") return "ml-auto bg-zinc-950 text-white dark:bg-white dark:text-zinc-950";
  return "mr-auto bg-white text-zinc-950 ring-1 ring-zinc-200 dark:bg-white/5 dark:text-white dark:ring-white/10";
}

async function fileToResizedDataUrl(file: File, maxSide = 1024, quality = 0.85): Promise<string> {
  // Czytamy plik jako obraz, skalujemy w canvas i eksportujemy jako JPEG dataURL
  const img = document.createElement("img");
  const url = URL.createObjectURL(file);

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Nie udało się wczytać obrazu."));
      img.src = url;
    });

    const w = img.naturalWidth || 1;
    const h = img.naturalHeight || 1;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const nw = Math.max(1, Math.round(w * scale));
    const nh = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement("canvas");
    canvas.width = nw;
    canvas.height = nh;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Brak canvas context.");

    ctx.drawImage(img, 0, 0, nw, nh);

    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AssistantAIPage() {
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    { id: uid(), role: "assistant", text: "Jestem Asystentem AI. Możesz wkleić pytanie albo dodać zdjęcie i zapytać, co na nim jest.", at: Date.now() },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [images, setImages] = useState<Img[]>([]);

  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, images]);

  async function onPickFiles(files: FileList | null) {
    if (!files?.length) return;

    setErr("");
    const picked = Array.from(files).slice(0, 3);

    try {
      const converted: Img[] = [];
      for (const f of picked) {
        const dataUrl = await fileToResizedDataUrl(f, 1024, 0.85);
        converted.push({ id: uid(), name: f.name, dataUrl, kb: Math.round(f.size / 1024) });
      }
      setImages((prev) => [...prev, ...converted].slice(0, 3));
    } catch (e: any) {
      setErr(String(e?.message || "Nie udało się dodać obrazu."));
    }
  }

  async function send() {
    const trimmed = text.trim();
    if ((!trimmed && images.length === 0) || busy) return;

    setErr("");
    setBusy(true);

    const userText = trimmed || (images.length ? "Opisz proszę co widzisz na załączonych obrazach." : "");
    const userMsg: Msg = { id: uid(), role: "user", text: userText, at: Date.now() };

    const nextMsgs = [...msgs, userMsg];
    setMsgs(nextMsgs);
    setText("");

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: nextMsgs.map((m) => ({ role: m.role, text: m.text })),
          images: images.map((i) => i.dataUrl),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(json?.error || "Błąd AI.");

      setMsgs((p) => [...p, { id: uid(), role: "assistant", text: String(json?.text || ""), at: Date.now() }]);
      setImages([]); // czyścimy załączniki po wysłaniu
    } catch (e: any) {
      setErr(String(e?.message || "Błąd."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Asystent AI">
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
        {err ? (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200">
            {err}
          </div>
        ) : null}

        <div
          ref={boxRef}
          className="h-[520px] overflow-y-auto rounded-3xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/10 dark:bg-white/5"
        >
          <div className="space-y-3">
            {msgs.map((m) => (
              <div key={m.id} className={"max-w-[85%] rounded-3xl px-4 py-3 text-sm font-semibold " + bubbleClass(m.role)}>
                {m.text}
              </div>
            ))}
          </div>
        </div>

        {images.length ? (
          <div className="mt-4 rounded-3xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-white/5">
            <div className="mb-3 text-sm font-black text-zinc-950 dark:text-white">Załączniki ({images.length}/3)</div>
            <div className="grid gap-3 sm:grid-cols-3">
              {images.map((img) => (
                <div key={img.id} className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/10">
                  <div className="aspect-[4/3] bg-zinc-100 dark:bg-white/5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.dataUrl} alt={img.name} className="h-full w-full object-cover" />
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-zinc-950 dark:text-white">{img.name}</div>
                      <div className="text-[11px] font-semibold text-zinc-600 dark:text-white/60">{img.kb} KB</div>
                    </div>
                    <button
                      className="rounded-xl border border-zinc-200 px-2 py-1 text-xs font-black text-zinc-950 hover:bg-zinc-50 dark:border-white/10 dark:text-white dark:hover:bg-white/10"
                      onClick={() => setImages((p) => p.filter((x) => x.id !== img.id))}
                      disabled={busy}
                    >
                      Usuń
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="inline-flex cursor-pointer items-center justify-center rounded-2xl border border-zinc-300 bg-white px-4 py-2 text-sm font-black text-zinc-950 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10">
            <input
              type="file"
              accept="image/*"
              className="hidden"
              multiple
              onChange={(e) => void onPickFiles(e.target.files)}
              disabled={busy}
            />
            Dodaj zdjęcie
          </label>

          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Napisz pytanie… (możesz też wysłać samo zdjęcie)"
            className="w-full rounded-2xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-950 outline-none focus:border-zinc-700 dark:border-white/10 dark:bg-white/5 dark:text-white dark:focus:border-white/30"
            disabled={busy}
          />

          <button
            onClick={() => void send()}
            disabled={busy}
            className="rounded-2xl bg-zinc-950 px-4 py-2 text-sm font-black text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100"
          >
            {busy ? "…" : "Wyślij"}
          </button>
        </div>

        <div className="mt-3 text-xs font-semibold text-zinc-600 dark:text-white/60">
          Wysyłane obrazy są zmniejszane do ok. 1024 px, żeby było szybciej i taniej.
        </div>
      </div>
    </AppShell>
  );
}
