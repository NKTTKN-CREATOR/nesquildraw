import { telegramIdentity, readSession, sessionCookie } from "./access.mjs";

const headers = { "cache-control":"private, no-store", "x-content-type-options":"nosniff" };
const json = (data, status = 200) => Response.json(data, { status, headers });
const missing = () => json({error:"Данные недоступны"},404);
const done = (extra = {}) => new Response(null,{status:204,headers:{...headers,...extra}});
const columns = `id,title,status,price,description,created_at||'Z' AS createdAt,updated_at||'Z' AS updatedAt,
 (SELECT '/api/cabinet/files/'||f.id FROM order_files f WHERE f.order_id=orders.id AND role='preview' AND kind='photo' ORDER BY f.id DESC LIMIT 1) AS preview`;
const active = "status NOT IN ('finished','cancelled')";
export async function cabinet(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.slice("/api/cabinet/".length);
  const post = request.method === "POST";
  if (post && (request.headers.get("origin") !== url.origin || !request.headers.get("content-type")?.startsWith("application/json"))) return json({},403);
  const query = (sql,...args) => env.ORDERS_DB.prepare(sql).bind(...args);
  if (post && path === "session") {
    const user = telegramIdentity((await request.json()).initData,env.TELEGRAM_BOT_TOKEN);
    if (!user) return json({},401);
    await query("INSERT INTO users(id) VALUES (?) ON CONFLICT(id) DO NOTHING",user.id).run();
    return done({"set-cookie":sessionCookie(user,env.TELEGRAM_WEBHOOK_SECRET)});
  }
  const user = readSession(request,env.TELEGRAM_WEBHOOK_SECRET);
  if (!user) return json({},401);
  const id = user.id;
  if (post && path === "preferences") {
    const {notify} = await request.json();
    if (typeof notify !== "boolean") return json({},400);
    await query("UPDATE users SET notify=? WHERE id=?",Number(notify),id).run();
    return done();
  }
  if (post && /^notifications\/\d+\/read$/.test(path)) {
    await query("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?",path.split("/")[1],id).run(); return done();
  }
  if (request.method !== "GET") return missing();
  const recent = (filter) => query("SELECT "+columns+" FROM orders WHERE user_id=? "+filter+" ORDER BY updated_at DESC,rowid DESC LIMIT 1",id);
  if (path === "me") {
    const [profile,counts,current,last,notes] = await env.ORDERS_DB.batch([
      query("SELECT notify,created_at||'Z' AS joined FROM users WHERE id=?",id),
      query("SELECT count(*) AS 'all',count(*) FILTER(WHERE "+active+") AS active,count(*) FILTER(WHERE status='finished') AS finished FROM orders WHERE user_id=?",id),
      recent("AND "+active),recent(""),query("SELECT id,message AS text,read_at IS NOT NULL AS read FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30",id)
    ]);
    return json({user:{id,name:user.name,username:user.username,...profile.results[0],notify:!!profile.results[0]?.notify},
      counts:counts.results[0],active:current.results[0]??null,latest:last.results[0]??null,notifications:notes.results});
  }
  if (path === "orders") {
    const filter = url.searchParams.get("filter")??"all";
    const after = url.searchParams.get("after")||"9007199254740991";
    if (!["all","active","finished","cancelled"].includes(filter)||!/^\d{1,16}$/.test(after)) return json({},400);
    const where = filter==="active" ? " AND "+active : filter==="all" ? "" : " AND status=?";
    const args = filter==="finished"||filter==="cancelled" ? [id,after,filter] : [id,after];
    const {results} = await query("SELECT rowid AS cursor,"+columns+" FROM orders WHERE user_id=? AND rowid<?"+where+" ORDER BY rowid DESC LIMIT 21",...args).all();
    return json({items:results.slice(0,20),next:results.length>20?String(results[19].cursor):null});
  }
  if (/^orders\/[\w-]+$/.test(path)) {
    const key = path.split("/")[1];
    const order = await query("SELECT "+columns+" FROM orders WHERE user_id=? AND id=?",id,key).first();
    if (!order) return missing();
    const [files,history,studioImages] = await env.ORDERS_DB.batch([
      query("SELECT id,kind='photo' AS image, '/api/cabinet/files/'||id AS url,CASE role WHEN 'preview' THEN 'Превью ' ELSE 'Референс ' END||id AS name FROM order_files WHERE order_id=? ORDER BY id",key),
      query("SELECT id,created_at||'Z' AS date,new_status AS status,comment FROM order_history WHERE order_id=? ORDER BY id",key),
      query("SELECT id, 1 AS image, '/api/studio/images/'||id AS url, 'Референс из брифа' AS name FROM studio_images WHERE draft=? ORDER BY rowid",key)]);
    return json({...order,files:[...files.results,...studioImages.results],history:history.results});
  }
  if (/^files\/\d+$/.test(path)) {
    const file = await query("SELECT kind,telegram_file FROM order_files JOIN orders ON orders.id=order_files.order_id WHERE order_files.id=? AND user_id=?",path.split("/")[1],id).first();
    if (!file) return missing();
    const token = env.TELEGRAM_BOT_TOKEN;
    const info = await fetch("https://api.telegram.org/bot"+token+"/getFile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({file_id:file.telegram_file})}).then(r=>r.json());
    if (!info.ok) return missing();
    const media = await fetch("https://api.telegram.org/file/bot"+token+"/"+info.result.file_path);
    if (!media.ok) return missing();
    return new Response(media.body,{headers:{...headers,"content-security-policy":"sandbox; default-src 'none'","content-type":file.kind==="photo"?"image/jpeg":"application/octet-stream","content-disposition":file.kind==="photo"?"inline":"attachment"}});
  }
  return missing();
}
