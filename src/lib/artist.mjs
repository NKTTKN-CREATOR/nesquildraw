const labels = ["Ожидает подтверждения","Подтверждён","В работе","На проверке","Требуются изменения","Завершён","Отменён"];
const statuses = ["pending","confirmed","working","review","revisions","finished","cancelled"];
const help = "Управление заказами\n/orders — последние заказы\n/active — активные\n/info номер — карточка и история\n/status номер цифра комментарий — сменить статус\n"+labels.map((v,i)=>(i+1)+" — "+v).join("\n")+"\n/comment номер текст\n/price номер сумма\nДля превью отправьте фото с подписью /preview номер.";
export async function artist(update,env) {
  const msg = update.message;
  if (!msg || msg.chat?.type!=="private" || String(msg.chat.id)!==String(env.TELEGRAM_ADMIN_ID) || msg.from?.id!==msg.chat.id) return false;
  const input = (msg.text??msg.caption??"").trim();
  const match = /^\/(admin|orders|active|info|status|comment|price|preview)(?:@nesquildrawbot)?(?:\s+([\s\S]+))?$/i.exec(input);
  if (!match) return false;
  const cmd = match[1].toLowerCase();
  const args = (match[2]??"").split(/\s+/);
  const db = (sql,...args) => env.ORDERS_DB.prepare(sql).bind(...args);
  async function send(chat,text) {
    const r = await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text:text.slice(0,4000)})});
    if (!r.ok) throw new Error("Telegram delivery failed");
  }
  const reply = async text => {await send(msg.chat.id,text); return true};
  if (cmd==="admin") return reply(help);
  if (cmd==="orders" || cmd==="active") {
    const offset = Number(args[0]||0);
    if (!Number.isSafeInteger(offset)||offset<0) return reply(help);
    const {results} = await db("SELECT id,title,status FROM orders "+(cmd==="active"?"WHERE status NOT IN ('finished','cancelled') ":"")+"ORDER BY rowid DESC LIMIT 11 OFFSET ?",offset).all();
    return reply(results.slice(0,10).map(o=>o.title+" · "+labels[statuses.indexOf(o.status)]+"\n/info "+o.id).join("\n\n")+(results.length>10?"\nДальше: /"+cmd+" "+(offset+10):"")||"Заказов пока нет.");
  }
  const id = args.shift();
  const order = await db("SELECT o.*,u.notify FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=?",id).first();
  if (!order) return reply("Заказ не найден. Откройте /orders.");
  if (cmd==="info") {
    const history = await db("SELECT new_status,comment FROM order_history WHERE order_id=? ORDER BY id DESC LIMIT 12",id).all();
    return reply([order.title,order.description,order.contact_name,order.contact_handle,"ID клиента "+order.user_id,order.price===null?"Цена согласуется":order.price+" ₽",...history.results.map(h=>[labels[statuses.indexOf(h.new_status)],h.comment].filter(Boolean).join(" · "))].join("\n"));
  }
  const event = String(update.update_id);
  if (await db("SELECT id FROM order_history WHERE order_id=? AND event_key=?",id,event).first()) return true;
  const status = cmd==="status"?statuses[Number(args.shift())-1]:null;
  const note = args.join(" ").trim();
  const photo = msg.photo?.at(-1)?.file_id;
  if ((cmd==="status"&&(!status||(status==="revisions"&&!note)))||(cmd==="preview"&&!photo)||(cmd==="price"&&!/^\d{1,8}$/.test(note))||(cmd==="comment"&&!note)||note.length>1600) return reply(help);
  const text = cmd==="price"?"Стоимость: "+note+" ₽":cmd==="preview"?"Художник добавил превью":cmd==="status"?[labels[statuses.indexOf(status)],note].filter(Boolean).join(" · "):note;
  const batch = [
    db("INSERT INTO order_history(order_id,event_key,old_status,new_status,comment) VALUES(?,?,?,?,?)",id,event,order.status,status,cmd==="status"?note:text),
    db("UPDATE orders SET status=coalesce(?,status),price=coalesce(?,price),updated_at=CURRENT_TIMESTAMP WHERE id=?",status,cmd==="price"?Number(note):null,id),
    db("INSERT INTO notifications(user_id,event_id,message) SELECT ?,id,? FROM order_history WHERE order_id=? AND event_key=?",order.user_id,text,id,event)
  ];
  if (cmd==="preview") batch.push(db("INSERT OR IGNORE INTO order_files(order_id,role,kind,telegram_file) VALUES(?,'preview','photo',?)",id,photo));
  await env.ORDERS_DB.batch(batch);
  if (order.notify) {
    try { await send(order.user_id,order.title+"\n"+text); }
    catch { return reply("Обновление сохранено в кабинете. Сообщение клиенту доставить не удалось."); }
  }
  return reply("Заказ обновлён.");
}
