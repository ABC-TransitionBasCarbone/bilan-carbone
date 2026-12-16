import type { TrajectoryWithObjectives } from '@/types/trajectory.types'
import { Prisma, TrajectoryType } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'

export const createTrajectoryWithObjectives = async (data: Prisma.TrajectoryCreateInput) => {
  return prismaClient.trajectory.create({
    data,
    include: {
      objectives: {
        orderBy: {
          targetYear: 'asc',
        },
      },
    },
  })
}

export const getTrajectoryById = async (id: string): Promise<TrajectoryWithObjectives | null> => {
  return prismaClient.trajectory.findUnique({
    where: { id },
    include: {
      objectives: {
        orderBy: {
          targetYear: 'asc',
        },
      },
    },
  })
}

export const getTrajectoriesByTransitionPlanId = async (
  transitionPlanId: string,
): Promise<TrajectoryWithObjectives[]> => {
  return prismaClient.trajectory.findMany({
    where: { transitionPlanId },
    include: {
      objectives: {
        orderBy: {
          targetYear: 'asc',
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  })
}

export const hasTrajectory = async (transitionPlanId: string): Promise<boolean> => {
  const count = await prismaClient.trajectory.count({
    where: { transitionPlanId },
  })
  return count > 0
}

export const deleteTrajectory = async (id: string): Promise<void> => {
  await prismaClient.trajectory.delete({
    where: { id },
  })
}

export const updateTrajectoryType = async (
  trajectoryId: string,
  type: TrajectoryType,
  referenceYear: number | null,
  tx: Prisma.TransactionClient,
) => {
  return tx.trajectory.update({
    where: { id: trajectoryId },
    data: { type, referenceYear },
  })
}

export const getOldestPastStudyYear = async (
  transitionPlanId: string,
  tx: Prisma.TransactionClient,
): Promise<number> => {
  const [linkedStudies, externalStudies, study] = await Promise.all([
    tx.transitionPlanStudy.findMany({
      where: { transitionPlanId },
      include: { study: { select: { startDate: true } } },
    }),
    tx.externalStudy.findMany({
      where: { transitionPlanId },
      select: { date: true },
    }),
    tx.study.findFirst({ where: { transitionPlan: { id: transitionPlanId } }, select: { startDate: true } }),
  ])

  if (!study) {
    throw new Error(`No study found for transition plan ${transitionPlanId}`)
  }

  const years = [
    ...linkedStudies.map((s) => s.study.startDate.getFullYear()),
    ...externalStudies.map((s) => s.date.getFullYear()),
  ]

  return years.length > 0 ? Math.min(...years) : study.startDate.getFullYear()
}

export const getTrajectoryTypeAndRefYear = async (trajectoryId: string, tx: Prisma.TransactionClient) => {
  return tx.trajectory.findUnique({
    where: { id: trajectoryId },
    select: { type: true, referenceYear: true },
  })
}
