import { services } from "./catalog";

export function parseWebBrief(text: string) {
  const [command, serviceLine, styleLine, budgetLine, nameLine, telegramLine, ...descriptionLines] =
    text.replace(/\r\n/g, "\n").split("\n");

  if (command !== "/brief" || !serviceLine?.startsWith("Услуга: ") || !styleLine?.startsWith("Стиль: ") ||
      !budgetLine?.startsWith("Бюджет: ") || !nameLine?.startsWith("Имя: ") ||
      !telegramLine?.startsWith("Telegram: ") || !descriptionLines[0]?.startsWith("Описание: ")) return null;

  const service = services.find(({ id }) => id === serviceLine.slice("Услуга: ".length).trim());
  const style = styleLine.slice("Стиль: ".length).trim();
  const budget = budgetLine.slice("Бюджет: ".length).trim();
  const name = nameLine.slice("Имя: ".length).trim();
  const telegram = telegramLine.slice("Telegram: ".length).trim();
  const idea = descriptionLines.join("\n").slice("Описание: ".length).trim();

  if (!service || !style || style.length > 80 || !/^(?:—|[0-9]{1,8})$/.test(budget) ||
      !name || name.length > 80 || !/^@[A-Za-z0-9_]{3,32}$/.test(telegram) ||
      !idea || idea.length > 1600) return null;

  return {
    service: `${service.name} — от ${service.price} ₽`,
    name,
    telegram,
    description: `Стиль: ${style}\nБюджет: ${budget === "—" ? "обсудим" : budget + " ₽"}\n\n${idea}`
  };
}
