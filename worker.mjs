import { DurableObject } from "cloudflare:workers";
import { TelegramSession as SessionHandler } from "./src/lib/telegram-session";

import next from "./.open-next/worker.js";
import { cabinet } from "./src/lib/cabinet-api.mjs";
import { artist } from "./src/lib/artist.mjs";

import { studio, cleanStudio } from "./src/lib/studio-api.mjs";

export default {
  ...next,
  async scheduled(event, env, ctx) { ctx.waitUntil(cleanStudio(env)); },
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname.startsWith('/api/studio/')) {
      try { return await studio(request,env); } catch { return Response.json({error:'Не удалось сохранить данные. Попробуйте ещё раз.'},{status:503}); }
    }
    if (new URL(request.url).pathname.startsWith("/api/cabinet/")) {
      try { return await cabinet(request,env); }
      catch { return Response.json({error:"Кабинет временно недоступен"},{status:503,headers:{"cache-control":"no-store"}}); }
    }
    return next.fetch(request,env,ctx);
  }
};

export class TelegramSession extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.session = new SessionHandler(ctx, env);
    this.bindings = env;
  }

  async fetch(request) {
    if (request.method === "POST" && new URL(request.url).pathname === "/update") {
      const update = await request.clone().json();
      if (await artist(update,this.bindings)) return new Response(null,{status:204});
    }
    return this.session.fetch(request);
  }

  alarm() {
    return this.session.alarm();
  }
}
