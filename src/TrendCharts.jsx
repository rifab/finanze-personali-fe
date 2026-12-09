import { useState } from "react";
import { money } from "./model.js";

const axisMoney = (value) => Math.abs(value) >= 1000
  ? `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }).format(value / 1000)}k €`
  : `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 }).format(value)} €`;

const seriesColors = ["var(--primary)", "var(--blue)", "var(--orange)", "var(--red)", "#9b8cff"];

export function LineTrendChart({ title, subtitle, periods, series, valuesHidden, emptyMessage }) {
  const [activeIndex, setActiveIndex] = useState(-1);
  const values = series.flatMap((item) => item.values).map(Number).filter(Number.isFinite);
  const hasData = values.some((value) => value !== 0);
  if (!periods.length || !hasData) return <section className="panel trend-card"><header><div><h2>{title}</h2><p>{subtitle}</p></div></header><div className="trend-empty">{emptyMessage}</div></section>;

  const rawMin = Math.min(0, ...values), rawMax = Math.max(0, ...values);
  const padding = Math.max((rawMax - rawMin) * .08, 1);
  const min = rawMin < 0 ? rawMin - padding : 0;
  const max = rawMax > 0 ? rawMax + padding : padding;
  const range = max - min;
  const ticks = Array.from({ length: 5 }, (_, index) => max - range * index / 4);
  const left = 64, right = 700, top = 18, bottom = 214;
  const x = (index) => periods.length === 1 ? (left + right) / 2 : left + (right - left) * index / (periods.length - 1);
  const y = (value) => top + (max - value) / range * (bottom - top);
  const activePeriod = periods[activeIndex];

  return <section className={`panel trend-card${valuesHidden ? " values-hidden" : ""}`}>
    <header><div><h2>{title}</h2><p>{subtitle}</p></div><div className="trend-legend" aria-label="Legenda grafico">{series.map((item, index) => <span key={item.label} style={{ "--series-color": item.color || seriesColors[index] }}>{item.label}</span>)}</div></header>
    <div className="trend-chart-scroll">
      <svg className="trend-chart" viewBox="0 0 720 255" role="group" aria-label={valuesHidden ? `${title}: valori nascosti` : title}>
        {ticks.map((tick, index) => <g key={index}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="trend-grid-line"/><text x={left - 8} y={y(tick) + 4} textAnchor="end" className="trend-axis-value">{valuesHidden ? "•••" : axisMoney(tick)}</text></g>)}
        {!valuesHidden && series.map((item, seriesIndex) => {
          const color = item.color || seriesColors[seriesIndex];
          const points = item.values.map((value, index) => `${x(index)},${y(Number(value) || 0)}`).join(" ");
          return <g key={item.label}><polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>{item.values.map((value, index) => <circle key={periods[index].key} cx={x(index)} cy={y(Number(value) || 0)} r={activeIndex === index ? 5 : 3.5} fill={color}/>)}</g>;
        })}
        {periods.map((period, index) => <g key={period.key}><text x={x(index)} y="240" textAnchor="middle" className="trend-axis-label">{period.label}</text><rect x={x(index) - Math.max((right - left) / periods.length / 2, 14)} y={top} width={Math.max((right - left) / periods.length, 28)} height={bottom - top} className="trend-hit-area" role="button" tabIndex={valuesHidden ? -1 : 0} aria-label={valuesHidden ? `${period.label}: valori nascosti` : `${period.label}: ${series.map((item) => `${item.label.toLocaleLowerCase("it")} ${money(item.values[index])}`).join(", ")}`} onClick={() => !valuesHidden && setActiveIndex(activeIndex === index ? -1 : index)} onKeyDown={(event) => {if (!valuesHidden && (event.key === "Enter" || event.key === " ")) {event.preventDefault();setActiveIndex(activeIndex === index ? -1 : index);}}}/></g>)}
      </svg>
    </div>
    {activePeriod && !valuesHidden && <output className="trend-tooltip" aria-live="polite"><strong>{activePeriod.label}</strong>{series.map((item, index) => <span key={item.label}><i style={{ background: item.color || seriesColors[index] }}/>{item.label} {money(item.values[activeIndex])}</span>)}</output>}
  </section>;
}

export function CategoryExpenseTrendChart({ data, valuesHidden, includeTransfers = false }) {
  const [activePeriod, setActivePeriod] = useState("");
  const subtitle = includeTransfers ? "Ultimi 6 mesi · acquisti di investimento" : "Ultimi 6 mesi · trasferimenti esclusi";
  if (!data.categories.length) return <section className="panel category-trend-card"><header><div><h2>Spese per categoria nel tempo</h2><p>{subtitle}</p></div></header><div className="trend-empty">Nessuna spesa corrisponde ai filtri.</div></section>;
  const totals = data.periods.map((period) => period.values.reduce((sum, value) => sum + value, 0));
  const max = Math.max(...totals, 1);
  const ticks = Array.from({ length: 5 }, (_, index) => max - max * index / 4);
  const selected = data.periods.find((period) => period.key === activePeriod);
  return <section className={`panel category-trend-card${valuesHidden ? " values-hidden" : ""}`}>
    <header><div><h2>Spese per categoria nel tempo</h2><p>{subtitle} · prime {data.categories.length} categorie</p></div><div className="category-trend-legend">{data.categories.map((category, index) => <span key={category} style={{ "--series-color": seriesColors[index] }}>{category}</span>)}</div></header>
    <div className="category-trend-body" role="group" aria-label={valuesHidden ? "Spese per categoria con valori nascosti" : "Spese per categoria negli ultimi sei mesi"}>
      <div className="category-trend-axis" aria-hidden="true">{ticks.map((tick, index) => <span key={index} style={{ top: `${index * 25}%` }}>{valuesHidden ? "•••" : axisMoney(tick)}</span>)}</div>
      <div className="category-trend-chart">
        <div className="category-trend-grid" aria-hidden="true">{ticks.map((_, index) => <i key={index} style={{ top: `${index * 25}%` }}/>)}</div>
        {data.periods.map((period) => <div className="category-trend-column" key={period.key}>
          <button type="button" disabled={valuesHidden} onClick={() => setActivePeriod(activePeriod === period.key ? "" : period.key)} aria-label={valuesHidden ? `${period.label}: valori nascosti` : `${period.label}: ${data.categories.map((category, index) => `${category} ${money(period.values[index])}`).join(", ")}`} aria-expanded={activePeriod === period.key}>
            {period.values.map((value, index) => <i key={data.categories[index]} style={{ height: `${valuesHidden ? 0 : value / max * 100}%`, background: seriesColors[index] }}/>) }
          </button>
          <span>{period.label}</span>
        </div>)}
      </div>
    </div>
    {selected && !valuesHidden && <output className="trend-tooltip category-trend-tooltip" aria-live="polite"><strong>{selected.label}</strong>{data.categories.map((category, index) => <span key={category}><i style={{ background: seriesColors[index] }}/>{category} {money(selected.values[index])}</span>)}</output>}
  </section>;
}
