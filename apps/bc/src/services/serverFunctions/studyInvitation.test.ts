import type { AccountWithUser } from '@/types/account.types'
import { Environment, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import {
  sendActiveUserOnStudyInvitationEmail,
  sendPendingStudyInvitationApprovalEmail,
} from '@abc-transitionbascarbone/common/services/email/email'
import { updateUserResetToken } from '@abc-transitionbascarbone/common/services/serverFunctions/user'
import { DAY } from '@abc-transitionbascarbone/common/utils'
import { STUDY_INVITATION_ACTIVATION_PURPOSE } from '@abc-transitionbascarbone/common/utils/userTokens'
import { expect } from '@jest/globals'
import { sendInvitation } from './studyInvitation'

jest.mock('@abc-transitionbascarbone/common/services/serverFunctions/user', () => ({
  updateUserResetToken: jest.fn(),
}))

jest.mock('server-only', () => ({}))

jest.mock('@abc-transitionbascarbone/common/services/email/email', () => ({
  sendActiveUserOnStudyInvitationEmail: jest.fn(),
  sendPendingStudyInvitationApprovalEmail: jest.fn(),
  sendContributorInvitationEmail: jest.fn(),
  sendNewContributorInvitationEmail: jest.fn(),
  sendNewUserOnStudyInvitationEmail: jest.fn(),
  sendUserOnStudyInvitationEmail: jest.fn(),
}))

const mockUpdateUserResetToken = updateUserResetToken as jest.Mock
const mockSendActiveUserOnStudyInvitationEmail = sendActiveUserOnStudyInvitationEmail as jest.Mock
const mockSendPendingStudyInvitationApprovalEmail = sendPendingStudyInvitationApprovalEmail as jest.Mock
const study = { id: 'study-id', name: 'Study name' } as Parameters<typeof sendInvitation>[1]
const organization = { name: 'Organization' } as Parameters<typeof sendInvitation>[2]
const creator = { firstName: 'Study', lastName: 'Owner' } as Parameters<typeof sendInvitation>[3]

describe('sendInvitation', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUpdateUserResetToken.mockResolvedValue('signed-token')
  })

  it('sends an active-user token only to the email address bound into it', async () => {
    const account = {
      id: 'target-account-id',
      status: UserStatus.VALIDATED,
      user: { email: 'account-owner@example.com', firstName: 'Contributor' },
    } as AccountWithUser

    await sendInvitation('caller-supplied@example.com', study, organization, creator, '', Environment.CUT, account, [
      Environment.BC,
    ])

    const [recipient] = mockSendActiveUserOnStudyInvitationEmail.mock.calls[0]
    expect(recipient).toBe('account-owner@example.com')
    expect(mockUpdateUserResetToken).toHaveBeenCalledWith('account-owner@example.com', DAY, {
      accountId: 'target-account-id',
      purpose: STUDY_INVITATION_ACTIVATION_PURPOSE,
    })
  })

  it('issues active-user invitations through the user reset-token flow', async () => {
    const firstAccount = {
      id: 'first-account-id',
      status: UserStatus.VALIDATED,
      user: { email: 'first@example.com', firstName: 'First' },
    } as AccountWithUser
    const secondAccount = {
      id: 'second-account-id',
      status: UserStatus.VALIDATED,
      user: { email: 'second@example.com', firstName: 'Second' },
    } as AccountWithUser

    await sendInvitation(firstAccount.user.email, study, organization, creator, '', Environment.CUT, firstAccount, [
      Environment.BC,
    ])
    await sendInvitation(secondAccount.user.email, study, organization, creator, '', Environment.TILT, secondAccount, [
      Environment.BC,
    ])

    expect(mockUpdateUserResetToken).toHaveBeenNthCalledWith(1, 'first@example.com', DAY, {
      accountId: 'first-account-id',
      purpose: STUDY_INVITATION_ACTIVATION_PURPOSE,
    })
    expect(mockUpdateUserResetToken).toHaveBeenNthCalledWith(2, 'second@example.com', DAY, {
      accountId: 'second-account-id',
      purpose: STUDY_INVITATION_ACTIVATION_PURPOSE,
    })
  })

  it('keeps pending-account invitations in the approval flow', async () => {
    const account = {
      id: 'pending-account-id',
      status: UserStatus.PENDING_REQUEST,
      user: { email: 'pending@example.com', firstName: 'Pending' },
    } as AccountWithUser

    await sendInvitation('caller-supplied@example.com', study, organization, creator, '', Environment.CUT, account, [
      Environment.BC,
    ])

    expect(mockSendPendingStudyInvitationApprovalEmail).toHaveBeenCalledWith(
      'pending@example.com',
      'Pending',
      'Study name',
      'Organization',
      Environment.CUT,
    )
    expect(mockUpdateUserResetToken).not.toHaveBeenCalled()
    expect(mockSendActiveUserOnStudyInvitationEmail).not.toHaveBeenCalled()
  })
})
