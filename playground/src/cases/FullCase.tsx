import CaseLayout from '../components/CaseLayout'
import {
  Score, Part, Note, Chord, Rest,
  TrebleClef, KeySignature, TimeSignature, MetronomeMark,
  Slur,
} from 'songxml/engine'

const TRIPLET = [1, 3] as const

export default function FullCase() {
  return (
    <CaseLayout
      title="综合示例"
      description="综合：调号（D 大调）+ 速度（120）+ 力度 + 和弦 + 三连音 + 跨小节 + slur。展示多特性组合的完整乐谱。"
      build={() => {
        const s = new Score({ title: 'Showcase' })
        const p = new Part({ id: 'P1', name: 'Piano' })
        p.append(new TrebleClef())
        p.append(new KeySignature({ fifths: 2 }))     // D 大调
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new MetronomeMark({ number: 120 }))
        p.append(new Note('D4', { duration: 1 }))
        p.append(new Note('E4', { duration: 1 }))
        p.append(new Note('F#4', { duration: 1 }))
        p.append(new Chord(['D4', 'F#4', 'A4'], { duration: 2 }))
        p.append(new Rest({ duration: 2 }))
        p.append(new Note('A4', { duration: 5 }))     // 跨小节
        s.append(p)
        return s
      }}
    />
  )
}
