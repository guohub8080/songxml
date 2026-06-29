import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TrebleClef, BassClef, TimeSignature } from 'songxml/engine'

export default function MultiPartCase() {
  return (
    <CaseLayout
      title="二声部（多 Part）"
      description="两个 Part（小提琴 + 大提琴），各自独立的谱号和音符。Score 容纳多个 Part，导出为 MusicXML 的多个 <part>。对照 music21 验证：part 数、各 part 音符数、part-list 完全一致。"
      build={() => {
        const s = new Score({ title: 'Two Parts' })

        // Part 1：小提琴（高音谱号）
        const p1 = new Part({ id: 'P1', name: 'Violin' })
        p1.append(new TrebleClef())
        p1.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p1.append(new Note('E4', { duration: 1 }))
        p1.append(new Note('G4', { duration: 1 }))
        p1.append(new Note('A4', { duration: 1 }))
        p1.append(new Note('G4', { duration: 1 }))

        // Part 2：大提琴（低音谱号）
        const p2 = new Part({ id: 'P2', name: 'Cello' })
        p2.append(new BassClef())
        p2.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p2.append(new Note('C3', { duration: 2 }))
        p2.append(new Note('G2', { duration: 2 }))

        s.append(p1)
        s.append(p2)
        return s
      }}
    />
  )
}
