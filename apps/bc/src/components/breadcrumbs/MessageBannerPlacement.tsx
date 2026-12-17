'use client'

import { Box } from '@mui/material'
import { createContext, useContext, useLayoutEffect, useState } from 'react'

type BannerPosition = 'breadcrumb' | 'study'

interface BannerPlacement {
  banners: React.ReactNode
  position: BannerPosition | 'dashboard'
  setPresent: Record<BannerPosition, (present: boolean) => void>
}

const BannerPlacementContext = createContext<BannerPlacement | null>(null)

export const useMessageBanners = (position: BannerPosition) => {
  const placement = useContext(BannerPlacementContext)
  const setPresent = placement?.setPresent[position]

  useLayoutEffect(() => {
    if (setPresent) {
      setPresent(true)
      return () => setPresent(false)
    }
  }, [setPresent])

  return placement?.position === position ? placement.banners : null
}

export const StudyMessageBannerTarget = () => useMessageBanners('study')

interface Props {
  banners: React.ReactNode
  children: React.ReactNode
  className: string
}

const MessageBannerPlacement = ({ banners, children, className }: Props) => {
  const [hasBreadcrumb, setHasBreadcrumb] = useState(false)
  const [hasStudy, setHasStudy] = useState(false)
  const position = hasBreadcrumb ? 'breadcrumb' : hasStudy ? 'study' : 'dashboard'

  return (
    <BannerPlacementContext.Provider
      value={{ banners, position, setPresent: { breadcrumb: setHasBreadcrumb, study: setHasStudy } }}
    >
      <Box component="main" className={className}>
        {position === 'dashboard' && banners}
        {children}
      </Box>
    </BannerPlacementContext.Provider>
  )
}

export default MessageBannerPlacement
