'use client'

import { Box } from '@mui/material'

interface Props {
  banners: React.ReactNode
  children: React.ReactNode
  className: string
}

const MessageBannerPlacement = ({ banners, children, className }: Props) => {
  return (
    <Box component="main" className={className}>
      {banners}
      {children}
    </Box>
  )
}

export default MessageBannerPlacement
