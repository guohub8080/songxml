import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Glissando } from 'songxml/engine'

export default function GlissandoCase() {
  return (
    <CaseLayout
      title="滑音（Glissando）"
      description="滑音记号，从一个音滑动到另一个音。导出为 <glissando type='start/stop'>。"
      build={() => {
        const s = new Score({ title: 'Glissando' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const n1 = new Note('C4', { duration: 2 })
        const n2 = new Note('C5', { duration: 2 })
        p.append(n1)
        p.append(n2)
        p.insert(0, new Glissando([n1, n2]))
        s.append(p)
        return s
      }}
    />
  )
}
