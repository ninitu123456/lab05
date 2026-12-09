import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/theme.css'
import './styles/evidence.css'
import './styles/reels.css'
import './styles/ticker.css'
import './styles/endorse.css'
import './styles/auth.css'
import './styles/chat.css'
import './styles/composer.css'
import './styles/hud.css'
import './styles/case.css'
import './styles/appeal.css'
import './styles/ChatWorkspace.css'
import App from './App.jsx'
import { AppProvider } from './context/AppProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
)