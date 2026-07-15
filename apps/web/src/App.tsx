import { Routes, Route, Navigate } from 'react-router-dom'
import { Shell } from './components/layout/Shell'
import { Overview } from './pages/Overview'
import { LiveView } from './pages/LiveView'
import { StoryBoard } from './pages/StoryBoard'
import { StoryDetail } from './pages/StoryDetail'
import { Escalations } from './pages/Escalations'
import { Sessions } from './pages/Sessions'
import { SessionDetail } from './pages/SessionDetail'
import { Harnesses } from './pages/Harnesses'
import { DecisionLog } from './pages/DecisionLog'
import { ContextLibrary } from './pages/ContextLibrary'
import { Skills } from './pages/Skills'
import { GraphView } from './pages/GraphView'
import { Pulse } from './pages/Pulse'
import { Settings } from './pages/Settings'

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/overview" replace />} />
        <Route path="overview" element={<Overview />} />
        <Route path="live" element={<LiveView />} />
        <Route path="stories" element={<StoryBoard />} />
        <Route path="stories/:id" element={<StoryDetail />} />
        <Route path="escalations" element={<Escalations />} />
        <Route path="sessions" element={<Sessions />} />
        <Route path="sessions/:id" element={<SessionDetail />} />
        <Route path="harness" element={<Navigate to="/harness/connections" replace />} />
        <Route path="harness/connections" element={<Harnesses />} />
        <Route path="harness/context" element={<ContextLibrary />} />
        <Route path="harness/decisions" element={<DecisionLog />} />
        <Route path="harness/skills" element={<Skills />} />
        <Route path="graph" element={<GraphView />} />
        <Route path="pulse" element={<Pulse />} />
        <Route path="settings" element={<Settings />} />

        {/* legacy paths — keep old bookmarks/links working */}
        <Route path="harnesses" element={<Navigate to="/harness/connections" replace />} />
        <Route path="decisions" element={<Navigate to="/harness/decisions" replace />} />
        <Route path="context" element={<Navigate to="/harness/context" replace />} />
        <Route path="skills" element={<Navigate to="/harness/skills" replace />} />

        <Route
          path="*"
          element={<div style={{ padding: 32, color: 'var(--color-muted)' }}>Page not found</div>}
        />
      </Route>
    </Routes>
  )
}
