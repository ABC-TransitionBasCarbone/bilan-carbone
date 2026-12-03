import { prismaClient } from '@abc-transitionbascarbone/common/db/client'

export const getExportRules = () => prismaClient.exportRule.findMany()
