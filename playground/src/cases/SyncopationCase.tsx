import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function SyncopationCase() {
  return (
    <CaseLayout
      title="切分音"
      description="切分节奏：四分 + 八分 + 四分（跨拍切分），弱拍上的长音制造节奏张力。"
      build={() => {
        const s = new Score({ title: 'Syncopation' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('C4', { duration: 1 }))
        p.append(new Note('D4', { duration: 0.5 }))
        p.append(new Note('E4', { duration: 1 }))
        p.append(new Note('F4', { duration: 1 }))
        p.append(new Note('G4', { duration: 0.5 }))
        s.append(p)
        return s
      }}
    />
  )
}
