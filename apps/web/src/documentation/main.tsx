import { createRoot } from 'react-dom/client'
import { Portal } from './Portal'
import './portal.css'

import.meta.hot?.on('pdt:documentation-changed', () => window.location.reload())

createRoot(document.getElementById('root')!).render(<Portal />)
