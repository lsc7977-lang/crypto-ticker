import fs from "node:fs/promises";

const RSS_URL = "https://www.coindesk.com/arc/outboundfeeds/rss/";

function stripCdata(text = "") {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}

function parseItems(xml) {
  const matches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
  return matches
    .slice(0, 15)
    .map((m) => {
      const block = m[1];
      const title = stripCdata(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "");
      const link = stripCdata(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "");
      const pubDate = stripCdata(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? "");
      return { title, link, pubDate, source: "CoinDesk" };
    })
    .filter((item) => item.title);
}

async function fetchBtcMetrics() {
  let priceUsd = null;
  let priceKrw = null;
  let longPct = null;
  let shortPct = null;
  let ratio = null;

  try {
    const cgRes = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,krw",
      { headers: { "User-Agent": "crypto-ticker-bot/1.0" } }
    );
    if (cgRes.ok) {
      const cg = await cgRes.json();
      priceUsd = cg?.bitcoin?.usd ?? null;
      priceKrw = cg?.bitcoin?.krw ?? null;
    }
  } catch {}

  try {
    const lsRes = await fetch(
      "https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=1h&limit=1",
      { headers: { "User-Agent": "crypto-ticker-bot/1.0" } }
    );
    if (lsRes.ok) {
      const rows = await lsRes.json();
      const latest = Array.isArray(rows) ? rows[0] : null;
      if (latest) {
        ratio = Number(latest.longShortRatio);
        const longRatio = Number(latest.longAccount);
        const shortRatio = Number(latest.shortAccount);
        if (Number.isFinite(longRatio) && Number.isFinite(shortRatio)) {
          longPct = Number((longRatio * 100).toFixed(1));
          shortPct = Number((shortRatio * 100).toFixed(1));
        }
      }
    }
  } catch {}

  let spreadPp = null;
  let skewSide = "BALANCED";
  if (Number.isFinite(longPct) && Number.isFinite(shortPct)) {
    spreadPp = Number(Math.abs(longPct - shortPct).toFixed(1));
    if (longPct > shortPct) skewSide = "LONG";
    else if (shortPct > longPct) skewSide = "SHORT";
  }

  return {
    priceUsd,
    priceKrw,
    longPct,
    shortPct,
    ratio: Number.isFinite(ratio) ? ratio : null,
    spreadPp,
    skewSide,
    basis: "계정 기준 1h 비율(승률·유리도 아님)",
    source: "CoinGecko / Binance Futures",
  };
}

async function main() {
  const res = await fetch(RSS_URL, {
    headers: { "User-Agent": "crypto-ticker-bot/1.0" },
  });
  if (!res.ok) throw new Error(`RSS fetch failed: ${res.status}`);

  const xml = await res.text();
  const news = parseItems(xml);
  const btc = await fetchBtcMetrics();

  // 청산맵은 외부 히트맵 모델링 스냅샷 기준(자동 API 미연동 시 수동 갱신/참고용)
  const liquidation = {
    shortWall: "$51,584~$52,872 (최대 $51,870 부근)",
    longWall: "$48,643~$50,869 (주요 $50,344 / $49,342)",
    note: "참고용 스냅샷(실시간 API 미연동)",
  };

  const payload = {
    updatedAt: new Date().toISOString(),
    prices: [], // 호환성 유지용 빈 배열
    btc,
    liquidation,
    news,
  };

  await fs.writeFile("ticker.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
