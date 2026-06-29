import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TrebleClef, BassClef, AltoClef, TenorClef, TimeSignature } from 'songxml/engine'

export default function ClefsCase() {
  return (
    <CaseLayout
      title="各种谱号"
      description="高音（G）、低音（F）、中音（C3）、次中音（C4）谱号。不同谱号影响音符在五线谱上的位置。"
      build={() => {
        const s = new Score({ title: 'Clefs' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new TrebleClef())
        p.append(new Note('C4', { duration: 4 }))
        p.append(new BassClef())
        p.append(new Note('C3', { duration: 4 }))
        p.append(new AltoClef())
        p.append(new Note('C4', { duration: 4 }))
        p.append(new TenorClef())
        p.append(new Note('C4', { duration: 4 }))
        s.append(p)
        return s
      }}
    />
  )
}
