import CaseLayout from '../components/CaseLayout'
import { Score, Part, Chord, Rest, TimeSignature } from 'songxml/engine'

export default function ChordCase() {
  return (
    <CaseLayout
      title="和弦"
      description="C-E-G 和 F-A-C 大三和弦，展平和弦为多个 <note>（首音无 <chord/>，其余带）。"
      build={() => {
        const s = new Score({ title: 'Chord' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Chord(['C4', 'E4', 'G4'], { duration: 2 }))
        p.append(new Rest({ duration: 2 }))
        p.append(new Chord(['F4', 'A4', 'C5'], { duration: 2 }))
        p.append(new Rest({ duration: 2 }))
        s.append(p)
        return s
      }}
    />
  )
}
