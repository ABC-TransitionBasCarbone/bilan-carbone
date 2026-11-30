'use server'

import { getStudyStartDate } from '@/db/study'
import {
  createTrajectoryWithObjectives as dbCreateTrajectoryWithObjectives,
  deleteTrajectory as dbDeleteTrajectory,
  updateTrajectoryWithObjectives as dbUpdateTrajectoryWithObjectives,
  getTrajectoriesByTransitionPlanId,
  getTransitionPlanById,
  studyHasObjectives,
} from '@/db/transitionPlan'
import { TrajectoryWithObjectivesAndScope } from '@/types/trajectory.types'
import { withServerResponse } from '@/utils/serverResponse'
import { getDefaultObjectivesForTrajectoryType } from '@/utils/trajectory'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { TrajectoryType } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import type { ApiResponse } from '@abc-transitionbascarbone/common/utils/serverResponse'
import { hasEditAccessOnStudy, hasReadAccessOnStudy } from '../permissions/study'
import { SectorPercentages } from './trajectory.command'

type TrajectoryValidationInput = {
  referenceYear?: number | null
  sectorPercentages?: SectorPercentages | null
  type?: TrajectoryType
}

const validateTrajectoryInput = async (input: TrajectoryValidationInput, studyId: string): Promise<void> => {
  const { referenceYear, sectorPercentages, type } = input

  // Only validate referenceYear for custom trajectories (SBTi/SNBC have fixed reference years that can be higher than the study year)
  const isCustom = type === TrajectoryType.CUSTOM
  if (isCustom && referenceYear !== undefined && referenceYear !== null) {
    const studyStartDate = await getStudyStartDate(studyId)
    if (studyStartDate) {
      const studyYear = studyStartDate.getUTCFullYear()
      if (referenceYear > studyYear) {
        throw new Error('referenceYearMustBeBeforeOrEqualToStudyYear')
      }
    }
  }

  if (type === TrajectoryType.SNBC_SECTORAL) {
    if (!sectorPercentages) {
      throw new Error('sectorPercentagesRequired')
    }

    const total = Object.values(sectorPercentages).reduce((sum, val) => sum + val, 0)
    if (total > 100) {
      throw new Error('sectorPercentagesTotalExceeds100')
    }
  }
}

export interface CreateTrajectoryInput {
  transitionPlanId: string
  name: string
  description?: string
  type: TrajectoryType
  referenceYear?: number | null
  sectorPercentages?: SectorPercentages | null
  isDefault?: boolean
  objectives?: {
    name?: string
    targetYear: number
    reductionRate: number
  }[]
}

export interface UpdateTrajectoryInput {
  name?: string
  description?: string
  type?: TrajectoryType
  referenceYear?: number | null
  sectorPercentages?: SectorPercentages | null
  objectives?: Array<{ id?: string; name?: string; targetYear: number; reductionRate: number }>
}

export const createTrajectoryWithObjectives = async (input: CreateTrajectoryInput) =>
  withServerResponse('createTrajectoryWithObjectives', async () => {
    const transitionPlan = await getTransitionPlanById(input.transitionPlanId)
    if (!transitionPlan) {
      throw new Error('Transition plan not found')
    }

    const hasEditAccess = await hasEditAccessOnStudy(transitionPlan.studyId)
    if (!hasEditAccess) {
      throw new Error(NOT_AUTHORIZED)
    }

    await validateTrajectoryInput(input, transitionPlan.studyId)

    let objectives: { targetYear: number; reductionRate: number }[]

    if (input.objectives && input.objectives.length > 0) {
      // Use provided objectives, used for SNBC and CUSTOM trajectories where objectives are defined client side
      objectives = input.objectives
    } else {
      // Try to get default objectives for this trajectory type
      const defaultObjectives = getDefaultObjectivesForTrajectoryType(input.type)
      if (defaultObjectives) {
        objectives = defaultObjectives
      } else {
        throw new Error(`${input.type} trajectory must have at least 1 objective`)
      }
    }

    const startDate = await getStudyStartDate(transitionPlan.studyId)
    const studyStartYear = startDate ? startDate.getUTCFullYear() : new Date().getUTCFullYear()

    const sortedObjectives = [...objectives].sort((a, b) => a.targetYear - b.targetYear)

    return dbCreateTrajectoryWithObjectives({
      transitionPlan: {
        connect: {
          id: input.transitionPlanId,
        },
      },
      name: input.name,
      description: input.description,
      type: input.type,
      referenceYear: input.referenceYear,
      sectorPercentages: input.sectorPercentages || undefined,
      isDefault: input.isDefault ?? false,
      objectives: {
        createMany: {
          data: sortedObjectives.map((obj, index) => ({
            ...obj,
            startYear: index === 0 ? studyStartYear : sortedObjectives[index - 1].targetYear,
            isDefault: true,
          })),
        },
      },
    })
  })

