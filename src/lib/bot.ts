import { Bot, InlineKeyboard } from "grammy";
import { services as catalog } from "@/lib/catalog";

export const services = catalog.map((service) => [service.id, `${service.name} — от ${service.price} ₽`] as const);

export function createBot(token: string) {
  const bot = new Bot(token);
  bot.command("start", async (ctx) => {
    await ctx.reply(
      "Привет! Я помогу оформить заказ рисунка у «Несквик рисует». Выберите услугу:",
      { reply_markup: serviceKeyboard() }
    );
  });
  bot.command("help", (ctx) => ctx.reply("Нажмите /start, чтобы выбрать услугу и оформить заявку."));
  bot.callbackQuery(/^service:(.+)$/, async (ctx) => {
    const service = services.find(([id]) => id === ctx.match[1]);
    if (!service) return ctx.answerCallbackQuery({ text: "Услуга не найдена" });
    await ctx.answerCallbackQuery();
    await ctx.reply(`Вы выбрали: ${service[1]}\n\nОпишите, что нужно нарисовать, следующим сообщением.`);
  });
  bot.on("message:text", (ctx) => ctx.reply("Чтобы начать новую заявку, используйте /start."));
  return bot;
}

function serviceKeyboard() {
  const keyboard = new InlineKeyboard();
  services.forEach(([id, label], index) => {
    keyboard.text(label, `service:${id}`);
    if (index % 2 === 1) keyboard.row();
  });
  return keyboard;
}
