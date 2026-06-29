import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, KeySignature, TimeSignature } from 'songxml/engine'

export default function AccidentalKeyCase() {
  return (
    <CaseLayout
      title="调号内的还原记号"
      description="D 大调（2#）中 F#/C# 不显示（调号内），但 F4（还原）显示 natural 取消调号。展示 makeAccidentals 算法（对照 music21）。"
      build={() => {
        const s = new Score({ title: 'Accidental in Key' })
        const p = new Part({ id: 'P1' })
        p.append(new KeySignature({ fifths: 2 }))
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('D4', { duration: 1 }))    // 调号外自然音
        p.append(new Note('F#4', { duration: 1 }))   // 调号内，不显示
        p.append(new Note('F4', { duration: 1 }))    // 还原，显示 natural
        p.append(new Note('C#4', { duration: 1 }))   // 调号内，不显示
        s.append(p)
        return s
      }}
    />
  )
}
