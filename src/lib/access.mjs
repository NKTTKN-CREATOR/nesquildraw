import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

const mac = (key, value) => createHmac("sha256", key).update(value).digest();
const matches = (hex, digest) => /^[0-9a-f]{64}$/.test(hex ?? "") && timingSafeEqual(Buffer.from(hex, "hex"), digest);
const now = () => Math.floor(Date.now() / 1000);
export function telegramIdentity(raw, token) {
  if (typeof raw !== "string" || raw.length > 12000) return;
  const params = new URLSearchParams(raw);
  if (new Set(params.keys()).size !== params.size) return;
  const hash = params.get("hash");
  params.delete("hash");
  params.sort();
  const data = [...params].map(([k,v]) => k + "=" + v).join("\n");
  if (!matches(hash, mac(mac("WebAppData", token), data))) return;
  const age = now() - Number(params.get("auth_date"));
  if (!Number.isFinite(age) || age < -30 || age > 3600) return;
  try {
    const user = JSON.parse(params.get("user"));
    if (Number.isSafeInteger(user?.id) && user.id > 0) return { id: String(user.id), name: user.first_name, username: user.username };
  } catch {}
}
export function sessionCookie(user, secret) {
  const value = Buffer.from(JSON.stringify({ ...user, expires: now() + 3600 })).toString("base64url");
  return "__Host-nd=" + value + "." + mac(secret, "cabinet:" + value).toString("hex") + "; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=None; Partitioned";
}
export function readSession(request, secret) {
  const found = /(?:^|;\s*)__Host-nd=([\w-]+)\.([0-9a-f]{64})(?:;|$)/.exec(request.headers.get("cookie") ?? "");
  if (!found || !matches(found[2], mac(secret, "cabinet:" + found[1]))) return;
  const data = JSON.parse(Buffer.from(found[1], "base64url").toString());
  if (data.expires > now()) return data;
}
