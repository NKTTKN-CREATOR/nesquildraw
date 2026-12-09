import type { Metadata } from "next";
import Cabinet from "./Cabinet";
import "./cabinet.css";

export const metadata: Metadata = {
  title: "Личный кабинет — NESQUIL DRAW",
  robots: { index: false, follow: false }
};

export default function Page() {
  return <Cabinet />;
}
