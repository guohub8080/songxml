import ScoreViewer from './ScoreViewer'
import type { Score } from 'songxml/engine'

interface CaseLayoutProps {
  title: string
  description: string
  build: () => Score
}

/**
 * 案例页统一布局：标题 + 说明 + ScoreViewer。
 * 各案例组件只需提供 build 函数。
 */
export default function CaseLayout({ title, description, build }: CaseLayoutProps) {
  return (
    <div>
      <h2 style={{ margin: '0 0 4px', fontSize: 18, color: '#0f172a' }}>{title}</h2>
      <p style={{ margin: '0 0 20px', fontSize: 14, color: '#64748b', lineHeight: 1.6 }}>{description}</p>
      <ScoreViewer build={build} />
    </div>
  )
}
