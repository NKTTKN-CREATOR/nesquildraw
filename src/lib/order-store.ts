import type { Draft } from "./telegram-conversation";

type Bound = {
  bind(...values: (string | number | null)[]): Bound;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
};
export type OrderDatabase = { prepare(query: string): Bound; batch(statements: Bound[]): Promise<unknown> };

export async function recordOrder(db: OrderDatabase, id: string, chatId: number, draft: Draft) {
  const owner = String(chatId);
  const statement = (sql: string, ...args: (string | null)[]) => db.prepare(sql).bind(...args);
  await db.batch([
    statement("INSERT INTO users(id) VALUES (?) ON CONFLICT(id) DO NOTHING", owner),
    statement(`INSERT INTO orders(id,user_id,title,description,contact_name,contact_handle)
      VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`, id, owner, draft.service, draft.description ?? "", draft.name ?? null, draft.telegram ?? null),
    statement(`INSERT INTO order_history(order_id,event_key,new_status) VALUES(?,'created','pending')
      ON CONFLICT(order_id,event_key) DO NOTHING`, id),
    ...draft.references.map(ref => statement(`INSERT INTO order_files(order_id,role,kind,telegram_file)
      VALUES(?,'reference',?,?) ON CONFLICT(order_id,role,telegram_file) DO NOTHING`, id, ref.type, ref.fileId))
  ]);
}
