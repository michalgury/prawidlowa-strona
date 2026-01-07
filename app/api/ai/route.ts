import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export const runtime = "nodejs";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

type ClientMsg = { role: "user" | "assistant"; text: string };

const MAX_IMAGES = 3;
// ograniczenie na dataURL (żeby nie pchać ogromnych plików base64)
const MAX_IMAGE_DATAURL_CHARS = 3_500_000;

function clampText(s: unknown, max = 4000) {
  const t = String(s ?? "");
  return t.length > max ? t.slice(0, max) : t;
}

function normalizeImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => (typeof x === "string" ? x : ""))
    .filter((x) => x.startsWith("data:image/"))
    .filter((x) => x.length <= MAX_IMAGE_DATAURL_CHARS)
    .slice(0, MAX_IMAGES);
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "Brak OPENAI_API_KEY w .env.local" }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const messages = (Array.isArray(body?.messages) ? body.messages : []) as ClientMsg[];
    const images = normalizeImages(body?.images);

    const safeMsgs = messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant"))
      .slice(-12)
      .map((m) => ({ role: m.role, text: clampText(m.text, 2000) }));

    // Budujemy input do Responses API:
    // - wcześniejsze wiadomości jako tekst
    // - ostatnia wiadomość usera + opcjonalnie obrazy jako input_image
    const input: any[] = [
      {
        role: "developer",
        content:
          "Jesteś Asystentem AI w aplikacji SubManager. Odpowiadasz po polsku. " +
          "Jeśli użytkownik dodał obrazy, analizujesz je i odpowiadasz rzeczowo. " +
          "Jeśli nie masz danych, powiedz wprost, czego brakuje.",
      },
    ];

    for (let i = 0; i < safeMsgs.length; i++) {
      const m = safeMsgs[i];
      const isLastUser = i === safeMsgs.length - 1 && m.role === "user";

      if (isLastUser) {
        input.push({
          role: "user",
          content: [
            { type: "input_text", text: m.text },
            ...images.map((dataUrl) => ({
              type: "input_image",
              image_url: dataUrl,
              detail: "low",
            })),
          ],
        });
      } else {
        input.push({ role: m.role, content: m.text });
      }
    }

    const resp = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5",
      reasoning: { effort: "low" },
      input,
    });

    return NextResponse.json({ text: resp.output_text });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Błąd AI." }, { status: 500 });
  }
}
