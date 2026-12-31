import fs from "node:fs/promises";

const RSS_URL = "https://www.coindesk.com/arc/outboundfeeds/rss/";

function stripCdata(text = "") {
  return text.replace(/<!\[CDATA\[|\]\]>/g, "").trim();
}

function parseItems(xml) {
  const matches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
  return matches.slice(0, 15).map((m) => {
    const block = m[1];
    const title = stripCdata(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const link = stripCdata(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "");
    const pubDate = stripCdata(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? "");
    return { title, link, pubDate, source: "CoinDesk" };
  }).filter((item) => item.title);
}

async function main() {
  const res = await fetch(RSS_URL, {
    headers: { "User-Agent": "crypto-ticker-bot/1.0" },
  });
  if (!res.ok) throw new Error(`RSS fetch failed: ${res.status}`);

  const xml = await res.text();
  const news = parseItems(xml);

  const payload = {
    updatedAt: new Date().toISOString(),
    prices: [], // 시세 제거(호환성 유지용 빈 배열)
    news,
  };

  await fs.writeFile("ticker.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
