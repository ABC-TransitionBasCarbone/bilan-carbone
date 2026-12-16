import { reCreateBegesRules } from '@/db/exports'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'

reCreateBegesRules(prismaClient)
