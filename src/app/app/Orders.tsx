"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Frame } from "lucide-react";
import { api, bot, date, price, statuses, type Order, type Detail } from "./model";

export function OrderCard({ order, open }: { order: Order; open: (id: string) => void }) {
  return <button className="nd-card nd-order" onClick={() => open(order.id)}>
    {order.preview ? <img alt="" src={order.preview} loading="lazy"/> : <Frame aria-hidden="true"/>}
    <span><small>Заказ № {order.id} · {date(order.createdAt)}</small><strong>{order.title}</strong>
    <span>{statuses[order.status]} · {price(order.price)}</span>
    <small>Обновлён {date(order.updatedAt)}</small></span><ArrowUpRight size={18}/></button>;
}
export const filters = { all: "Все", active: "Активные", finished: "Завершённые", cancelled: "Отменённые" };
export type Filter = keyof typeof filters;

export function Orders({ filter, setFilter, open }: { filter: Filter; setFilter: (f: Filter) => void; open: (id: string) => void }) {
  const [rows, setRows] = useState<Order[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, busy] = useState(true);
  const [error, fail] = useState(false);
  const [query, request] = useState({ after: "", attempt: 0 });
  useEffect(() => {
    let active = true;
    busy(true); fail(false);
    api<{ items: Order[]; next: string | null }>("orders?" + new URLSearchParams({ filter, after: query.after }))
      .then(data => { if (active) { setRows(old => query.after ? [...old, ...data.items] : data.items); setCursor(data.next); } })
      .catch(() => { if (active) fail(true); }).finally(() => { if (active) busy(false); });
    return () => { active = false; };
  }, [filter, query]);
  return <><h1>Мои заказы</h1><div className="nd-filters">{(Object.keys(filters) as Filter[]).map(key =>
    <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>{filters[key]}</button>)}</div>
    {rows.map(o => <OrderCard key={o.id} order={o} open={open}/>)}
    {loading && <p role="status">Загружаем заказы…</p>}
    {error && <button className="nd-action" onClick={() => request({ ...query, attempt: query.attempt + 1 })}>Повторить загрузку</button>}
    {!loading && !error && !rows.length && <div className="nd-card"><h2>Заказов пока нет</h2><a href={bot}>Перейти к боту ↗</a></div>}
    {!loading && !error && cursor && <button className="nd-action" onClick={() => request({ after: cursor, attempt: 0 })}>Показать ещё</button>}</>;
}

export function OrderDetail({ id }: { id: string }) {
  const [order, set] = useState<Detail | null>(null);
  const [attempt, retry] = useState(0);
  const [error, fail] = useState(false);
  const [image, select] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    fail(false);
    api<Detail>("orders/" + encodeURIComponent(id)).then(o => { if (active) set(o); }).catch(() => { if (active) fail(true); });
    return () => { active = false; };
  }, [id, attempt]);
  if (error) return <p role="alert">Не удалось открыть заказ. <button onClick={() => retry(attempt + 1)}>Повторить</button></p>;
  if (!order) return <div className="nd-skeleton" role="status">Загружаем заказ…</div>;
  function enlarge(src: string) { select(src); dialog.current?.showModal(); }
  return <><small>Заказ № {id}</small><h1>{order.title}</h1>
    <div className="nd-card"><strong>{statuses[order.status]}</strong><p>{order.description}</p><p>{price(order.price)}</p>
    <small>Создан {date(order.createdAt)} · Обновлён {date(order.updatedAt)}</small></div>
    {order.preview && <><h2>Превью рисунка</h2><button onClick={() => enlarge(order.preview!)}><img alt="Увеличить превью рисунка" src={order.preview}/></button></>}
    {!!order.files.length && <><h2>Файлы заказа</h2><div className="nd-files">{order.files.map(f => f.image
      ? <button key={f.id} onClick={() => enlarge(f.url)}><img loading="lazy" src={f.url} alt={f.name}/></button>
      : <a key={f.id} href={f.url} download>{f.name}</a>)}</div></>}
    <h2>История заказа</h2><ol className="nd-history">{order.history.map(h => <li key={h.id}><small>{date(h.date)}</small>
    {h.status && <strong>{statuses[h.status]}</strong>}{h.comment && <p>{h.comment}</p>}</li>)}</ol>
    <a className="nd-action" href={bot}>Открыть чат с ботом ↗</a>
    <dialog ref={dialog} onClose={() => select("")}><button onClick={() => dialog.current?.close()}>Закрыть</button>{image && <img alt="Изображение заказа" src={image}/>}</dialog></>;
}
