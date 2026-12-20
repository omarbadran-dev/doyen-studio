import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { SettingsProvider } from './settings'
import Crash from './ui/Crash'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Crash>
      <SettingsProvider>
        <App />
      </SettingsProvider>
    </Crash>
  </React.StrictMode>,
)
