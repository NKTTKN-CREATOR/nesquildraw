import { services } from "./catalog";
import { parseWebBrief } from "./web-brief";

type Chat = { id: number; type: string };
type Reference = { type: "photo" | "document"; fileId: string };
type Step = "name" | "telegram" | "description" | "references";

export type TelegramUpdate = {
  update_id?: number;
  message?: {
    chat: Chat;
    text?: string;
    photo?: { file_id: string }[];
    document?: { file_id: string };
    media_group_id?: string;
  };
  callback_query?: { id: string; data?: string; message?: { chat: Chat } };
};

export type Draft = {
  orderId?: string;
  service: string;
  step: Step;
  name?: string;
  telegram?: string;
  description?: string;
  references: Reference[];
  lastMediaGroupId?: string;
  links?: string[];
  summarySent?: boolean;
  deliveredReferences?: number;
};

export type Conversation = {
  draft?: Draft;
  recentUpdates: number[];
  expiresAt: number;
};
export type TelegramConfig = { token: string; adminId: string; claim?: (id:string, chat:number)=>Promise<(Pick<Draft,"service"|"name"|"telegram"|"description"|"links">)|"delivered"|null>; delivered?: (id:string)=>Promise<void>; record?: (id: string, chatId: number, draft: Draft) => Promise<void> };
export type SaveConversation = (state: Conversation) => Promise<void>;

const draftLifetime = 24 * 60 * 60 * 1000;
const referenceLimit = 10;
const usernamePattern = /^@?[A-Za-z0-9_]{3,32}$/;
const cabinetApp = { url: "https://nesquik-draw-bot.nik08pripisnov.workers.dev/app" };
const cabinetButton = { text: "🎨 Личный кабинет", web_app: cabinetApp };
const ordersButton = { text: "📦 Мои заказы", web_app: cabinetApp };
const prompts: Record<Step, string> = {
  name: "Как вас зовут?",
  telegram: "Отправьте ваш Telegram username, например @username.",
  description: "Опишите, что нужно нарисовать: сюжет, настроение, формат и пожелания.",
  references: "Пришлите фото или файлы с референсами. Когда всё будет готово, отправьте /skip, чтобы передать заявку художнику.",
};

export function privateChatId(update: TelegramUpdate) {
  const chat = update.message?.chat ?? update.callback_query?.message?.chat;
  return chat?.type === "private" && Number.isSafeInteger(chat.id) && chat.id > 0 ? chat.id : undefined;
}

export function newConversation(): Conversation {
  return { recentUpdates: [], expiresAt: Date.now() + draftLifetime };
}

class TelegramError extends Error {
  constructor(readonly status: number, readonly code?: number, readonly expiredCallback = false) {
    super("Telegram API rejected the request");
  }
}

async function telegram(token: string, method: string, body: Record<string, unknown>) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  const data = await response.json() as { ok?: boolean; error_code?: number; description?: string };
  if (!response.ok || !data.ok) {
    const expiredCallback = method === "answerCallbackQuery" &&
      /(?:query is too old|query ID is invalid)/i.test(data.description ?? "");
    throw new TelegramError(response.status, data.error_code, expiredCallback);
  }
}

