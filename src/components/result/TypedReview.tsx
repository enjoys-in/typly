import { useMemo } from 'react';
import { SpellCheck } from 'lucide-react';
import { attemptedSlice, reviewSegments, type ReviewSegment } from '@/core/typing/diff';
import { Card } from '@/ui/Card';
import { useT } from '@/i18n';

interface Props {
  passage: string;
  typed: string;
  fontFamily?: string;
}

/**
 * The whole passage as it was typed, marked the way an examiner marks a
 * script: every word in place, and beside each slip the word it should have
 * been. A list of mistakes says *what* went wrong; this shows *where*, in the
 * sentence it went wrong in.
 */
export function TypedReview({ passage, typed, fontFamily }: Props) {
  const t = useT();
  const segments = useMemo(
    () => reviewSegments(attemptedSlice(passage, typed), typed),
    [passage, typed],
  );
  if (segments.length === 0) return null;
  const slips = segments.filter((s) => s.kind !== 'ok').length;

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <SpellCheck size={16} className="shrink-0 text-accent-text" />
          {t('marked.title')}
        </h2>
        <span className="text-xs text-fg-muted tabular-nums">
          {t('marked.summary', { words: segments.length, slips })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <del className="text-danger-text decoration-2">{t('marked.legendTyped')}</del>
          <span aria-hidden>→</span>
          <ins className="font-semibold text-accent-text no-underline">
            {t('marked.legendCorrect')}
          </ins>
        </span>
      </div>
      <p
        className="scroll-area max-h-96 rounded-inner border border-line bg-surface-2 p-4 font-mono text-[0.95rem] leading-[2.1] break-words"
        style={{ fontFamily }}
      >
        {segments.map((s, i) => (
          <Segment key={i} s={s} />
        ))}
      </p>
    </Card>
  );
}

function Segment({ s }: { s: ReviewSegment }) {
  const t = useT();
  switch (s.kind) {
    case 'ok':
      return <span className="text-fg">{s.text} </span>;
    case 'wrong':
      return (
        <>
          <span
            className="rounded-[4px] bg-danger/10 px-1 py-0.5"
            title={t(`category.${s.category}`)}
          >
            <del className="text-danger-text decoration-2">{s.typed}</del>{' '}
            <ins className="font-semibold text-accent-text no-underline">{s.expected}</ins>
          </span>{' '}
        </>
      );
    case 'missing':
      return (
        <>
          <span
            className="rounded-[4px] border border-dashed border-accent-border px-1 py-0.5"
            title={t('category.missing_word')}
          >
            <ins className="font-semibold text-accent-text no-underline">{s.expected}</ins>
          </span>{' '}
        </>
      );
    case 'extra':
      return (
        <>
          <span className="rounded-[4px] bg-danger/10 px-1 py-0.5" title={t('category.extra_word')}>
            <del className="text-danger-text decoration-2">{s.typed}</del>
          </span>{' '}
        </>
      );
  }
}
