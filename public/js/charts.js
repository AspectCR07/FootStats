import { html } from './lib.js';

const W = 760, H = 340, L = 34, R = 130, T = 14, B = 34;

/** Points gathered by the leading teams, by matches played. */
export function raceChart(series) {
  const games = Math.max(...series.map((s) => s.points.length - 1));
  const top = Math.ceil(Math.max(...series.map((s) => s.points.at(-1))) / 10) * 10;
  const x = (i) => L + (i / games) * (W - L - R);
  const y = (p) => H - B - (p / top) * (H - T - B);
  // Spread the end labels so none overlap.
  const labels = series.map((s, i) => ({ i, s, y: y(s.points.at(-1)) })).sort((a, b) => a.y - b.y);
  labels.forEach((l, i) => { if (i && l.y < labels[i - 1].y + 18) l.y = labels[i - 1].y + 18; });
  const step = top > 50 ? 20 : 10;
  const lines = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  const ticks = Array.from({ length: games + 1 }, (_, i) => i).filter((i) => i % Math.max(1, Math.ceil(games / 8)) === 0);
  return html`<figure class="chart" data-race='${JSON.stringify(series.map((s) => ({ name: s.team.short, points: s.points })))}'>
    <div class="scroll"><div class="plot"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Points after each match for the top ${series.length} teams. The same numbers are in the table below.">
      ${lines.map((p) => html`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"/><text class="axis" x="${L - 8}" y="${y(p) + 4}" text-anchor="end">${p}</text>`)}
      ${ticks.map((i) => html`<text class="axis" x="${x(i)}" y="${H - 14}" text-anchor="middle">${i}</text>`)}
      <text class="axis" x="${W - R + 10}" y="${H - 14}">Matches played</text>
      ${series.map((s, i) => html`<polyline class="line s${i + 1}" points="${s.points.map((p, j) => `${x(j).toFixed(1)},${y(p).toFixed(1)}`).join(' ')}"/>
        <circle class="dot s${i + 1}" cx="${x(s.points.length - 1)}" cy="${y(s.points.at(-1))}" r="4.5"/>`)}
      ${labels.map((l) => html`<circle class="dot s${l.i + 1}" cx="${W - R + 16}" cy="${l.y}" r="4"/><text class="end" x="${W - R + 26}" y="${l.y + 4}">${l.s.team.short} ${l.s.points.at(-1)}</text>`)}
      <line class="cross" y1="${T}" y2="${H - B}" hidden/>
      <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>
    </svg>
    <div class="tip" hidden></div></div></div>
    <details><summary>Show as a table</summary><div class="scroll"><table class="table"><thead><tr><th class="name">After match</th>${Array.from({ length: games }, (_, i) => html`<th>${i + 1}</th>`)}</tr></thead>
      <tbody>${series.map((s) => html`<tr><th scope="row" class="name">${s.team.short}</th>${Array.from({ length: games }, (_, i) => html`<td>${s.points[i + 1] ?? ''}</td>`)}</tr>`)}</tbody></table></div></details>
  </figure>`;
}

export function wireCharts(root) {
  for (const fig of root.querySelectorAll('[data-race]')) {
    const series = JSON.parse(fig.dataset.race);
    const games = Math.max(...series.map((s) => s.points.length - 1));
    const svg = fig.querySelector('svg'), tip = fig.querySelector('.tip'), cross = fig.querySelector('.cross');
    const hide = () => { tip.hidden = true; cross.setAttribute('hidden', ''); };
    fig.querySelector('.hit').addEventListener('pointermove', (e) => {
      const box = svg.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * W;
      const i = Math.max(0, Math.min(games, Math.round(((px - L) / (W - L - R)) * games)));
      const cx = L + (i / games) * (W - L - R);
      cross.removeAttribute('hidden');
      cross.setAttribute('x1', cx);
      cross.setAttribute('x2', cx);
      const rows = series.map((s, n) => ({ n, name: s.name, p: s.points[i] })).filter((r) => r.p !== undefined).sort((a, b) => b.p - a.p);
      tip.innerHTML = html`<b>After ${i} ${i === 1 ? 'match' : 'matches'}</b>${rows.map((r) => html`<span class="key s${r.n + 1}">${r.name}<b>${r.p}</b></span>`)}`;
      tip.hidden = false;
      const left = (cx / W) * box.width;
      tip.style.left = `${left > box.width / 2 ? left - tip.offsetWidth - 12 : left + 12}px`;
    });
    fig.querySelector('.hit').addEventListener('pointerleave', hide);
  }
}
