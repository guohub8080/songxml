import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Accent, Tenuto, Staccato, Staccatissimo, StrongAccent, DetachedLegato, BreathMark, Caesura } from 'songxml/engine'

export default function ArticulationsCase() {
  return (
    <CaseLayout
      title="装饰法（articulations）"
      description="各种演奏法记号：重音（accent）、保持音（tenuto）、跳音（staccato）、断奏（staccatissimo）、强重音、断连、呼吸记号、休止符。"
      build={() => {
        const s = new Score({ title: 'Articulations' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const notes: Array<[string, () => void]> = [
          ['C4', () => {}],
          ['D4', () => {}],
          ['E4', () => {}],
          ['F4', () => {}],
          ['G4', () => {}],
          ['A4', () => {}],
          ['B4', () => {}],
          ['C5', () => {}],
        ]
        const arts = [new Accent(), new Tenuto(), new Staccato(), new Staccatissimo(),
          new StrongAccent(), new DetachedLegato(), new BreathMark(), new Caesura()]
        notes.forEach(([n], i) => {
          const note = new Note(n, { duration: 1 })
          note.articulations.push(arts[i])
          p.append(note)
        })
        s.append(p)
        return s
      }}
    />
  )
}
