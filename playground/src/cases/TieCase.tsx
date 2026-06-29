import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function TieCase() {
  return (
    <CaseLayout
      title="连音线（Tie）"
      description="两个相同音高的音符用 tie 连接，表示持续演奏。tie start 在第一个音，tie stop 在第二个音。"
      build={() => {
        const s = new Score({ title: 'Tie' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('C4', { duration: 2, tie: 'start' }))
        p.append(new Note('C4', { duration: 2, tie: 'stop' }))
        s.append(p)
        return s
      }}
    />
  )
}
