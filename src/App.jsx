import { useState, useEffect, useRef } from "react";

const COMMODITIES = [
  { id: "GC=F", name: "Gold", unit: "USD/oz", emoji: "🥇", basePrice: 2340, volatility: 0.003 },
  { id: "SI=F", name: "Silver", unit: "USD/oz", emoji: "⚪", basePrice: 27.5, volatility: 0.005 },
  { id: "CL=F", name: "Crude Oil", unit: "USD/bbl", emoji: "🛢️", basePrice: 82.4, volatility: 0.008 },
  { id: "NG=F", name: "Natural Gas", unit: "USD/MMBtu", emoji: "🔥", basePrice: 1.85, volatility: 0.015 },
  { id: "ZW=F", name: "Wheat", unit: "USc/bu", emoji: "🌾", basePrice: 548, volatility: 0.006 },
  { id: "KC=F", name: "Coffee", unit: "USc/lb", emoji: "☕", basePrice: 186, volatility: 0.009 },
  { id: "HG=F", name: "Copper", unit: "USD/lb", emoji: "🔶", basePrice: 4.21, volatility: 0.004 },
  { id: "ZC=F", name: "Corn", unit: "USc/bu", emoji: "🌽", basePrice: 430, volatility: 0.005 },
];

function generateHistory(base, volatility, points = 30) {
  const history = [];
  let price = base * (0.92 + Math.random() * 0.08);
  for (let i = 0; i < points; i++) {
    price = price * (1 + (Math.random() - 0.5) * volatility * 2);
    history.push(parseFloat(price.toFixed(2)));
  }
  return history;
}

