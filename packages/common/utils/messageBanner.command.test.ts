import { Environment, MessageBannerSeverity } from '@abc-transitionbascarbone/common/db/enums'
import { CommonMessageBannerCommandValidation } from './messageBanner.command'

const command = {
  message: 'Maintenance',
  environments: [Environment.BC],
  startDate: new Date('2026-11-17T10:00:00Z'),
  endDate: new Date('2026-11-18T10:00:00Z'),
}

it.each(Object.values(MessageBannerSeverity))('accepts severity %s', (severity) => {
  expect(CommonMessageBannerCommandValidation.safeParse({ ...command, severity }).success).toBe(true)
})

it('rejects unknown severity values', () => {
  expect(CommonMessageBannerCommandValidation.safeParse({ ...command, severity: 'unknown' }).success).toBe(false)
})
