import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TrebleClef, TimeSignature } from 'songxml/engine'

export default function ScaleCase() {
  return (
    <CaseLayout
      title="C 大调音阶"
      description="最基础的示例：C 大调音阶，4/4 拍，每音一拍。展示音符 append 到时间线的基本用法。"
      build={() => {
        const s = new Score({ title: 'C Major Scale' })
        const p = new Part({ id: 'P1', name: 'Piano' })
        p.append(new TrebleClef())
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        for (const n of ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']) {
          p.append(new Note(n, { duration: 1 }))
        }
        s.append(p)
        return s
      }}
    />
  )
}
