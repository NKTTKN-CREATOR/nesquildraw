"use client";
import Script from "next/script";
import { useEffect, useState } from "react";
import { House, Images, UserRound, MessageCircle, RefreshCw } from "lucide-react";
import { api, bot, date, type Summary } from "./model";
import { Orders, OrderDetail, OrderCard, type Filter } from "./Orders";

type WebApp = { initData: string; ready(): void; expand(): void;
  BackButton: { show(): void; hide(): void; onClick(f: () => void): void; offClick(f: () => void): void } };
const telegram = () => (window as Window & { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;
const tabs = [
  { title: "Главная", icon: House }, { title: "Мои заказы", icon: Images },
  { title: "Профиль", icon: UserRound }, { title: "Поддержка", icon: MessageCircle }
];

export default function Cabinet() {
  const [sdk, ready] = useState<"loading" | "ready" | "error">("loading");
  const [phase, change] = useState<"loading" | "outside" | "ready" | "error">("loading");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [refresh, reload] = useState(0);
  const [tab, go] = useState(0);
  const [id, open] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [saving, busy] = useState(false);
  const [notice, notify] = useState("");

  useEffect(() => {
    if (sdk !== "ready") return;
    const app = telegram();
    app?.ready(); app?.expand();
    if (!app?.initData) { change("outside"); return; }
    let active = true;
    change("loading");
    api("session", "POST", { initData: app.initData }).then(() => api<Summary>("me"))
      .then(s => { if (active) { setSummary(s); change("ready"); } })
      .catch(() => { if (active) change("error"); });
    return () => { active = false; };
  }, [sdk, refresh]);
  useEffect(() => {
    const back = sdk === "ready" && telegram()?.BackButton;
    if (!back || (!id && tab === 0)) return;
    const action = () => { if (id) open(null); else go(0); };
    back.show(); back.onClick(action);
    return () => { back.offClick(action); back.hide(); };
  }, [id, tab, sdk]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, id]);

  async function mutate(path: string, value: object) {
    busy(true); notify("");
    try { await api(path, "POST", value); setSummary(await api<Summary>("me")); }
    catch { notify("Не удалось обновить данные. Попробуйте ещё раз."); }
    finally { busy(false); }
  }
  return <div className="nd"><Script src="https://telegram.org/js/telegram-web-app.js" onReady={() => ready("ready")} onError={() => ready("error")}/>
    <header><span>NESQUIL DRAW</span>{phase === "ready" && <button aria-label="Обновить данные" onClick={() => reload(refresh + 1)}><RefreshCw size={18}/></button>}</header>
    <main key={id ?? tab}>
    {sdk === "error" || phase === "error" ? <><h1>Кабинет временно недоступен</h1><p>Попробуйте обновить данные или вернуться к заказу в боте.</p>
    <button className="nd-action" onClick={() => sdk === "error" ? window.location.reload() : reload(refresh + 1)}>Попробовать снова</button> <a href={bot}>Открыть бот ↗</a></>
    : phase === "outside" ? <><small>Личный кабинет</small><h1>Ваши рисунки</h1><p>Откройте кабинет через Telegram, чтобы посмотреть свои заказы и комментарии художника.</p><a className="nd-action" href={bot}>Открыть Telegram ↗</a></>
    : phase === "loading" || !summary ? <div className="nd-skeleton" role="status">Открываем кабинет…</div>
    : id ? <><button className="nd-back" onClick={() => open(null)}>← Назад</button><OrderDetail id={id}/></>
    : tab === 0 ? <><small>Личный кабинет</small><h1>Здравствуйте,<br/>{summary.user.name}</h1>
    <div className="nd-counts">{[[summary.counts.all,"Всего"],[summary.counts.active,"Активных"],[summary.counts.finished,"Завершено"]].map(([n,label]) => <div key={label}><strong>{n}</strong><small>{label}</small></div>)}</div>
    {summary.active && <><h2>Текущий заказ</h2><OrderCard order={summary.active} open={open}/><button className="nd-back" onClick={() => {setFilter("active"); go(1);}}>Все активные заказы →</button></>}
    {summary.latest && summary.latest.id !== summary.active?.id && <><h2>Последнее обновление</h2><OrderCard order={summary.latest} open={open}/></>}
    {!summary.counts.all && <div className="nd-card"><h2>У вас пока нет заказов</h2><p>Опишите идею в боте. Здесь появятся заказ и первые эскизы.</p><a className="nd-action" href={bot}>Заказать рисунок ↗</a></div>}
    {!!summary.notifications.length && <><h2>Уведомления</h2>{summary.notifications.map(n => <div className="nd-card" key={n.id}><p>{n.text}</p>{!n.read && <button disabled={saving} onClick={() => mutate("notifications/" + encodeURIComponent(n.id) + "/read", {})}>Отметить прочитанным</button>}</div>)}</>}</>
    : tab === 1 ? <Orders key={filter} filter={filter} setFilter={setFilter} open={open}/>
    : tab === 2 ? <><h1>Профиль</h1><div className="nd-card"><h2>{summary.user.name}</h2>{summary.user.username && <p>@{summary.user.username}</p>}
    <small>Telegram ID · {summary.user.id}</small>{summary.user.joined && <p>С нами с {date(summary.user.joined)}</p>}
    <p>Всего заказов — {summary.counts.all}. Завершено — {summary.counts.finished}.</p></div>
    <label className="nd-card nd-setting"><span>Уведомления в Telegram</span><input type="checkbox" checked={summary.user.notify} disabled={saving} onChange={e => mutate("preferences", { notify: e.target.checked })}/></label></>
    : <><h1>Поддержка</h1><div className="nd-card"><h2>Вопрос по рисунку?</h2><p>Номер и подробности заявки вы найдёте в разделе «Мои заказы». Для помощи с оформлением откройте бота и отправьте /help.</p><a className="nd-action" href={bot}>Перейти в бот ↗</a></div></>}
    {notice && <p role="alert">{notice}</p>}</main>
    {phase === "ready" && <nav aria-label="Разделы кабинета">{tabs.map(({ title, icon: Icon }, i) => <button key={title} aria-current={tab === i ? "page" : undefined} onClick={() => { open(null); go(i); notify(""); }}><Icon size={20}/>{title}</button>)}</nav>}</div>;
}