function Sparkline({ data, positive }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 80, h = 28;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke={positive ? "#00d4aa" : "#ff4d6d"} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function MiniChart({ data }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 320, h = 80;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 8) - 4;
    return `${x},${y}`;
  }).join(" ");
  const areaEnd = `${w},${h} 0,${h}`;
  const positive = data[data.length - 1] >= data[0];
  return (
    <svg width={w} height={h} style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={positive ? "#00d4aa" : "#ff4d6d"} stopOpacity="0.25" />
          <stop offset="100%" stopColor={positive ? "#00d4aa" : "#ff4d6d"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`${pts} ${areaEnd}`} fill="url(#areaGrad)" />
      <polyline points={pts} fill="none" stroke={positive ? "#00d4aa" : "#ff4d6d"} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export default function App() {
  const [prices, setPrices] = useState(() =>
    COMMODITIES.reduce((acc, c) => {
      const history = generateHistory(c.basePrice, c.volatility);
      acc[c.id] = { current: history[history.length - 1], history, prev: history[history.length - 2] };
      return acc;
    }, {})
  );
  const [selected, setSelected] = useState(COMMODITIES[0].id);
  const [analysis, setAnalysis] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [ticker, setTicker] = useState([]);
  const intervalRef = useRef(null);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setPrices(prev => {
        const next = { ...prev };
        COMMODITIES.forEach(c => {
          const old = prev[c.id];
          const newPrice = parseFloat((old.current * (1 + (Math.random() - 0.48) * c.volatility)).toFixed(2));
          next[c.id] = {
            current: newPrice,
            prev: old.current,
            history: [...old.history.slice(1), newPrice],
          };
        });
        return next;
      });
      setLastUpdated(new Date());
    }, 3000);
    return () => clearInterval(intervalRef.current);
  }, []);

  useEffect(() => {
    const movers = COMMODITIES.map(c => {
      const d = prices[c.id];
      const pct = ((d.current - d.history[0]) / d.history[0] * 100).toFixed(2);
      return `${c.emoji} ${c.name} $${d.current} (${pct > 0 ? "+" : ""}${pct}%)`;
    });
    setTicker(movers);
  }, [prices]);

  async function analyzeMarket(commodityId) {
    setLoading(true);
    setAnalysis("");
    const commodity = COMMODITIES.find(c => c.id === commodityId);
    const data = prices[commodityId];
    const change = ((data.current - data.history[0]) / data.history[0] * 100).toFixed(2);
    const high = Math.max(...data.history).toFixed(2);
    const low = Math.min(...data.history).toFixed(2);

    const prompt = `You are a sharp commodity market analyst. Give a concise, insightful analysis (3-4 sentences max) of this data:

Commodity: ${commodity.name} (${commodity.unit})
Current Price: $${data.current}
30-period change: ${change}%
Period High: $${high} | Period Low: $${low}
Recent prices (last 5): ${data.history.slice(-5).join(", ")}

Be specific, confident, and mention real-world factors that could be driving this movement. No disclaimers.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const json = await res.json();
      const text = json.content?.find(b => b.type === "text")?.text || "No analysis available.";
      setAnalysis(text);
    } catch (e) {
      setAnalysis("Could not fetch analysis. Check your API connection.");
    }
    setLoading(false);
  }

  const selectedCommodity = COMMODITIES.find(c => c.id === selected);
  const selectedData = prices[selected];
  const selectedChange = ((selectedData.current - selectedData.history[0]) / selectedData.history[0] * 100).toFixed(2);
  const isPositive = selectedChange >= 0;

  return (
    <div style={{
      fontFamily: "'IBM Plex Mono', 'Courier New', monospace",
      background: "#0a0c10",
      minHeight: "100vh",
      color: "#c9d1d9",
      padding: "0",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500;600&family=IBM+Plex+Sans:wght@300;400;600&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; } 
        ::-webkit-scrollbar-track { background: #0a0c10; }
        ::-webkit-scrollbar-thumb { background: #21262d; }
        .ticker-wrap { overflow: hidden; background: #0d1117; border-bottom: 1px solid #21262d; }
        .ticker-inner { display: flex; gap: 48px; padding: 8px 0; white-space: nowrap; animation: scroll 40s linear infinite; }
        @keyframes scroll { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
        .card { background: #0d1117; border: 1px solid #21262d; border-radius: 6px; cursor: pointer; transition: border-color 0.15s, transform 0.15s; }
        .card:hover { border-color: #3d444d; transform: translateY(-1px); }
        .card.active { border-color: #00d4aa; }
        .analyze-btn { background: #00d4aa; color: #0a0c10; border: none; border-radius: 4px; padding: "10px 20px"; font-family: inherit; font-weight: 600; cursor: pointer; letter-spacing: 0.05em; font-size: 12px; transition: opacity 0.15s; }
        .analyze-btn:hover { opacity: 0.85; }
        .analyze-btn:disabled { opacity: 0.4; cursor: not-allowed; }
        .pulse { animation: pulse 1s ease-in-out infinite; }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.3; } }
        .analysis-text { animation: fadeIn 0.5s ease; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* Header */}
      <div style={{ borderBottom: "1px solid #21262d", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#00d4aa", boxShadow: "0 0 8px #00d4aa" }} />
          <span style={{ fontFamily: "'IBM Plex Sans'", fontWeight: 600, fontSize: 16, letterSpacing: "0.1em", color: "#e6edf3" }}>COMMODEX</span>
          <span style={{ fontSize: 11, color: "#484f58", letterSpacing: "0.05em" }}>/ MARKET TERMINAL</span>
        </div>
        <div style={{ fontSize: 11, color: "#484f58" }}>
          LIVE · {lastUpdated.toLocaleTimeString()}
        </div>
      </div>

      {/* Ticker */}
      <div className="ticker-wrap">
        <div className="ticker-inner">
          {[...ticker, ...ticker].map((t, i) => (
            <span key={i} style={{ fontSize: 11, color: "#8b949e", letterSpacing: "0.03em" }}>{t}</span>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 380px", gap: 0, height: "calc(100vh - 88px)" }}>

        {/* Left panel */}
        <div style={{ padding: 24, overflowY: "auto", borderRight: "1px solid #21262d" }}>
          <div style={{ marginBottom: 16, display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 11, color: "#484f58", letterSpacing: "0.08em" }}>COMMODITIES</span>
            <span style={{ fontSize: 11, color: "#21262d" }}>——</span>
            <span style={{ fontSize: 11, color: "#484f58" }}>SELECT TO ANALYZE</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {COMMODITIES.map(c => {
              const d = prices[c.id];
              const chg = ((d.current - d.history[0]) / d.history[0] * 100).toFixed(2);
              const pos = chg >= 0;
              return (
                <div
                  key={c.id}
                  className={`card ${selected === c.id ? "active" : ""}`}
                  onClick={() => setSelected(c.id)}
                  style={{ padding: "14px 16px" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 2 }}>{c.emoji} {c.name}</div>
                      <div style={{ fontSize: 20, fontWeight: 500, color: "#e6edf3", letterSpacing: "-0.02em" }}>
                        {d.current.toFixed(2)}
                      </div>
                      <div style={{ fontSize: 10, color: "#484f58", marginTop: 1 }}>{c.unit}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 13, color: pos ? "#00d4aa" : "#ff4d6d", fontWeight: 500 }}>
                        {pos ? "▲" : "▼"} {Math.abs(chg)}%
                      </div>
                    </div>
                  </div>
                  <Sparkline data={d.history} positive={pos} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Right panel */}
        <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Selected commodity detail */}
          <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 6, padding: 20 }}>
            <div style={{ fontSize: 11, color: "#484f58", letterSpacing: "0.08em", marginBottom: 12 }}>
              {selectedCommodity.emoji} {selectedCommodity.name.toUpperCase()} — DETAIL
            </div>
            <div style={{ fontSize: 36, fontWeight: 300, color: "#e6edf3", letterSpacing: "-0.03em", marginBottom: 4 }}>
              {selectedData.current.toFixed(2)}
            </div>
            <div style={{ fontSize: 12, color: isPositive ? "#00d4aa" : "#ff4d6d", marginBottom: 16 }}>
              {isPositive ? "▲" : "▼"} {Math.abs(selectedChange)}% over 30 periods
            </div>
            <MiniChart data={selectedData.history} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 16 }}>
              {[
                ["PERIOD HIGH", Math.max(...selectedData.history).toFixed(2)],
                ["PERIOD LOW", Math.min(...selectedData.history).toFixed(2)],
                ["PREV CLOSE", selectedData.history[selectedData.history.length - 2].toFixed(2)],
                ["UNIT", selectedCommodity.unit],
              ].map(([label, val]) => (
                <div key={label}>
                  <div style={{ fontSize: 10, color: "#484f58", letterSpacing: "0.06em", marginBottom: 2 }}>{label}</div>
                  <div style={{ fontSize: 13, color: "#8b949e" }}>{val}</div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Analyst */}
          <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 6, padding: 20, flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ fontSize: 11, color: "#484f58", letterSpacing: "0.08em" }}>AI ANALYST</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#00d4aa" }} />
                <span style={{ fontSize: 10, color: "#484f58" }}>CLAUDE</span>
              </div>
            </div>

            <button
              className="analyze-btn"
              disabled={loading}
              onClick={() => analyzeMarket(selected)}
              style={{ padding: "10px 20px", width: "100%", marginBottom: 16, fontSize: 12 }}
            >
              {loading ? "ANALYZING..." : `ANALYZE ${selectedCommodity.name.toUpperCase()}`}
            </button>

            <div style={{ minHeight: 120 }}>
              {loading && (
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} className="pulse" style={{
                      width: 6, height: 6, borderRadius: "50%",
                      background: "#00d4aa",
                      animationDelay: `${i * 0.2}s`
                    }} />
                  ))}
                  <span style={{ fontSize: 11, color: "#484f58" }}>Reading market signals...</span>
                </div>
              )}
              {!loading && analysis && (
                <p className="analysis-text" style={{
                  fontSize: 13,
                  lineHeight: 1.7,
                  color: "#8b949e",
                  fontFamily: "'IBM Plex Sans'",
                  fontWeight: 300,
                }}>
                  {analysis}
                </p>
              )}
              {!loading && !analysis && (
                <p style={{ fontSize: 12, color: "#30363d", lineHeight: 1.6 }}>
                  Select a commodity and click Analyze to get a Claude-powered market briefing.
                </p>
              )}
            </div>
          </div>

          <div style={{ fontSize: 10, color: "#21262d", lineHeight: 1.5 }}>
            * Prices are simulated for demo purposes. Connect a real API (Yahoo Finance, Metals.live) for live data. Claude analysis uses real AI.
          </div>
        </div>
      </div>
    </div>
  );
}