import { Environment } from '../enums'
import { prismaClient } from './client'
import type { Prisma } from '../generated/prisma/client'

export const getMessageBannerManagementWhereCondition = (
  environments: Environment[],
): Prisma.MessageBannerWhereInput => ({ environments: { hasSome: environments } })

export const getManagedMessageBanners = (environments: Environment[]) =>
  prismaClient.messageBanner.findMany({
    where: getMessageBannerManagementWhereCondition(environments),
    orderBy: { startDate: 'desc' },
  })

export const saveManagedMessageBanner = (
  environments: Environment[],
  { id, ...data }: Prisma.MessageBannerUncheckedCreateInput,
) =>
  id
    ? prismaClient.messageBanner.update({ where: { ...getMessageBannerManagementWhereCondition(environments), id }, data })
    : prismaClient.messageBanner.create({ data })

export const deleteManagedMessageBanner = (environments: Environment[], id: string) =>
  prismaClient.messageBanner.delete({ where: { ...getMessageBannerManagementWhereCondition(environments), id } })

export const getActiveMessageBannerWhere = (
  environment: Environment,
  now: Date = new Date(),
): Prisma.MessageBannerWhereInput => ({
  environments: { has: environment },
  startDate: { lte: now },
  endDate: { gte: now },
})

export const getActiveMessageBanners = (environment: Environment) =>
  prismaClient.messageBanner.findMany({
    where: getActiveMessageBannerWhere(environment),
    orderBy: { startDate: 'asc' },
  })
