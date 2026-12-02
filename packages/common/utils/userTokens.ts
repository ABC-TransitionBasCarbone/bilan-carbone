import 'server-only'

import { createHash, randomBytes } from 'node:crypto'

export const STUDY_INVITATION_ACTIVATION_PURPOSE = 'study-invitation-activation'

export const generateResetToken = () => randomBytes(32).toString('hex')

export const hashResetToken = (resetToken: string) => createHash('sha256').update(resetToken).digest('hex')
