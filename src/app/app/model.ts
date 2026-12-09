export const statuses = {
  pending: "Ожидает подтверждения", confirmed: "Подтверждён", working: "В работе",
  review: "На проверке", revisions: "Требуются изменения", finished: "Завершён", cancelled: "Отменён"
} as const;
export type Order = {
  id: string; title: string; status: keyof typeof statuses; price: number | null;
  createdAt: string; updatedAt: string; preview?: string;
};
export type Detail = Order & {
  description: string;
  files: { id: string; name: string; url: string; image: boolean }[];
  history: { id: string; date: string; status?: Order["status"]; comment?: string }[];
};
export type Summary = {
  user: { id: string; name: string; username?: string; joined?: string; notify: boolean };
  counts: { all: number; active: number; finished: number };
  active: Order | null; latest: Order | null;
  notifications: { id: string; text: string; read: boolean }[];
};
export const bot = "https://t.me/nesquildrawbot";
export const date = (value: string) => new Date(value).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" });
export const price = (value: number | null) => value === null ? "Стоимость согласуется" : value.toLocaleString("ru-RU") + " ₽";
export async function api<T>(path: string, method = "GET", data?: object): Promise<T> {
  const response = await fetch("/api/cabinet/" + path, { method, cache: "no-store",
    credentials: "same-origin", headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined });
  if (!response.ok) throw new Error("Запрос не выполнен");
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
