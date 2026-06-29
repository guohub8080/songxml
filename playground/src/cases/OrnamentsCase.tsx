import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Trill, Mordent, InvertedMordent, Turn, InvertedTurn, Tremolo } from 'songxml/engine'

export default function OrnamentsCase() {
  return (
    <CaseLayout
      title="装饰音（ornaments）"
      description="装饰音记号：颤音（trill）、波音（mordent）、逆波音（inverted-mordent）、回音（turn）、逆回音（inverted-turn）、震音（tremolo）。"
      build={() => {
        const s = new Score({ title: 'Ornaments' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const orns = [new Trill(), new Mordent(), new InvertedMordent(), new Turn(),
          new InvertedTurn(), new Tremolo(), new Trill(), new Turn()]
        ;['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'].forEach((n, i) => {
          const note = new Note(n, { duration: 1 })
          note.expressions.push(orns[i])
          p.append(note)
        })
        s.append(p)
        return s
      }}
    />
  )
}
