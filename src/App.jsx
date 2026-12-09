import ThemeToggle from './components/ThemeToggle.jsx';
import AuthBar from './components/AuthBar.jsx';
import TabBar from './components/TabBar.jsx';
import TabPanel from './components/TabPanel.jsx';
import AppealDraftPanel from './components/AppealDraftPanel.jsx';
import { useEvidenceMcp } from './hooks/useEvidenceMcp.js';
import { useSupportMcp } from './hooks/useSupportMcp.js';
import { useAgentToolkit } from './agent/webmcpRegistry.js';

// App reads NO state (dispatch only) → never re-renders; agent tools registered once here
export default function App() {
  useEvidenceMcp();
  useSupportMcp();
  useAgentToolkit();

  return (
    <div className="app-shell">
      <ThemeToggle />
      <header className="app-header">
        <h1 className="app-title">#JusticeForHimassTanVuu</h1>
        <p className="app-subtitle">UIT S3T · Lab 5 Evidence Dashboard</p>
        <AuthBar />
        <TabBar />
      </header>
      <main className="app-main">
        <AppealDraftPanel />
        <TabPanel />
      </main>
    </div>
  );
}