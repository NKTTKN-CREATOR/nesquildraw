import { parseWebBrief } from "./web-brief";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const reply = (data,status=200) => Response.json(data,{status,headers:{"cache-control":"no-store"}});
const max = 1536 * 1024;
function imageType(b) {
  const starts = (...bytes) => bytes.every((v,i)=>b[i]===v);
  if(starts(255,216,255)) return "image/jpeg";
  if(starts(137,80,78,71,13,10,26,10)) return "image/png";
  if(starts(82,73,70,70) && String.fromCharCode(...b.slice(8,12))==="WEBP") return "image/webp";
}
export async function studio(request,env) {
  const url = new URL(request.url);
  const [, , ,resource,key] = url.pathname.split("/");
  const db = (sql,...args)=>env.ORDERS_DB.prepare(sql).bind(...args);
  if(request.method==="GET" && resource==="images" && uuid.test(key)) {
    const row = await db("SELECT bytes,mime FROM studio_images WHERE id=?",key).first();
    return row ? new Response(new Uint8Array(row.bytes),{headers:{"content-type":row.mime,"cache-control":"private,no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"sandbox; default-src 'none'"}}) : reply({},404);
  }
  const id = request.headers.get("x-draft-id") || "";
  if(!uuid.test(id) || request.headers.get("origin")!==url.origin) return reply({},403);
  const finalized = await db("SELECT brief FROM studio_drafts WHERE id=?",id).first();
  if(resource==="images" && !finalized) {
    if(request.method==="DELETE" && uuid.test(key)) {
      await db("DELETE FROM studio_images WHERE id=? AND draft=? AND NOT EXISTS(SELECT 1 FROM studio_drafts WHERE id=?)",key,id,id).run();
      return reply({ok:true});
    }
    if(request.method==="POST" && !key) {
      const length = Number(request.headers.get("content-length"));
      if(!length || length>max) return reply({error:"Файл должен быть меньше 1,5 МБ."},413);
      const bytes = new Uint8Array(await request.arrayBuffer());
      const mime = imageType(bytes);
      if(!mime || mime!==request.headers.get("content-type") || bytes.length>max) return reply({error:"Выберите JPG, PNG или WEBP."},415);
      const image = crypto.randomUUID();
      const saved = await db("INSERT INTO studio_images(id,draft,mime,bytes) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM studio_images WHERE draft=?)<5 AND NOT EXISTS(SELECT 1 FROM studio_drafts WHERE id=?)",image,id,mime,bytes.buffer,id,id).run();
      return saved.meta.changes ? reply({id:image},201) : reply({error:"Можно прикрепить до пяти изображений."},409);
    }
  }
  if(request.method==="POST" && resource==="orders" && !key) {
    if(!Number(request.headers.get("content-length")) || Number(request.headers.get("content-length"))>12000) return reply({},413);
    const {brief} = await request.json();
    if(typeof brief!=="string" || !parseWebBrief(brief)) return reply({error:"Проверьте поля брифа."},400);
    await db("INSERT INTO studio_drafts(id,brief) VALUES(?,?) ON CONFLICT(id) DO NOTHING",id,brief).run();
    const saved = await db("SELECT brief FROM studio_drafts WHERE id=?",id).first();
    if(saved.brief!==brief) return reply({error:"Этот бриф уже подготовлен."},409);
    return reply({telegram:"https://t.me/"+env.TELEGRAM_BOT_USERNAME+"?start=studio_"+id});
  }
  return reply({},404);
}
export async function cleanStudio(env) {
  await env.ORDERS_DB.batch([
    env.ORDERS_DB.prepare("DELETE FROM studio_drafts WHERE owner IS NULL AND created < unixepoch()-86400"),
    env.ORDERS_DB.prepare("DELETE FROM studio_images WHERE created < unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM studio_drafts WHERE id=studio_images.draft)")
  ]);
}