export const getTrajectories = async (
  studyId: string,
  transitionPlanId: string,
): Promise<ApiResponse<TrajectoryWithObjectivesAndScope[]>> =>
  withServerResponse('getTrajectories', async () => {
    const hasReadAccess = await hasReadAccessOnStudy(studyId)
    if (!hasReadAccess) {
      throw new Error(NOT_AUTHORIZED)
    }

    return getTrajectoriesByTransitionPlanId(transitionPlanId)
  })

export const checkStudyHasObjectives = async (studyId: string): Promise<ApiResponse<boolean>> =>
  withServerResponse('checkStudyHasObjectives', async () => {
    const hasReadAccess = await hasReadAccessOnStudy(studyId)
    if (!hasReadAccess) {
      throw new Error(NOT_AUTHORIZED)
    }

    return studyHasObjectives(studyId)
  })

export const updateTrajectory = async (id: string, data: UpdateTrajectoryInput) =>
  withServerResponse('updateTrajectory', async () => {
    const trajectory = await prismaClient.trajectory.findUnique({
      where: { id },
      include: { transitionPlan: true, objectives: true },
    })

    if (!trajectory) {
      throw new Error('Trajectory not found')
    }

    const hasEditAccess = await hasEditAccessOnStudy(trajectory.transitionPlan.studyId)
    if (!hasEditAccess) {
      throw new Error(NOT_AUTHORIZED)
    }

    await validateTrajectoryInput(data, trajectory.transitionPlan.studyId)

    const typeChanged = data.type && data.type !== trajectory.type

    if (typeChanged && data.type !== TrajectoryType.CUSTOM) {
      const defaultObjectives = getDefaultObjectivesForTrajectoryType(data.type!)
      if (defaultObjectives) {
        await prismaClient.$transaction(async (tx) => {
          await tx.objective.deleteMany({
            where: { trajectoryId: id },
          })
          await tx.objective.createMany({
            data: defaultObjectives.map((obj) => ({
              trajectoryId: id,
              targetYear: obj.targetYear,
              reductionRate: obj.reductionRate,
              isDefault: true,
            })),
          })
          await tx.trajectory.update({
            where: { id },
            data: {
              type: data.type,
              name: data.name,
              description: data.description,
              referenceYear: data.referenceYear,
              sectorPercentages: data.sectorPercentages || undefined,
            },
          })
        })

        return prismaClient.trajectory.findUnique({
          where: { id },
          include: { objectives: { orderBy: { targetYear: 'asc' } } },
        })
      }
    }

    if (data.objectives) {
      const existingDefaultObjectiveIds = trajectory.objectives.filter((obj) => obj.isDefault).map((obj) => obj.id)
      const submittedObjectiveIds = data.objectives.filter((obj) => obj.id).map((obj) => obj.id!)
      const objectivesToDelete = existingDefaultObjectiveIds.filter((id) => !submittedObjectiveIds.includes(id))

      await prismaClient.$transaction(async (tx) => {
        if (objectivesToDelete.length > 0) {
          await tx.objective.deleteMany({
            where: {
              id: { in: objectivesToDelete },
            },
          })
        }

        await Promise.all(
          data.objectives!.map((obj) => {
            if (obj.id) {
              return tx.objective.update({
                where: { id: obj.id },
                data: {
                  name: obj.name,
                  targetYear: obj.targetYear,
                  reductionRate: obj.reductionRate,
                },
              })
            } else {
              return tx.objective.create({
                data: {
                  trajectoryId: id,
                  name: obj.name,
                  targetYear: obj.targetYear,
                  reductionRate: obj.reductionRate,
                  isDefault: true,
                },
              })
            }
          }),
        )

        await tx.trajectory.update({
          where: { id },
          data: {
            name: data.name,
            description: data.description,
            type: data.type,
            referenceYear: data.referenceYear,
            sectorPercentages: data.sectorPercentages || undefined,
          },
        })
      })

      return prismaClient.trajectory.findUnique({
        where: { id },
        include: { objectives: { orderBy: { targetYear: 'asc' } } },
      })
    }

    return dbUpdateTrajectoryWithObjectives(id, {
      name: data.name,
      description: data.description,
      referenceYear: data.referenceYear,
      sectorPercentages: data.sectorPercentages || undefined,
    })
  })

export const deleteTrajectory = async (id: string) =>
  withServerResponse('deleteTrajectory', async () => {
    const trajectory = await prismaClient.trajectory.findUnique({
      where: { id },
      include: { transitionPlan: true },
    })
    if (!trajectory) {
      throw new Error('Trajectory not found')
    }

    const hasEditAccess = await hasEditAccessOnStudy(trajectory.transitionPlan.studyId)
    if (!hasEditAccess) {
      throw new Error(NOT_AUTHORIZED)
    }

    await dbDeleteTrajectory(id)
  })
