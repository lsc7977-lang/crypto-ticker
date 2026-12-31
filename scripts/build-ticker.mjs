import fs from "node:fs/promises";

const nowKst = new Date(Date.now() + 9 * 3600 * 1000);
const ymd = nowKst.toISOString().slice(0, 10);

const coinsRes = await fetch(
  "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,binancecoin,ripple,solana&order=market_cap_desc"
);
const coins = coinsRes.ok ? await coinsRes.json() : [];

const coinLines = coins.map((c) => {
  const chg = Number(c.price_change_percentage_24h ?? 0).toFixed(2);
  const sign = chg >= 0 ? "+" : "";
  const stars = c.symbol === "btc" || c.symbol === "eth" ? "★★★" : "★★";
  return `${ymd} 09:00 ${c.symbol.toUpperCase()} ${c.name} $${Number(c.current_price).toLocaleString()} (${sign}${chg}%) ${stars}`;
});

const rssRes = await fetch("https://www.coindesk.com/arc/outboundfeeds/rss/");
const xml = rssRes.ok ? await rssRes.text() : "";
const titles = [...xml.matchAll(/<item>[\s\S]*?<title><!\[CDATA\[(.*?)\]\]><\/title>/g)]
  .slice(0, 3)
  .map((m) => `${ymd} 09:00 NEWS ${m[1].trim()} ★★`);

const payload = {
  updatedAtKst: `${ymd} 09:00`,
  lines: [...coinLines, ...titles],
};

await fs.writeFile("ticker.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
