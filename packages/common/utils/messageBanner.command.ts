import { Environment, MessageBannerSeverity } from '@abc-transitionbascarbone/common/db/enums'
import { z } from 'zod'

export const messageBannerEnvironments: Environment[] = Object.values(Environment)

export const CommonMessageBannerCommandValidation = z
  .object({
    id: z.uuid().optional(),
    message: z.string().trim().min(1),
    severity: z.enum(MessageBannerSeverity),
    environments: z.array(z.enum(Environment)).min(1),
    startDate: z.date(),
    endDate: z.date(),
  })
  .refine((data) => data.endDate > data.startDate, {
    path: ['endDate'],
    message: 'endDateBeforeStartDate',
  })

export type MessageBannerCommand = z.infer<typeof CommonMessageBannerCommandValidation>
