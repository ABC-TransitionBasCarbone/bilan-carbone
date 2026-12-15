'use client'

import { Box } from '@mui/material'
import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'

const BreadcrumbTargetContext = createContext<((target: HTMLDivElement | null) => void) | null>(null)

export const useMessageBannerTarget = () => useContext(BreadcrumbTargetContext)

interface Props {
  banners: React.ReactNode
  children: React.ReactNode
  className: string
}

const MessageBannerPlacement = ({ banners, children, className }: Props) => {
  const [breadcrumbTarget, setBreadcrumbTarget] = useState<HTMLDivElement | null>(null)
  const [fallbackTarget, setFallbackTarget] = useState<HTMLDivElement | null>(null)
  const target = breadcrumbTarget ?? fallbackTarget

  return (
    <BreadcrumbTargetContext.Provider value={setBreadcrumbTarget}>
      <Box component="main" className={className}>
        <div ref={setFallbackTarget} />
        {children}
      </Box>
      {target && createPortal(banners, target)}
    </BreadcrumbTargetContext.Provider>
  )
}

export default MessageBannerPlacement
