/**
 * Dependency-free static SVG charts for the Markdown report.
 * Palette: reference categorical slots 1–2 (validated: CVD ΔE 24.7, normal ΔE 33.6, ≥3:1 contrast on #fcfcfb).
 * Static images can't host hover, so each mark carries a <title> and every chart ships next to a data table.
 */
const SURFACE = "#fcfcfb";
const TEXT = "#0b0b0b";
const TEXT_2 = "#52514e";
const GRID = "#e6e5e1";
export const SERIES = ["#2a78d6", "#eb6834"] as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (v: number, unit: string) => `${Number.isInteger(v) ? v : v.toFixed(unit === "%" ? 1 : 2)}${unit}`;

/** Bar with 4px rounded data-end, square at the baseline. */
function bar(x: number, y: number, w: number, h: number, fill: string, title: string): string {
  const r = Math.min(4, h, w / 2);
  const d = `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  return `<path d="${d}" fill="${fill}"><title>${esc(title)}</title></path>`;
}

export interface BarSeries {
  name: string;
  values: (number | null)[];
}

export function barChart(o: { title: string; subtitle?: string; categories: string[]; series: BarSeries[]; yMax: number; unit?: string }): string {
  const unit = o.unit ?? "";
  const W = 640, H = 340, m = { t: o.series.length > 1 ? 86 : 70, r: 20, b: 44, l: 48 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const y = (v: number) => m.t + ph - (v / o.yMax) * ph;
  const band = pw / o.categories.length;
  const gap = 2;
  const barW = Math.min(56, (band * 0.6 - gap * (o.series.length - 1)) / o.series.length);
  const groupW = barW * o.series.length + gap * (o.series.length - 1);

  const parts: string[] = [];
  parts.push(`<rect width="${W}" height="${H}" fill="${SURFACE}"/>`);
  parts.push(`<text x="${m.l}" y="26" font-size="15" font-weight="600" fill="${TEXT}">${esc(o.title)}</text>`);
  if (o.subtitle) parts.push(`<text x="${m.l}" y="46" font-size="12" fill="${TEXT_2}">${esc(o.subtitle)}</text>`);
  if (o.series.length > 1) {
    let lx = m.l;
    o.series.forEach((s, i) => {
      parts.push(`<rect x="${lx}" y="58" width="10" height="10" rx="2" fill="${SERIES[i]}"/><text x="${lx + 15}" y="67" font-size="12" fill="${TEXT_2}">${esc(s.name)}</text>`);
      lx += 30 + s.name.length * 7;
    });
  }
  for (let i = 0; i <= 4; i++) {
    const v = (o.yMax / 4) * i;
    parts.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}" stroke-width="1"/>`);
    parts.push(`<text x="${m.l - 8}" y="${y(v) + 4}" font-size="11" fill="${TEXT_2}" text-anchor="end">${fmt(v, unit)}</text>`);
  }
  o.categories.forEach((c, ci) => {
    const gx = m.l + band * ci + (band - groupW) / 2;
    o.series.forEach((s, si) => {
      const v = s.values[ci];
      const x = gx + si * (barW + gap);
      const label = `${o.series.length > 1 ? `${s.name} · ` : ""}${c}: ${v === null || v === undefined ? "n/a" : fmt(v, unit)}`;
      if (v === null || v === undefined) {
        parts.push(`<text x="${x + barW / 2}" y="${y(0) - 6}" font-size="11" fill="${TEXT_2}" text-anchor="middle"><title>${esc(label)}</title>n/a</text>`);
        return;
      }
      const top = y(Math.min(v, o.yMax));
      parts.push(bar(x, top, barW, Math.max(0, y(0) - top), SERIES[si] ?? SERIES[0], label));
      parts.push(`<text x="${x + barW / 2}" y="${top - 6}" font-size="11" fill="${TEXT}" text-anchor="middle">${fmt(v, unit)}</text>`);
    });
    parts.push(`<text x="${m.l + band * ci + band / 2}" y="${H - m.b + 20}" font-size="12" fill="${TEXT_2}" text-anchor="middle">${esc(c)}</text>`);
  });
  parts.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${TEXT_2}" stroke-width="1"/>`);
  return svg(W, H, o.title, parts);
}

/** Dot-and-range plot: each row is one model/prompt/case group; dots are repeated-run scores. */
export function rangeChart(o: { title: string; subtitle?: string; rows: { label: string; scores: number[] }[] }): string {
  const W = 640, rowH = 30, m = { t: 70, r: 24, b: 40, l: 170 };
  const H = m.t + m.b + rowH * Math.max(1, o.rows.length);
  const pw = W - m.l - m.r;
  const x = (v: number) => m.l + (v / 100) * pw;
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="${SURFACE}"/>`];
  parts.push(`<text x="16" y="26" font-size="15" font-weight="600" fill="${TEXT}">${esc(o.title)}</text>`);
  if (o.subtitle) parts.push(`<text x="16" y="46" font-size="12" fill="${TEXT_2}">${esc(o.subtitle)}</text>`);
  for (let v = 0; v <= 100; v += 25) {
    parts.push(`<line x1="${x(v)}" x2="${x(v)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="${GRID}"/>`);
    parts.push(`<text x="${x(v)}" y="${H - m.b + 18}" font-size="11" fill="${TEXT_2}" text-anchor="middle">${v}</text>`);
  }
  o.rows.forEach((r, i) => {
    const cy = m.t + rowH * i + rowH / 2;
    const lo = Math.min(...r.scores), hi = Math.max(...r.scores);
    parts.push(`<text x="${m.l - 10}" y="${cy + 4}" font-size="12" fill="${TEXT_2}" text-anchor="end">${esc(r.label)}</text>`);
    parts.push(`<line x1="${x(lo)}" x2="${x(hi)}" y1="${cy}" y2="${cy}" stroke="${SERIES[0]}" stroke-width="2" stroke-linecap="round"/>`);
    r.scores.forEach((s, j) =>
      parts.push(`<circle cx="${x(s)}" cy="${cy}" r="5" fill="${SERIES[0]}" stroke="${SURFACE}" stroke-width="2"><title>${esc(`${r.label} · run ${j + 1}: ${s}`)}</title></circle>`),
    );
    parts.push(`<text x="${x(hi) + 10}" y="${cy + 4}" font-size="11" fill="${TEXT}">${lo === hi ? `${lo}` : `${lo}–${hi}`}</text>`);
  });
  return svg(W, H, o.title, parts);
}

function svg(W: number, H: number, title: string, parts: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}" font-family="-apple-system, Segoe UI, Helvetica, Arial, sans-serif">\n${parts.join("\n")}\n</svg>\n`;
}
