import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Несквик рисует — Telegram-бот заказов",
  description: "Бот для заказа рисунков в Нижнем Новгороде"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body>{children}</body></html>;
}
