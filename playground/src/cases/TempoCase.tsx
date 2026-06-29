import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, MetronomeMark } from 'songxml/engine'

export default function TempoCase() {
  return (
    <CaseLayout
      title="速度标记"
      description="节拍器速度标记（MetronomeMark），如 quarter=120。导出为 <direction><metronome>。"
      build={() => {
        const s = new Score({ title: 'Tempo' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new MetronomeMark({ number: 120 }))
        p.append(new Note('C4', { duration: 1 }))
        p.append(new Note('D4', { duration: 1 }))
        p.append(new Note('E4', { duration: 1 }))
        p.append(new Note('F4', { duration: 1 }))
        s.append(p)
        return s
      }}
    />
  )
}
