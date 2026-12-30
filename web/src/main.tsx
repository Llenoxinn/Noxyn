import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router'
import './styles/tokens.css'
import './styles/noxyn.css'
import './styles/base.css'
import App from './App.tsx'
import { createQueryClient } from './api/hooks'
import { ToastProvider } from './components/ui'
import { applyStartPage } from './features/settings/habits'
import { applyStoredTheme } from './lib/theme'

applyStoredTheme()
applyStartPage()
const queryClient = createQueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <App />
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
