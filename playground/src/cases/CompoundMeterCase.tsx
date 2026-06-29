import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function CompoundMeterCase() {
  return (
    <CaseLayout
      title="复合拍子（6/8）"
      description="6/8 拍（复合三拍子），每小节 6 个八分音符，分为 3+3 两组。"
      build={() => {
        const s = new Score({ title: 'Compound Meter' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 6, beatType: 8 }))
        for (let i = 0; i < 6; i++) {
          p.append(new Note('C4', { duration: 0.5 }))
        }
        s.append(p)
        return s
      }}
    />
  )
}
