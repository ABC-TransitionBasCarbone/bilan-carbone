import { reCreateGHGPRules } from '@/db/exports'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'

reCreateGHGPRules(prismaClient)
