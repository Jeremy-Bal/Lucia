import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { GoogleLogin } from './GoogleLogin.tsx'
import './style/main.scss'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <GoogleLogin />
  </StrictMode>,
)
