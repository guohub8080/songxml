import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Line } from 'songxml/engine'

export default function LineCase() {
  return (
    <CaseLayout
      title="线条（Line）"
      description="线条记号（bracket），从一个音延伸到另一个音的水平线。导出为 <bracket type='start/stop'>。"
      build={() => {
        const s = new Score({ title: 'Line' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const n1 = new Note('C4', { duration: 2 })
        const n2 = new Note('G4', { duration: 2 })
        p.append(n1)
        p.append(n2)
        p.insert(0, new Line([n1, n2]))
        s.append(p)
        return s
      }}
    />
  )
}
