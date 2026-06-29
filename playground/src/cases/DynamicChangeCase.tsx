import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Dynamic } from 'songxml/engine'

export default function DynamicChangeCase() {
  return (
    <CaseLayout
      title="力度变化序列"
      description="从 pp 到 ff 的力度变化序列，展示 Dynamic 记号的连续使用。"
      build={() => {
        const s = new Score({ title: 'Dynamic Change' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const dynamics = ['pp', 'p', 'mp', 'mf', 'f', 'ff']
        dynamics.forEach((d, i) => {
          p.append(new Dynamic(d))
          p.append(new Note('C4', { duration: 1 }))
          p.append(new Note('E4', { duration: 1 }))
          p.append(new Note('G4', { duration: 1 }))
          p.append(new Note('C5', { duration: 1 }))
        })
        s.append(p)
        return s
      }}
    />
  )
}
