import { createContext } from 'react'
import type { PortalContextValue } from './portalContextValue'

export const PortalContext = createContext<PortalContextValue | null>(null)
