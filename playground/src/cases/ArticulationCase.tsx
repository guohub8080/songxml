import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Dynamic, Staccato, Fermata } from 'songxml/engine'

export default function ArticulationCase() {
  return (
    <CaseLayout
      title="装饰法（staccato + fermata）"
      description="带跳音（staccato）和延长号（fermata）的音符，以及力度记号（mf）。展示 articulations/expressions/direction 的导出。"
      build={() => {
        const s = new Score({ title: 'Articulations' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const n1 = new Note('C4', { duration: 1 })
        n1.articulations.push(new Staccato())
        const n2 = new Note('D4', { duration: 1 })
        n2.expressions.push(new Fermata())
        p.append(new Dynamic('mf'))
        p.append(n1)
        p.append(n2)
        p.append(new Note('E4', { duration: 1 }))
        p.append(new Note('F4', { duration: 1 }))
        s.append(p)
        return s
      }}
    />
  )
}
