import { isValidExample } from '../lib/bunpou'

/** Kalimat dengan bagian tata bahasa yang disorot (rentang indeks dari sumber). */
export function Highlighted({ text, ranges = [] }) {
  if (!ranges?.length) return <>{text}</>
  const parts = []; let pos = 0
  ;[...ranges].sort((a, b) => a[0] - b[0]).forEach(([s, e], i) => {
    if (s > pos) parts.push(<span key={`t${i}`}>{text.slice(pos, s)}</span>)
    parts.push(<mark key={`h${i}`} className="rounded bg-success-soft px-0.5 text-success">{text.slice(s, e)}</mark>)
    pos = e
  })
  if (pos < text.length) parts.push(<span key="end">{text.slice(pos)}</span>)
  return <>{parts}</>
}

export function GrammarExplain({ g }) {
  const bullets = (g.explanation_id || '').split('\n').filter(Boolean)
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold text-navy"><span className="jp">{g.pattern}</span>{g.title && <span className="ml-2 font-normal text-navy/60">{g.title}</span>}</p>
      {g.formation && <p className="rounded-lg bg-sky-soft px-3 py-2 text-navy"><span className="text-xs text-navy/60">Pola: </span><span className="jp font-semibold">{g.formation}</span></p>}
      {bullets.length > 0 && <ul className="list-disc space-y-1 pl-5 text-navy/80">{bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
    </div>
  )
}

/** Satu poin tata bahasa lengkap (untuk mode belajar & kartu review). */
export function GrammarPoint({ g, maxExamples = 6 }) {
  const ex = (g.examples || []).filter(isValidExample).slice(0, maxExamples)
  return (
    <div className="space-y-3">
      <GrammarExplain g={g} />
      <ul className="space-y-3 border-t border-navy/10 pt-3">
        {ex.map((e, i) => (
          <li key={i}>
            <p className="jp text-lg font-bold leading-snug text-navy"><Highlighted text={e.jp} ranges={e.highlights} /></p>
            <p className="text-sm text-navy/70">{e.translation_id}</p>
            {e.paraphrase && <p className="jp text-xs text-navy/50">{e.paraphrase}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}
