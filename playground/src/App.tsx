import { HashRouter, Routes, Route, NavLink, useParams, Navigate } from 'react-router-dom'
import { CASES } from './cases'
import type { CaseMeta } from './cases/types'

/**
 * Playground 主布局：HashRouter + 侧边栏案例列表（按 group 分组）+ 主区路由出口。
 */
export default function App() {
  // 按 group 分组
  const groups = new Map<string, CaseMeta[]>()
  for (const c of CASES) {
    if (!groups.has(c.group)) groups.set(c.group, [])
    groups.get(c.group)!.push(c)
  }

  return (
    <HashRouter>
      <div style={styles.page}>
        <aside style={styles.sidebar}>
          <h1 style={styles.title}>songxml</h1>
          <p style={styles.subtitle}>Playground</p>
          <nav style={styles.nav}>
            {[...groups.entries()].map(([group, cases]) => (
              <div key={group} style={styles.group}>
                <div style={styles.groupTitle}>{group}</div>
                {cases.map(c => (
                  <NavLink
                    key={c.id}
                    to={`/case/${c.id}`}
                    style={({ isActive }) => isActive ? styles.linkActive : styles.link}
                  >
                    {c.name}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <main style={styles.main}>
          <Routes>
            <Route path="/" element={<Navigate to={`/case/${CASES[0].id}`} replace />} />
            <Route path="/case/:id" element={<CaseRoute />} />
            <Route path="*" element={<Navigate to={`/case/${CASES[0].id}`} replace />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}

/** 根据 URL 的 :id 找到对应案例并渲染。 */
function CaseRoute() {
  const { id } = useParams<{ id: string }>()
  const meta = CASES.find(c => c.id === id)
  if (!meta) return <Navigate to={`/case/${CASES[0].id}`} replace />
  const CaseComponent = meta.component
  return (
    <div style={styles.caseContainer}>
      <CaseComponent />
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    display: 'flex',
    minHeight: '100vh',
    margin: 0,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    background: '#f8fafc',
    color: '#1e293b',
  },
  sidebar: {
    width: 220,
    flexShrink: 0,
    background: '#fff',
    borderRight: '1px solid #e2e8f0',
    padding: '20px 0',
    overflowY: 'auto',
  },
  title: { margin: '0 20px', fontSize: 18, color: '#0f172a' },
  subtitle: { margin: '2px 20px 16px', fontSize: 12, color: '#94a3b8' },
  nav: { display: 'flex', flexDirection: 'column' },
  group: { marginBottom: 12 },
  groupTitle: {
    padding: '6px 20px 4px',
    fontSize: 11,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: 600,
  },
  link: {
    display: 'block',
    padding: '7px 20px',
    fontSize: 13,
    color: '#475569',
    textDecoration: 'none',
  },
  linkActive: {
    display: 'block',
    padding: '7px 20px',
    fontSize: 13,
    color: '#2563eb',
    textDecoration: 'none',
    fontWeight: 600,
    background: '#eff6ff',
    borderRight: '3px solid #2563eb',
  },
  main: {
    flex: 1,
    minWidth: 0,
    padding: 28,
    overflowY: 'auto',
  },
  caseContainer: {
    background: '#fff',
    borderRadius: 8,
    padding: 28,
    border: '1px solid #e2e8f0',
    maxWidth: 1000,
  },
}
