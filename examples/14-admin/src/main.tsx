import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { seed } from './api'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@openwizard/devtools/style.css'
import './styles.css'

const root = document.getElementById('root')
if (root === null) throw new Error('#root not found')
await seed()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
