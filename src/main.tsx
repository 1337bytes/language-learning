import React from 'react'
import { createRoot } from 'react-dom/client'
import '@loom/primitives/primitives.css'
import '../generated/tokens.css'
import './styles.css'
import { Startup } from './Startup'

createRoot(document.getElementById('root')!).render(<React.StrictMode><Startup /></React.StrictMode>)
