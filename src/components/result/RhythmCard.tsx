import { useMemo } from 'react';
import { Activity } from 'lucide-react';
import type { Keystroke } from '@/core/types';
import { RhythmVerdict, clock, speedRhythm } from '@/core/analysis/rhythm';
import { Card } from '@/ui/Card';
import { Stat } from '@/ui/Stat';
import { useT } from '@/i18n';

const W = 640;
const H = 220;
const PAD = { top: 28, right: 16, bottom: 26, left: 34 };

interface Props {
  keystrokes: Keystroke[];
  elapsedMs: number;
}

/**
 * Was the pace held? Speed in short windows across the whole run, with the
 * average drawn through it and the peak and the slowest stretch called out,
 * so a typist can see *when* they sped up and where they stalled.
 */
export function RhythmCard({ keystrokes, elapsedMs }: Props) {
  const t = useT();
  const r = useMemo(() => speedRhythm(keystrokes, elapsedMs), [keystrokes, elapsedMs]);
  if (!r) return null;

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const n = r.points.length;
  const maxWpm = Math.max(10, Math.ceil((r.peak.wpm * 1.1) / 10) * 10);
  // Each point sits in the middle of its window, on a time axis.
  const span = Math.max(1, elapsedMs);
  const x = (ms: number) => PAD.left + Math.min(1, ms / span) * innerW;
  const xp = (i: number) => x(r.points[i]!.t + r.windowMs / 2);
  const y = (v: number) => PAD.top + innerH - (v / maxWpm) * innerH;

  const line = r.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xp(i)},${y(p.wpm)}`).join(' ');
  const area = `${line} L${xp(n - 1)},${y(0)} L${xp(0)},${y(0)} Z`;
  const peakI = r.points.indexOf(r.peak);
  const slowI = r.points.indexOf(r.slowest);

  // Axis ticks every whole number of minutes (or 15 s on a short run).
  const tickMs = elapsedMs <= 120_000 ? 15_000 : elapsedMs <= 600_000 ? 60_000 : 120_000;
  const ticks: number[] = [];
  for (let ms = 0; ms <= elapsedMs; ms += tickMs) ticks.push(ms);

  const trendKey =
    r.trendPct <= -8 ? 'rhythm.trendSlower' : r.trendPct >= 8 ? 'rhythm.trendFaster' : 'rhythm.trendFlat';

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 font-semibold">
          <Activity size={16} className="shrink-0 text-accent-text" />
          {t('rhythm.title')}
        </h2>
        <p className="text-sm text-fg-muted">
          {t(`rhythm.verdict.${r.verdict}`)}{' '}
          {t(trendKey, { value: Math.abs(r.trendPct) })}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Stat label={t('rhythm.average')} value={String(r.averageWpm)} hint="WPM" />
        <Stat
          label={t('rhythm.peak')}
          value={String(r.peak.wpm)}
          hint={t('rhythm.at', { time: clock(r.peak.t) })}
          accent
        />
        <Stat
          label={t('rhythm.slowest')}
          value={String(r.slowest.wpm)}
          hint={t('rhythm.at', { time: clock(r.slowest.t) })}
        />
        <Stat
          label={t('rhythm.consistency')}
          value={`${r.consistency}%`}
          hint={t(`rhythm.label.${r.verdict}`)}
        />
        <Stat label={t('rhythm.pauses')} value={String(r.pauses)} hint={t('rhythm.pausesHint')} />
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={t('rhythm.chartLabel', {
          seconds: Math.round(r.windowMs / 1000),
        })}
      >
        {[0, 0.5, 1].map((g) => {
          const gy = PAD.top + innerH - g * innerH;
          return (
            <g key={g}>
              <line x1={PAD.left} x2={W - PAD.right} y1={gy} y2={gy} stroke="var(--line)" strokeWidth={1} />
              <text x={4} y={gy + 3} className="fill-fg-subtle text-[9px]">
                {Math.round(g * maxWpm)}
              </text>
            </g>
          );
        })}
        {ticks.map((ms) => (
          <text key={ms} x={x(ms)} y={H - 8} textAnchor="middle" className="fill-fg-subtle text-[9px]">
            {clock(ms)}
          </text>
        ))}

        <path d={area} fill="var(--accent)" opacity={0.1} />
        {/* The average, so every stretch above or below it reads at a glance. */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(r.averageWpm)}
          y2={y(r.averageWpm)}
          stroke="var(--fg-subtle, currentColor)"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        <text
          x={W - PAD.right}
          y={y(r.averageWpm) - 4}
          textAnchor="end"
          className="fill-fg-subtle text-[9px]"
        >
          {t('rhythm.avgLine', { value: r.averageWpm })}
        </text>
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
        {r.points.map((p, i) => (
          <circle key={i} cx={xp(i)} cy={y(p.wpm)} r={2} fill="var(--accent)">
            <title>
              {clock(p.t)}–{clock(Math.min(elapsedMs, p.t + r.windowMs))}: {p.wpm} WPM
            </title>
          </circle>
        ))}

        <Marker
          cx={xp(peakI)}
          cy={y(r.peak.wpm)}
          color="var(--accent)"
          label={t('rhythm.peakMark', { value: r.peak.wpm, time: clock(r.peak.t) })}
          above
          width={W}
        />
        {slowI !== peakI && (
          <Marker
            cx={xp(slowI)}
            cy={y(r.slowest.wpm)}
            color="var(--danger)"
            label={t('rhythm.slowMark', { value: r.slowest.wpm, time: clock(r.slowest.t) })}
            above={y(r.slowest.wpm) > PAD.top + innerH / 2}
            width={W}
          />
        )}
      </svg>
      {r.verdict !== RhythmVerdict.Steady && (
        <p className="text-xs text-fg-subtle">{t('rhythm.tip')}</p>
      )}
    </Card>
  );
}

/** A ringed point with its label, kept inside the chart's edges. */
function Marker({
  cx,
  cy,
  color,
  label,
  above,
  width,
}: {
  cx: number;
  cy: number;
  color: string;
  label: string;
  above: boolean;
  width: number;
}) {
  const anchor = cx < 90 ? 'start' : cx > width - 90 ? 'end' : 'middle';
  return (
    <g>
      <circle cx={cx} cy={cy} r={5} fill="var(--surface, white)" stroke={color} strokeWidth={2} />
      <text
        x={cx}
        y={above ? cy - 10 : cy + 16}
        textAnchor={anchor}
        className="text-[10px] font-semibold"
        fill={color}
      >
        {label}
      </text>
    </g>
  );
}
