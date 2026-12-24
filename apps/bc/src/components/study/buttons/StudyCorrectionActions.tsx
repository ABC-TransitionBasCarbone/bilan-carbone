'use client'

import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined'
import LibraryAddOutlinedIcon from '@mui/icons-material/LibraryAddOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined'
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import RecoverCorrectionModal from './RecoverCorrectionModal'
import ShareStudyCorrectionButton from './ShareStudyCorrectionButton'

interface Props {
  studyId: string
  isCorrection: boolean
}

const StudyCorrectionActions = ({ studyId, isCorrection }: Props) => {
  const t = useTranslations('study')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [recoverOpen, setRecoverOpen] = useState(false)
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
              <MenuItem
                aria-haspopup="dialog"
                onClick={() => {
                  setAnchor(null)
                  setRecoverOpen(true)
                }}
              >
                <ListItemIcon>
                  <LibraryAddOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText>{t('recoverCorrection.title')}</ListItemText>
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
          <RecoverCorrectionModal
            studyId={studyId}
            label={`recover-correction-${menuId}`}
            open={recoverOpen}
            onClose={() => setRecoverOpen(false)}
          />
        </>
      )}
    />
  )
}

export default StudyCorrectionActions
