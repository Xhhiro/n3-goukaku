import { vocabFront, vocabReading } from '../lib/session'
import { GrammarPoint } from './grammar'

export function KanjiFront({ item }) {
  return (
    <div className="flex h-full flex-col items-center justify-center">
      <p className="jp text-8xl font-bold leading-none text-navy sm:text-9xl">{item.character}</p>
    </div>
  )
}

export function KanjiBack({ item }) {
  const ex = Array.isArray(item.examples) ? item.examples : []
  return (
    <div className="w-full space-y-3 text-left">
      <div className="flex items-baseline gap-3">
        <span className="jp text-4xl font-bold text-navy">{item.character}</span>
        <span className="text-lg font-semibold text-navy">{item.meaning_id}</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-navy/60">Onyomi</dt><dd className="font-semibold text-navy">{item.onyomi || '–'}</dd>
        <dt className="text-navy/60">Kunyomi</dt><dd className="font-semibold text-navy">{item.kunyomi || '–'}</dd>
      </dl>
      {ex.length > 0 && (
        <ul className="space-y-1.5 border-t border-navy/10 pt-3">
          {ex.map((e, i) => (
            <li key={i} className="text-sm">
              <span className="jp font-bold text-navy">{e.word}</span>
              {e.reading && e.reading !== e.word && <span className="jp ml-2 text-navy/60">{e.reading}</span>}
              <span className="ml-2 text-navy/80">{e.meaning}</span>
              {e.antonym_of && <span className="ml-2 rounded-full bg-sky-soft px-2 py-0.5 text-xs text-navy">lawan: <span className="jp">{e.antonym_of}</span></span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function VocabFront({ item }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-2 text-center">
      <p className="jp break-words text-4xl font-bold leading-snug text-navy sm:text-5xl">{vocabFront(item)}</p>
    </div>
  )
}

export function VocabBack({ item }) {
  return (
    <div className="w-full space-y-2 text-center">
      <p className="jp text-3xl font-bold text-navy">{vocabFront(item)}</p>
      {item.kanji_form && <p className="jp text-xl text-navy/70">{vocabReading(item)}</p>}
      <p className="pt-2 text-xl font-semibold text-success">{item.meaning_id}</p>
      {item.related_form && <p className="text-sm text-navy/70">bentuk lain: <span className="jp font-semibold text-navy">{item.related_form}</span></p>}
      {item.is_phrase && <p className="text-xs text-navy/50">frasa / kolokasi</p>}
    </div>
  )
}

export function GrammarFront({ item }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-2 text-center">
      <p className="jp break-words text-4xl font-bold leading-snug text-navy">{item.pattern}</p>
      {item.title && <p className="mt-2 text-navy/60">{item.title}</p>}
      <p className="mt-4 text-sm text-navy/50">Apa arti dan pola pemakaiannya?</p>
    </div>
  )
}

export function GrammarBack({ item }) {
  return <div className="w-full text-left"><GrammarPoint g={item} maxExamples={3} /></div>
}

export const cardsFor = {
  grammar: { Front: GrammarFront, Back: GrammarBack }, kanji: { Front: KanjiFront, Back: KanjiBack }, vocabulary: { Front: VocabFront, Back: VocabBack } }
