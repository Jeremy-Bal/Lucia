import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleLogin } from './GoogleLogin.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* <App /> */}
    <GoogleLogin />
  </StrictMode>,
)
