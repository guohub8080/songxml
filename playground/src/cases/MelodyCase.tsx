import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, Rest, TrebleClef, TimeSignature } from 'songxml/engine'

export default function MelodyCase() {
  return (
    <CaseLayout
      title="简单旋律（休止 + 附点）"
      description="含休止符和附点节奏的简单旋律。展示混合时值和休止符的用法。"
      build={() => {
        const s = new Score({ title: 'Simple Melody' })
        const p = new Part({ id: 'P1' })
        p.append(new TrebleClef())
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('E4', { duration: 1 }))
        p.append(new Note('G4', { duration: 1.5 }))   // 附点四分
        p.append(new Note('F4', { duration: 0.5 }))   // 八分
        p.append(new Rest({ duration: 1 }))
        p.append(new Note('E4', { duration: 2 }))
        s.append(p)
        return s
      }}
    />
  )
}
