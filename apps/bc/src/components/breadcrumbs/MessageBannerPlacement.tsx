'use client'

import { Box } from '@mui/material'
import type { Dispatch, SetStateAction } from 'react'
import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'

type BannerPosition = 'breadcrumb' | 'study'

interface BannerTargetContextValue {
  breadcrumb: Dispatch<SetStateAction<HTMLDivElement | null>>
  study: Dispatch<SetStateAction<HTMLDivElement | null>>
}

const BannerTargetContext = createContext<BannerTargetContextValue | null>(null)

export const useMessageBannerTarget = (position: BannerPosition) => useContext(BannerTargetContext)?.[position] ?? null

export const StudyMessageBannerTarget = () => {
  const setStudyTarget = useMessageBannerTarget('study')
  return <div ref={setStudyTarget} />
}

interface Props {
  banners: React.ReactNode
  children: React.ReactNode
  className: string
}

const MessageBannerPlacement = ({ banners, children, className }: Props) => {
  const [breadcrumbTarget, setBreadcrumbTarget] = useState<HTMLDivElement | null>(null)
  const [studyTarget, setStudyTarget] = useState<HTMLDivElement | null>(null)
  const [fallbackTarget, setFallbackTarget] = useState<HTMLDivElement | null>(null)
  const target = breadcrumbTarget ?? studyTarget ?? fallbackTarget

  return (
    <BannerTargetContext.Provider value={{ breadcrumb: setBreadcrumbTarget, study: setStudyTarget }}>
      <Box component="main" className={className}>
        <div ref={setFallbackTarget} />
        {children}
      </Box>
      {target && createPortal(banners, target)}
    </BannerTargetContext.Provider>
  )
}

export default MessageBannerPlacement
