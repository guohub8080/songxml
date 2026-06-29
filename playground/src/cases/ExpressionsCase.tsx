import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, TextExpression, RehearsalMark } from 'songxml/engine'

export default function ExpressionsCase() {
  return (
    <CaseLayout
      title="文字表情"
      description="文字表情记号（TextExpression）和排练标记（RehearsalMark，如 A/B/C 段落标记）。"
      build={() => {
        const s = new Score({ title: 'Expressions' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new RehearsalMark('A') as never)
        p.append(new Note('C4', { duration: 2 }))
        p.append(new Note('E4', { duration: 2 }))
        s.append(p)
        return s
      }}
    />
  )
}
