import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

// 三连音用分数时值 [1,3] —— 库的设计意图：分数 = 三连音时值
const TRIPLET = [1, 3] as const

export default function TripletCase() {
  return (
    <CaseLayout
      title="三连音（分数时值）"
      description="3 个 1/3 拍的三连音 + 3 拍补足音。分数 [1,3] 即三连音时值，库自动识别并生成 <tuplet> 标记（含 tuplet-actual/normal 子元素，对齐 music21）。"
      build={() => {
        const s = new Score({ title: 'Triplet' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        for (const n of ['C4', 'D4', 'E4']) p.append(new Note(n, { duration: TRIPLET as never }))
        p.append(new Note('F4', { duration: 3 }))
        s.append(p)
        return s
      }}
    />
  )
}
