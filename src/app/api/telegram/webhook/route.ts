import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { privateChatId, type TelegramUpdate } from "@/lib/telegram-conversation";

type SessionNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: string, init: RequestInit): Promise<Response> };
};

type TelegramBindings = {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_SESSIONS?: SessionNamespace;
};

async function telegramBindings(): Promise<TelegramBindings> {
  const { env } = await getCloudflareContext({ async: true });
  return env as TelegramBindings;
}

export async function POST(request: NextRequest) {
  try {
    const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, TELEGRAM_SESSIONS: sessions } =
      await telegramBindings();
    if (!token || !secret || !sessions) {
      return NextResponse.json({ error: "Telegram environment is not configured" }, { status: 503 });
    }
    if (request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const update = await request.json() as TelegramUpdate | null;
    if (!update || typeof update !== "object") {
      return NextResponse.json({ error: "Invalid update" }, { status: 400 });
    }
    const chatId = privateChatId(update);
    if (!chatId) return NextResponse.json({ ok: true });

    const session = sessions.get(sessions.idFromName(String(chatId)));
    const result = await session.fetch("https://telegram-session.internal/update", {
      method: "POST",
      body: JSON.stringify(update),
    });
    if (!result.ok) {
      return NextResponse.json({ error: "Webhook processing failed" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    console.error("Telegram webhook could not process the update");
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}

export async function GET() {
  const bindings = await telegramBindings().catch((): TelegramBindings => ({}));
  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    hasToken: Boolean(bindings.TELEGRAM_BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN),
    hasWebhookSecret: Boolean(bindings.TELEGRAM_WEBHOOK_SECRET ?? process.env.TELEGRAM_WEBHOOK_SECRET),
    hasSessionStorage: Boolean(bindings.TELEGRAM_SESSIONS),
  });
}
