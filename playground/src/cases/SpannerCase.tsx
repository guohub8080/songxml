import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature, Slur, Crescendo } from 'songxml/engine'

export default function SpannerCase() {
  return (
    <CaseLayout
      title="连音线 + 渐强（spanner）"
      description="slur（连音线）跨三个音符，crescendo（渐强）跨整段。展示 spanner 双向关联（getSpannerSites）+ MusicXML 导出（slur 进 notations，wedge 进 direction）。"
      build={() => {
        const s = new Score({ title: 'Slur & Crescendo' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        const n1 = new Note('C4', { duration: 1 })
        const n2 = new Note('D4', { duration: 1 })
        const n3 = new Note('E4', { duration: 1 })
        const n4 = new Note('F4', { duration: 1 })
        p.append(n1); p.append(n2); p.append(n3); p.append(n4)
        p.insert(0, new Slur([n1, n3]))           // C-D-E 连音线
        p.insert(0, new Crescendo([n1, n4]))      // 整小节渐强
        s.append(p)
        return s
      }}
    />
  )
}
