import { useMemo } from 'react';

import { readHeatDays } from 'api/app';

import { useRequest } from 'alova/client';
import { DeviceValueUOM } from 'app/main/types';
import { useI18nContext } from 'i18n/i18n-react';

import { Tile } from './Tiles';
import { fromC, tempOf } from './heatcurve';
import { MIN_DAYS, MIN_SPAN, heatLoss, powerAt } from './heatloss';
import { findItem } from './model';
import type { SysItem } from './model';

// How much heat the house loses, worked out from the stored days (see heatloss.ts): one dot per
// heating day and the line through them.

const W = 300;
const H = 160;
const PAD_L = 26;
const PAD_B = 16;
const PAD_T = 18; // room for the y-axis title
const PAD_R = 6;

export const HeatLossCard = ({ items }: { items: readonly SysItem[] }) => {
  const { LL, locale } = useI18nContext();
  const { data } = useRequest(readHeatDays, { immediate: true, force: true });
  const result = useMemo(
    () => (data?.sources?.length ? heatLoss(data) : undefined),
    [data]
  );
  // no heat counter, or a board that keeps no outdoor temperatures
  if (!data || !result) return null;

  const { days, span, coldest, mildest, fit, scattered } = result;
  const fahrenheit = items.some((i) => i.dv.u === DeviceValueUOM.FAHRENHEIT);
  const deg = (c: number) => Math.round(fromC(c, fahrenheit));
  const unit = fahrenheit ? '°F' : '°C';
  const kw = (watt: number) =>
    `${(watt / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kW`;

  // the design outdoor temperature set in the thermostat, else the coldest day so far
  const design = tempOf(findItem(items, 'thermostat:minexttemp')) ?? coldest;
  const summer = findItem(items, 'thermostat:hc/summertemp');
  const summerC = tempOf(summer);

  const from = Math.floor(Math.min(coldest, design) / 5) * 5;
  const to = Math.max(20, Math.ceil((fit?.limit ?? 0) / 5) * 5);
  const top = Math.max(...days.map((d) => d.w), fit ? powerAt(fit, from) : 0);
  const step = [500, 1000, 2000, 5000, 10000].find((s) => top / s <= 5) ?? 20000;
  const yMax = Math.ceil(top / step) * step;
  const x = (t: number) => PAD_L + ((t - from) / (to - from)) * (W - PAD_L - PAD_R);
  const y = (w: number) => PAD_T + (1 - w / yMax) * (H - PAD_T - PAD_B);
  const line = (a: number, b: number) =>
    fit && `M${x(a)},${y(powerAt(fit, a))}L${x(b)},${y(powerAt(fit, b))}`;
  const ticks = (first: number, last: number, by: number) =>
    Array.from(
      { length: Math.floor((last - first) / by) + 1 },
      (_, i) => first + i * by
    );

  return (
    <Tile
      icon="monitoring"
      title={LL.SYS_LOSS()}
      summary={fit ? `${Math.round(fit.loss)} W/K` : undefined}
    >
      {fit && (
        <div className="sys-kv">
          <span>{LL.SYS_LOSS_RATE()}</span>
          <span>{Math.round(fit.loss)} W/K</span>
          <span>{LL.SYS_LOSS_POWER(`${deg(design)} ${unit}`)}</span>
          <span>{kw(powerAt(fit, design))}</span>
          <span>{LL.SYS_LOSS_LIMIT()}</span>
          <span>
            {deg(fit.limit)} {unit}
          </span>
          {summer && summerC !== undefined && (
            <>
              <span>{summer.label}</span>
              <span>
                {deg(summerC)} {unit}
              </span>
            </>
          )}
        </div>
      )}
      {days.length > 0 && (
        <div className="sys-curve" role="img" aria-label={LL.SYS_LOSS()}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%">
            <text className="sys-curve-label" x={2} y={10}>
              kW
            </text>
            {ticks(0, yMax, step).map((w) => (
              <g key={w}>
                <line
                  className="sys-curve-grid"
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={y(w)}
                  y2={y(w)}
                />
                <text
                  className="sys-curve-label"
                  x={PAD_L - 4}
                  y={y(w) + 3}
                  textAnchor="end"
                >
                  {(w / 1000).toLocaleString(locale)}
                </text>
              </g>
            ))}
            {ticks(from, to, 5).map((t) => (
              <text
                key={t}
                className="sys-curve-label"
                x={x(t)}
                y={H - 3}
                textAnchor="middle"
              >
                {deg(t)}
              </text>
            ))}
            {days.map((d, i) => (
              <circle
                key={i}
                className="sys-loss-day"
                cx={x(d.t)}
                cy={y(d.w)}
                r={2}
              />
            ))}
            {fit && (
              <>
                {/* dashed where no day was measured */}
                <path className="sys-curve-line estimate" d={line(from, coldest)} />
                <path className="sys-curve-line" d={line(coldest, mildest)} />
                {fit.limit > mildest && (
                  <path
                    className="sys-curve-line estimate"
                    d={line(mildest, fit.limit)}
                  />
                )}
              </>
            )}
          </svg>
          <div className="sys-curve-axis">
            <span>
              {LL.SYS_OUTDOOR()} {unit}
            </span>
          </div>
        </div>
      )}
      <p className="sys-starts-note">
        {fit
          ? LL.SYS_LOSS_NOTE()
          : scattered
            ? LL.SYS_LOSS_SCATTER()
            : LL.SYS_LOSS_WAIT({
                days: days.length,
                minDays: MIN_DAYS,
                span: Math.floor(span),
                minSpan: MIN_SPAN
              })}
        {fit && data.sources?.includes('gas_heat') && ` ${LL.SYS_LOSS_GAS()}`}
      </p>
    </Tile>
  );
};
