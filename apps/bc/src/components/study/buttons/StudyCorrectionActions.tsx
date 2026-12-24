'use client'

import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined'
import LibraryAddOutlinedIcon from '@mui/icons-material/LibraryAddOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined'
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import ShareStudyCorrectionButton from './ShareStudyCorrectionButton'

interface Props {
  studyId: string
  isCorrection: boolean
}

const StudyCorrectionActions = ({ studyId, isCorrection }: Props) => {
  const t = useTranslations('study')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const menuId = useId()

  return (
    <ShareStudyCorrectionButton
      studyId={studyId}
      renderTrigger={(openShare) => (
        <>
          <Tooltip title={t('actionsMenu')}>
            <IconButton
              aria-label={t('actionsMenu')}
              aria-controls={anchor ? menuId : undefined}
              aria-expanded={!!anchor}
              aria-haspopup="menu"
              data-testid="study-actions-menu"
              onClick={(event) => setAnchor(event.currentTarget)}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
          <Menu id={menuId} anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
            <MenuItem
              onClick={() => {
                setAnchor(null)
                openShare()
              }}
            >
              <ListItemIcon>
                <ShareOutlinedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>{t('shareCorrection')}</ListItemText>
            </MenuItem>
            {isCorrection && (
              <MenuItem disabled>
                <ListItemIcon>
                  <LibraryAddOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText>{t('recoverCorrectionUnavailable')}</ListItemText>
              </MenuItem>
            )}
            {isCorrection && (
              <MenuItem disabled>
                <ListItemIcon>
                  <ArchiveOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText>{t('archiveUnavailable')}</ListItemText>
              </MenuItem>
            )}
          </Menu>
        </>
      )}
    />
  )
}

export default StudyCorrectionActions
