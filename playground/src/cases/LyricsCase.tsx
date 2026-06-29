import CaseLayout from '../components/CaseLayout'
import { Score, Part, Note, TimeSignature } from 'songxml/engine'

export default function LyricsCase() {
  return (
    <CaseLayout
      title="歌词"
      description="每个音符附带歌词，展示歌词（lyric）的导出。"
      build={() => {
        const s = new Score({ title: 'Lyrics' })
        const p = new Part({ id: 'P1' })
        p.append(new TimeSignature({ beats: 4, beatType: 4 }))
        p.append(new Note('C4', { duration: 1, lyric: '你' }))
        p.append(new Note('D4', { duration: 1, lyric: '好' }))
        p.append(new Note('E4', { duration: 1, lyric: '世' }))
        p.append(new Note('F4', { duration: 1, lyric: '界' }))
        s.append(p)
        return s
      }}
    />
  )
}
