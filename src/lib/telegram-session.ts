import { newConversation, processTelegramUpdate, type Conversation, type TelegramUpdate } from "./telegram-conversation";

type SessionStorage = {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: Conversation): Promise<void>;
  delete(key: string): Promise<boolean>;
  setAlarm(time: number): Promise<void>;
};

import { parseWebBrief } from "./web-brief";
import { recordOrder, type OrderDatabase } from "./order-store";

type TelegramEnv = { TELEGRAM_BOT_TOKEN: string; TELEGRAM_ADMIN_ID: string; ORDERS_DB: OrderDatabase };
const stateKey = "conversation";

export class TelegramSession {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly context: { storage: SessionStorage }, private readonly env: TelegramEnv) {}

  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  fetch(request: Request): Promise<Response> {
    return this.serialize(async () => {
      const { storage } = this.context;
      if (request.method !== "POST" || new URL(request.url).pathname !== "/update") {
        return new Response(null, { status: 404 });
      }
      const config = { token: this.env.TELEGRAM_BOT_TOKEN, adminId: this.env.TELEGRAM_ADMIN_ID,
        claim: async (id: string, chat: number) => {
          const db = this.env.ORDERS_DB;
          const owner = String(chat);
          const row = await db.prepare("UPDATE studio_drafts SET owner=? WHERE id=? AND (owner=? OR (owner IS NULL AND created>=unixepoch()-86400)) RETURNING brief").bind(owner,id,owner).first<{brief:string}>();
          const brief = row && parseWebBrief(row.brief);
          if (!brief) return null;
          const existing = await db.prepare("SELECT id FROM order_history WHERE order_id=? AND event_key='website-delivered'").bind(id).first();
          if (existing) return "delivered" as const;
          const files = await db.prepare("SELECT id FROM studio_images WHERE draft=? ORDER BY rowid").bind(id).all<{id:string}>();
          return { ...brief, links: files.results.map(file => "https://nesquikdraw.nik08pripisnov.workers.dev/api/studio/images/"+file.id) };
        },
        delivered: async (id: string) => {
          await this.env.ORDERS_DB.batch([this.env.ORDERS_DB.prepare("INSERT OR IGNORE INTO order_history(order_id,event_key,comment) VALUES(?,'website-delivered','Заказ передан из студии')").bind(id)]);
        },
        record: recordOrder.bind(null, this.env.ORDERS_DB) };
      if (!config.token || !config.adminId) return new Response(null, { status: 503 });

      try {
        const update = await request.json() as TelegramUpdate;
        const saved = await storage.get<Conversation>(stateKey);
        const state = saved && saved.expiresAt > Date.now() ? saved : newConversation();
        await processTelegramUpdate(config, update, state, async (next) => {
          await storage.setAlarm(next.expiresAt);
          await storage.put(stateKey, next);
        });
        return new Response(null, { status: 204 });
      } catch {
        console.error("Telegram session processing failed");
        return new Response(null, { status: 502 });
      }
    });
  }

  alarm(): Promise<void> {
    return this.serialize(async () => {
      const { storage } = this.context;
      const saved = await storage.get<Conversation>(stateKey);
      if (!saved) return;
      if (saved.expiresAt <= Date.now()) {
        await storage.delete(stateKey);
      } else {
        await storage.setAlarm(saved.expiresAt);
      }
    });
  }
}
