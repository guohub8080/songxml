import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function AccidentalRepeatCase() {
  return (
    <CaseLayout
      title="同小节重复去重"
      description="C 大调中 C#4 出现两次，第一次显示 sharp，第二次不显示（同小节已显示）。还原 C4 显示 natural。"
      build={() => {
        const s = new Score({ title: 'Repeated Accidental' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('C4', { duration: 1 }))
        p.append(new Note('C#4', { duration: 1 }))   // 显示 sharp
        p.append(new Note('C#4', { duration: 1 }))   // 不显示（同小节）
        p.append(new Note('C4', { duration: 1 }))    // 显示 natural
        s.append(p)
        return s
      }}
    />
  )
}
