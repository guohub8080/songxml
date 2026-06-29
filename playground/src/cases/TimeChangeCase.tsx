import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function TimeChangeCase() {
  return (
    <CaseLayout
      title="中途变拍号（4/4 → 3/4）"
      description="中途从 4/4 变 3/4，后续小节按新拍号容量分小节。跨小节拆分也按当时活跃拍号算容量。"
      build={() => {
        const s = new Score({ title: 'Time Signature Change' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        for (let i = 0; i < 4; i++) p.append(new Note('C4', { duration: 1 }))
        p.append(new TimeSignature({ beats: 3, beatType: 4 }))
        for (let i = 0; i < 3; i++) p.append(new Note('D4', { duration: 1 }))
        s.append(p)
        return s
      }}
    />
  )
}
