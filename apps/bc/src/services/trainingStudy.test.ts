import { getStudyById, getStudyTemplates, upsertStudyTemplate } from '@/db/study'
import { getMockeFullStudy } from '@/tests/utils/models/study'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { DuplicableStudy, Environment, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { duplicateTrainingStudy } from './studyDuplication'
import { assignTrainingCorrectionExerciseStudy, assignTrainingExerciseStudy, setStudyTemplate } from './trainingStudy'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    account: { findMany: jest.fn() },
    $transaction: jest.fn((callback) => callback({})),
  },
}))
jest.mock('@/db/study', () => ({
  getStudyById: jest.fn(),
  getStudyTemplates: jest.fn(),
  upsertStudyTemplate: jest.fn(),
}))
jest.mock('./studyDuplication', () => ({ duplicateTrainingStudy: jest.fn() }))

const study = getMockeFullStudy()
const templateStudy = {
  ...study,
  organizationVersion: {
    ...study.organizationVersion,
    environment: Environment.BC,
    organization: { ...study.organizationVersion.organization, id: 'template-org' },
  },
}

describe('setStudyTemplate', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.replaceProperty(process, 'env', { ...process.env, STUDY_TEMPLATE_ORGANIZATION_ID: 'template-org' })
    jest.mocked(getStudyById).mockResolvedValue(templateStudy)
  })

  afterEach(() => jest.restoreAllMocks())

  it('registers a non-simplified correction template', async () => {
    await setStudyTemplate(DuplicableStudy.TrainingCorrectionExercise, Environment.BC, 'study')
    expect(upsertStudyTemplate).toHaveBeenCalledWith(
      DuplicableStudy.TrainingCorrectionExercise,
      Environment.BC,
      'study',
    )
  })

  it('rejects a simplified correction template', async () => {
    jest.mocked(getStudyById).mockResolvedValue({ ...templateStudy, simplified: true })

    await expect(setStudyTemplate(DuplicableStudy.TrainingCorrectionExercise, Environment.BC, 'study')).rejects.toThrow(
      'A simplified study cannot be a correction template',
    )
    expect(upsertStudyTemplate).not.toHaveBeenCalled()
  })

  it('still accepts a simplified training exercise template', async () => {
    jest.mocked(getStudyById).mockResolvedValue({ ...templateStudy, simplified: true })

    await setStudyTemplate(DuplicableStudy.TrainingExercise, Environment.BC, 'study')
    expect(upsertStudyTemplate).toHaveBeenCalledWith(DuplicableStudy.TrainingExercise, Environment.BC, 'study')
  })
})

describe('paused historical TILT learner assignments', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(prismaClient.account.findMany).mockResolvedValue([])
  })

  it('excludes TILT from the beginning-of-training exercise job', async () => {
    expect(await assignTrainingExerciseStudy()).toEqual({ created: 0, error: 0 })
    expect(prismaClient.account.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ environment: { not: Environment.TILT } }),
      }),
    )
    expect(getStudyTemplates).not.toHaveBeenCalled()
  })

  it('excludes TILT from the end-of-training correction job', async () => {
    expect(await assignTrainingCorrectionExerciseStudy()).toEqual([])
    expect(prismaClient.account.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ environment: { not: Environment.TILT } }),
      }),
    )
    expect(getStudyTemplates).not.toHaveBeenCalled()
  })

  it('assigns the correction template without requesting flow document copies', async () => {
    const study = getMockeFullStudy()
    const mockAccounts = prismaClient.account.findMany as jest.Mock
    const mockTemplates = getStudyTemplates as jest.Mock
    mockAccounts.mockResolvedValue([{ id: 'trainee', environment: Environment.BC, formationName: 'Session' }])
    mockTemplates.mockResolvedValue([{ studyId: study.id }])
    jest.mocked(getStudyById).mockResolvedValue(study)

    expect(await assignTrainingCorrectionExerciseStudy()).toEqual(['Session'])
    expect(duplicateTrainingStudy).toHaveBeenCalledWith(
      study,
      [{ id: 'trainee', environment: Environment.BC, formationName: 'Session' }],
      StudyRole.Reader,
      {},
      ' - Session',
    )
  })
})
