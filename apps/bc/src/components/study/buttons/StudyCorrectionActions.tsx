'use client'

import { setCorrectionArchived } from '@/services/serverFunctions/archiveCorrection'
import { useToast } from '@abc-transitionbascarbone/common/ui'
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined'
import LibraryAddOutlinedIcon from '@mui/icons-material/LibraryAddOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined'
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined'
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'
import RecoverCorrectionModal from './RecoverCorrectionModal'
import ShareStudyCorrectionButton from './ShareStudyCorrectionButton'

interface Props {
  studyId: string
  isCorrection: boolean
  archived: boolean
  canArchive: boolean
}

const StudyCorrectionActions = ({ studyId, isCorrection, archived, canArchive }: Props) => {
  const t = useTranslations('study')
  const tCommon = useTranslations('common')
  const router = useRouter()
  const { showErrorToast, showSuccessToast } = useToast()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [recoverOpen, setRecoverOpen] = useState(false)
  const [loading, startTransition] = useTransition()
  const menuId = useId()

  const toggleArchive = () => {
    setAnchor(null)
    startTransition(async () => {
      try {
        const result = await setCorrectionArchived({ studyId, archived: !archived })
        if (!result.success) {
          showErrorToast(tCommon('error'))
          return
        }
        showSuccessToast(t(archived ? 'unarchivedSuccess' : 'archivedSuccess'))
        router.refresh()
      } catch (error) {
        console.error('Could not update study archive', error)
        showErrorToast(tCommon('error'))
      }
    })
  }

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
              disabled={loading}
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
            {canArchive && (
              <Tooltip title={t('archiveDescription')} placement="left">
                <MenuItem onClick={toggleArchive}>
                  <ListItemIcon>
                    {archived ? <UnarchiveOutlinedIcon fontSize="small" /> : <ArchiveOutlinedIcon fontSize="small" />}
                  </ListItemIcon>
                  <ListItemText>{t(archived ? 'unarchive' : 'archive')}</ListItemText>
                </MenuItem>
              </Tooltip>
            )}
          </Menu>
          <RecoverCorrectionModal
            studyId={studyId}
            label={`recover-correction-${menuId}`}
            open={recoverOpen}
            canArchive={canArchive}
            onClose={() => setRecoverOpen(false)}
          />
        </>
      )}
    />
  )
}

export default StudyCorrectionActions
