import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function BeamingCase() {
  return (
    <CaseLayout
      title="连杠（Beaming）"
      description="八分音符和十六分音符的连杠组合。4/4 拍中每拍内的八分音符自动连杠。"
      build={() => {
        const s = new Score({ title: 'Beaming' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        // 每拍 2 个八分音符
        for (let beat = 0; beat < 4; beat++) {
          p.append(new Note('C4', { duration: 0.5 }))
          p.append(new Note('E4', { duration: 0.5 }))
        }
        s.append(p)
        return s
      }}
    />
  )
}
