import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Ottava } from 'songxml/engine'

export default function OttavaCase() {
  return (
    <CaseLayout
      title="八度移位（Ottava）"
      description="8va 八度移位记号，将音符实际音高移高八度演奏。导出为 <octave-shift>。"
      build={() => {
        const s = new Score({ title: 'Ottava' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const n1 = new Note('C5', { duration: 2 })
        const n2 = new Note('D5', { duration: 2 })
        p.append(n1)
        p.append(n2)
        p.insert(0, new Ottava('8va', [n1, n2]))
        s.append(p)
        return s
      }}
    />
  )
}
