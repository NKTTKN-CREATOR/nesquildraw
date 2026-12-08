import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { services } from "@/lib/bot";
import { parseWebBrief } from "@/lib/web-brief";

type TelegramUpdate = {
  message?: { chat?: { id?: number; type?: string }; text?: string; from?: { username?: string; first_name?: string }; photo?: Array<{ file_id: string }>; document?: { file_id: string } };
  callback_query?: { id: string; data?: string; message?: { chat?: { id?: number } } };
};

type Session = { service: string; step: "name" | "telegram" | "description" | "references"; name?: string; telegram?: string; description?: string; references: Array<{ type: "photo" | "document"; file_id: string }> };
const sessions = new Map<number, Session>();

async function telegram(token: string, method: string, body: Record<string, unknown>) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await response.json() as { ok?: boolean; description?: string };
  if (!response.ok || !data.ok) throw new Error(data.description ?? `Telegram ${method} failed`);
}

async function handleTelegramUpdate(token: string, update: TelegramUpdate, adminId: string) {
  const message = update.message;
  const chatId = message?.chat?.id;
  if (chatId && message.text === "/start") {
    sessions.delete(chatId);
    const inline_keyboard = services.map(([id, label], index) => {
      const button = { text: label, callback_data: `service:${id}` };
      return index % 2 === 1 ? [button] : [button];
    });
    await telegram(token, "sendMessage", {
      chat_id: chatId,
      text: "Привет! Я помогу оформить заказ рисунка у «Несквик рисует». Выберите услугу:",
      reply_markup: { inline_keyboard }
    });
    return;
  }
  if (chatId && message?.text === "/cancel") {
    sessions.delete(chatId);
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Заявка отменена. Для новой заявки используйте /start." });
    return;
  }
  if (chatId && message?.chat?.type === "private" && /^\/brief(?:\r?\n|$)/.test(message.text ?? "")) {
    const brief = parseWebBrief(message.text ?? "");
    if (!brief) {
      await telegram(token, "sendMessage", { chat_id: chatId, text: "Не удалось прочитать бриф. Скопируйте его с сайта целиком или оформите заявку через /start." });
      return;
    }
    sessions.set(chatId, { ...brief, step: "references", references: [] });
    await telegram(token, "sendMessage", {
      chat_id: chatId,
      text: "Бриф принят. Пришлите референсы фотографиями или файлами, затем отправьте /skip для подтверждения. Без референсов можно сразу отправить /skip."
    });
    return;
  }
  const callback = update.callback_query;
  if (callback?.id && callback.message?.chat?.id && callback.data?.startsWith("service:")) {
    const id = callback.data.slice("service:".length);
    const service = services.find(([serviceId]) => serviceId === id);
    await telegram(token, "answerCallbackQuery", { callback_query_id: callback.id });
    if (service) {
      sessions.set(callback.message.chat.id, { service: service[1], step: "name", references: [] });
      await telegram(token, "sendMessage", { chat_id: callback.message.chat.id, text: `Вы выбрали: ${service[1]}\n\nКак вас зовут?` });
    }
    return;
  }
  if (!chatId) return;
  const session = sessions.get(chatId);
  if (!session) {
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Чтобы начать заявку, используйте /start." });
    return;
  }
  if (message.text === "/skip" && session.step === "references") {
    await finishOrder(token, chatId, session, adminId);
    sessions.delete(chatId);
    return;
  }
  if (session.step === "name" && message.text) {
    session.name = message.text.trim(); session.step = "telegram";
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Отправьте ваш Telegram username, например @username." });
  } else if (session.step === "telegram" && message.text) {
    const handle = message.text.trim();
    if (!/^@?[A-Za-z0-9_]{3,32}$/.test(handle)) {
      await telegram(token, "sendMessage", { chat_id: chatId, text: "Не похоже на username Telegram. Введите в формате @username." });
      return;
    }
    session.telegram = handle.startsWith("@") ? handle : `@${handle}`; session.step = "description";
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Опишите, что нужно нарисовать: сюжет, настроение, формат и пожелания." });
  } else if (session.step === "description" && message.text) {
    session.description = message.text.trim(); session.step = "references";
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Пришлите референсы фотографиями или файлами. Если референсов нет, отправьте /skip." });
  } else if (session.step === "references" && (message.photo?.length || message.document?.file_id)) {
    if (message.photo?.length) session.references.push({ type: "photo", file_id: message.photo[message.photo.length - 1].file_id });
    if (message.document?.file_id) session.references.push({ type: "document", file_id: message.document.file_id });
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Референс добавлен. Отправьте ещё или /skip для отправки заявки." });
  } else {
    await telegram(token, "sendMessage", { chat_id: chatId, text: "Пожалуйста, ответьте на текущий вопрос или используйте /cancel." });
  }
}

async function finishOrder(token: string, chatId: number, session: Session, adminId: string) {
  const text = ["Новая заявка на рисунок", `Услуга: ${session.service}`, `Имя: ${session.name ?? "—"}`, `Telegram: ${session.telegram ?? "—"}`, `Описание: ${session.description ?? "—"}`, `Референсов: ${session.references.length}`, `Клиентский chat ID: ${chatId}`].join("\n");
  await telegram(token, "sendMessage", { chat_id: adminId, text });
  for (const reference of session.references) {
    await telegram(token, reference.type === "photo" ? "sendPhoto" : "sendDocument", { chat_id: adminId, [reference.type]: reference.file_id });
  }
  await telegram(token, "sendMessage", { chat_id: chatId, text: "Заявка отправлена! Я передал детали художнику, скоро с вами свяжутся." });
}

export async function POST(request: NextRequest) {
  let bindings: Record<string, string | undefined> = {};
  try {
    const { env } = await getCloudflareContext({ async: true });
    bindings = env as unknown as Record<string, string | undefined>;
  } catch (error) {
    console.error("Cloudflare context error", error instanceof Error ? error.message : "unknown");
  }
  const token = bindings.TELEGRAM_BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN;
  const webhookSecret = bindings.TELEGRAM_WEBHOOK_SECRET ?? process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !webhookSecret) {
    return NextResponse.json({ error: "Telegram environment is not configured" }, { status: 500 });
  }
  if (request.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const adminId = bindings.TELEGRAM_ADMIN_ID ?? process.env.TELEGRAM_ADMIN_ID;
    if (!adminId) return NextResponse.json({ error: "Telegram admin is not configured" }, { status: 500 });
    await handleTelegramUpdate(token, await request.json() as TelegramUpdate, adminId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}

export async function GET() {
  let bindings: Record<string, string | undefined> = {};
  try {
    const { env } = await getCloudflareContext({ async: true });
    bindings = env as unknown as Record<string, string | undefined>;
  } catch (error) {
    console.error("Cloudflare context error", error instanceof Error ? error.message : "unknown");
  }
  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    hasToken: Boolean(bindings.TELEGRAM_BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN),
    hasWebhookSecret: Boolean(bindings.TELEGRAM_WEBHOOK_SECRET ?? process.env.TELEGRAM_WEBHOOK_SECRET)
  });
}
