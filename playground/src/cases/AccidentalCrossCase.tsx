import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, KeySignature, TimeSignature } from 'songxml/engine'

export default function AccidentalCrossCase() {
  return (
    <CaseLayout
      title="跨小节还原再升"
      description="D 大调：第1小节 F4（natural 还原），第2小节 F#4（重新升，跨小节需重新显示 sharp）。展示跨小节 cautionary 规则。"
      build={() => {
        const s = new Score({ title: 'Cross-Measure Accidental' })
        const p = new Part({ id: 'P1' })
        p.append(new KeySignature({ fifths: 2 }))
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('F4', { duration: 4 }))    // m1: natural
        p.append(new Note('F#4', { duration: 4 }))   // m2: re-sharp
        s.append(p)
        return s
      }}
    />
  )
}
