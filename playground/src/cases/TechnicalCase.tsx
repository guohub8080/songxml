import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, UpBow, DownBow, Harmonic, OpenString, SnapPizzicato, Fingering } from 'songxml/engine'

export default function TechnicalCase() {
  return (
    <CaseLayout
      title="技术记号（technical）"
      description="弦乐技术记号：上弓（up-bow）、下弓（down-bow）、泛音（harmonic）、空弦（open-string）、拨弦（snap-pizzicato）、指法（fingering）。"
      build={() => {
        const s = new Score({ title: 'Technical' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const techs = [new UpBow(), new DownBow(), new Harmonic(), new OpenString(),
          new SnapPizzicato(), new Fingering(), new UpBow(), new DownBow()]
        ;['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5'].forEach((n, i) => {
          const note = new Note(n, { duration: 1 })
          note.articulations.push(techs[i])
          p.append(note)
        })
        s.append(p)
        return s
      }}
    />
  )
}