export async function processTelegramUpdate(
  config: TelegramConfig,
  update: TelegramUpdate,
  current: Conversation,
  save: SaveConversation,
) {
  const chatId = privateChatId(update);
  if (!chatId) return;
  const state = structuredClone(current);
  const updateId = update.update_id;
  if (typeof updateId === "number" && state.recentUpdates.includes(updateId)) return;

  const reply = (text: string) => telegram(config.token, "sendMessage", { chat_id: chatId, text });
  const finishUpdate = async () => {
    if (typeof updateId === "number") state.recentUpdates = [...state.recentUpdates.slice(-63), updateId];
    state.expiresAt = Date.now() + draftLifetime;
    await save(state);
  };
  const step = async (draft: Draft, message = prompts[draft.step]) => {
    await reply(message);
    state.draft = draft;
    await finishUpdate();
  };
  const remind = async (text: string) => {
    await reply(text);
    await finishUpdate();
  };

  const callback = update.callback_query;
  if (callback) {
    const service = services.find(({ id }) => callback.data === `service:${id}`);
    try {
      await telegram(config.token, "answerCallbackQuery", {
        callback_query_id: callback.id,
        ...(service ? {} : { text: "Этот пункт больше недоступен. Откройте /start." }),
      });
    } catch (error) {
      if (!(error instanceof TelegramError) || !error.expiredCallback) throw error;
    }
    if (state.draft) {
      await remind(`У вас уже есть черновик. ${prompts[state.draft.step]}\nДля нового заказа сначала отправьте /cancel.`);
    } else if (service) {
      await step({
        service: `${service.name} — от ${service.price} ₽`, step: "name", references: [],
      }, `Вы выбрали: ${service.name} — от ${service.price} ₽.\n\n${prompts.name}`);
    } else {
      await finishUpdate();
    }
    return;
  }

  const message = update.message;
  if (!message) return;
  const text = message.text?.trim() ?? "";
  const command = /^\/[a-z_]+(?:@[a-z0-9_]+)?(?=\s|$)/i.exec(text)?.[0].split("@")[0].toLowerCase();
  let draft = state.draft;
  const website = command === "/start" && /^\/start studio_([a-f0-9-]{36})$/.exec(text);
  if (website && config.claim) {
    if (draft && draft.orderId !== website[1]) return remind("У вас открыт другой заказ. Завершите его или отправьте /cancel и снова откройте ссылку.");
    const brief = await config.claim(website[1],chatId);
    if (!brief) return remind("Ссылка истекла или заказ уже привязан к другому аккаунту.");
    if (brief === "delivered") { state.draft = undefined; return remind("Этот заказ уже передан художнику."); }
    if (!draft) {
      draft = { ...brief, orderId:website[1], step:"references", references:[] };
      state.draft = draft;
      await save(state);
    }
  }
  if (command === "/cabinet") {
    await telegram(config.token, "sendMessage", { chat_id: chatId, text: "Ваш личный кабинет", reply_markup: { inline_keyboard: [[cabinetButton]] } });
    return finishUpdate();
  }

  if (!website && (command === "/start" || command === "/order")) {
    if (draft) {
      await telegram(config.token, "sendMessage", {
        chat_id: chatId, text: `Продолжим заявку. ${prompts[draft.step]}\nДля новой заявки сначала отправьте /cancel.`,
        reply_markup: { inline_keyboard: [[cabinetButton]] },
      });
      return finishUpdate();
    }
    await telegram(config.token, "sendMessage", {
      chat_id: chatId,
      text: "Откройте личный кабинет или выберите услугу, чтобы заказать рисунок. Помощь — /help.",
      reply_markup: { inline_keyboard: [[cabinetButton], ...services.map(({ id, name, price }) => [
        { text: `${name} — от ${price} ₽`, callback_data: `service:${id}` },
      ]), [ordersButton]] },
    });
    return finishUpdate();
  }
  if (command === "/cancel") {
    if (!draft) return remind("Активной заявки нет. Чтобы начать заказ, нажмите /start.");
    if (draft.summarySent || draft.orderId) return remind("Отправка уже началась. Чтобы завершить её, отправьте /skip.");
    await reply("Черновик отменён. Чтобы начать новый заказ, нажмите /start.");
    state.draft = undefined;
    return finishUpdate();
  }
  if (command === "/brief") {
    if (draft) return remind(`У вас уже есть черновик. ${prompts[draft.step]}\nЧтобы заменить его брифом с сайта, сначала отправьте /cancel.`);
    const brief = parseWebBrief(text);
    if (!brief) return remind("Не удалось прочитать бриф. Скопируйте его с сайта целиком или начните заказ через /start.");
    return step({ ...brief, step: "references", references: [] }, `Бриф принят. ${prompts.references}`);
  }
  if (command === "/help") {
    return remind((draft ? prompts[draft.step] : "Чтобы начать заказ, нажмите /start или пришлите бриф с сайта.") + "\nМои заказы — /cabinet" + (String(chatId) === config.adminId ? "\nУправление заказами — /admin" : ""));
  }
  if (command === "/skip" || website) {
    if (!draft) return remind("Нет черновика для отправки. Нажмите /start или пришлите бриф с сайта.");
    if (draft.step !== "references") return remind(`Сначала нужно закончить этот шаг. ${prompts[draft.step]}`);
    if (config.record) {
      if (!draft.orderId) {
        draft.orderId = crypto.randomUUID();
        await save(state);
      }
      await config.record(draft.orderId, chatId, draft);
    }
    await deliverOrder(config, chatId, draft, () => save(state));
    if (draft.links && draft.orderId) await config.delivered?.(draft.orderId);
    state.draft = undefined;
    await finishUpdate();
    await reply("Заявка отправлена художнику. Скоро с вами свяжутся в Telegram.");
    return;
  }
  if (command) return remind(draft ? prompts[draft.step] : "Чтобы начать заказ, нажмите /start. Для помощи отправьте /help.");
  if (!draft) return remind("Чтобы начать заказ, нажмите /start или пришлите бриф с сайта.");

  switch (draft.step) {
    case "name":
      if (!text || text.length > 80 || /[\r\n]/.test(text)) return remind("Укажите имя одним сообщением, до 80 символов.");
      return step({ ...draft, name: text, step: "telegram" });
    case "telegram":
      if (!usernamePattern.test(text)) return remind("Введите Telegram username в формате @username.");
      return step({ ...draft, telegram: text.startsWith("@") ? text : `@${text}`, step: "description" });
    case "description":
      if (!text || text.length > 1600) return remind("Опишите заказ одним текстовым сообщением, до 1600 символов.");
      return step({ ...draft, description: text, step: "references" });
    case "references": {
      if (draft.summarySent || draft.orderId) return remind("Отправка уже началась. Чтобы завершить её, отправьте /skip.");
      const photo = message.photo?.at(-1)?.file_id;
      const document = message.document?.file_id;
      const reference: Reference | undefined = photo ? { type: "photo", fileId: photo }
        : document ? { type: "document", fileId: document } : undefined;
      if (!reference) return remind(prompts.references);
      if (draft.references.some(({ fileId }) => fileId === reference.fileId)) return finishUpdate();
      if (draft.references.length >= referenceLimit) return remind("Достигнут лимит в 10 референсов. Отправьте /skip, чтобы передать заявку.");
      const updated = { ...draft, references: [...draft.references, reference], lastMediaGroupId: message.media_group_id };
      if (message.media_group_id && message.media_group_id === draft.lastMediaGroupId) {
        state.draft = updated;
        return finishUpdate();
      }
      return step(updated, "Референс добавлен. Можно отправить ещё один или завершить заявку командой /skip.");
    }
  }
}

async function deliverOrder(config: TelegramConfig, chatId: number, draft: Draft, saveProgress: () => Promise<void>) {
  if (!draft.summarySent) {
    const text = [
      "Новая заявка на рисунок",
      ...(draft.orderId ? [`Заказ № ${draft.orderId}`] : []),
      `Услуга: ${draft.service}`,
      `Имя: ${draft.name}`,
      `Telegram: ${draft.telegram}`,
      `Описание: ${draft.description}`,
      `Референсов: ${draft.references.length + (draft.links?.length ?? 0)}`,
      ...(draft.links ?? []),
      `Клиентский chat ID: ${chatId}`,
    ].join("\n");
    await telegram(config.token, "sendMessage", { chat_id: config.adminId, text });
    draft.summarySent = true;
    await saveProgress();
  }
  for (const reference of draft.references.slice(draft.deliveredReferences ?? 0)) {
    await telegram(config.token, reference.type === "photo" ? "sendPhoto" : "sendDocument", {
      chat_id: config.adminId, [reference.type]: reference.fileId,
    });
    draft.deliveredReferences = (draft.deliveredReferences ?? 0) + 1;
    await saveProgress();
  }
}
