import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, Repeat, TimeSignature } from 'songxml/engine'

export default function RepeatCase() {
  return (
    <CaseLayout
      title="反复记号"
      description="反复开始（forward）和反复结束（backward）记号，标记需要重复演奏的乐段。"
      build={() => {
        const s = new Score({ title: 'Repeat' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Repeat('start'))
        p.append(new Note('C4', { duration: 1 }))
        p.append(new Note('D4', { duration: 1 }))
        p.append(new Note('E4', { duration: 1 }))
        p.append(new Note('F4', { duration: 1 }))
        p.append(new Repeat('end'))
        s.append(p)
        return s
      }}
    />
  )
}
