import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function CrossMeasureCase() {
  return (
    <CaseLayout
      title="跨小节拆分（自动 tie）"
      description="一个 8 拍的长音跨 2 个小节，库自动拆分成两段并用 tie 连接。tie 链对齐 music21（continue → stop+start 两个标签）。"
      build={() => {
        const s = new Score({ title: 'Cross-Measure Tie' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('C4', { duration: 1 }))
        p.append(new Note('D4', { duration: 8 }))   // 跨 2 小节，自动拆 + tie
        s.append(p)
        return s
      }}
    />
  )
}
