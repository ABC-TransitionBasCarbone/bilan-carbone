import { getStudyById, getStudyTemplates } from '@/db/study'
import {
  getMockedDetailedFullStudySite,
  getMockedFullStudy,
  getMockeFullStudy,
  mockedEmissionSourceEmissionFactor,
  TEST_IDS,
} from '@/tests/utils/models/study'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import {
  DuplicableStudy,
  EmissionFactorPartType,
  Environment,
  Import,
  StudyRole,
  SubPost,
} from '@abc-transitionbascarbone/common/db/enums'
import { duplicateTrainingStudy } from './studyDuplication'
import {
  copyProfessorCorrections,
  copyStudyCorrection,
  ensureCourseProfessorCorrections,
  ensureProfessorCorrectionClient,
} from './trainingCorrection'

jest.mock('@abc-transitionbascarbone/common/db/client', () => {
  const prismaClient = {
    organizationVersion: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
    },
    account: { findFirst: jest.fn() },
    study: { findMany: jest.fn() },
    studySite: { findMany: jest.fn(), update: jest.fn() },
    site: { findMany: jest.fn(), createMany: jest.fn() },
    emissionFactor: { findMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  }
  prismaClient.$transaction.mockImplementation((operation) => operation(prismaClient))
  return { prismaClient }
})
jest.mock('@/db/study', () => ({ getStudyTemplates: jest.fn(), getStudyById: jest.fn() }))
jest.mock('./studyDuplication', () => ({ duplicateTrainingStudy: jest.fn() }))
jest.mock('uuid', () => ({ v4: jest.fn(() => 'copied-site') }))

const mockFindClient = prismaClient.organizationVersion.findFirst as jest.Mock
const mockCreateClient = prismaClient.organizationVersion.create as jest.Mock
const mockFindAccount = prismaClient.account.findFirst as jest.Mock
const mockTemplates = getStudyTemplates as jest.Mock
const mockCopies = prismaClient.study.findMany as jest.Mock
const mockFindCopiedSites = prismaClient.site.findMany as jest.Mock
const mockProfessors = prismaClient.organizationVersion.findMany as jest.Mock
const mockFindOrganizationVersion = prismaClient.organizationVersion.findUniqueOrThrow as jest.Mock
const mockFindEmissionFactors = prismaClient.emissionFactor.findMany as jest.Mock
const mockCreateEmissionFactor = prismaClient.emissionFactor.create as jest.Mock
const mockCopiedStudySites = prismaClient.studySite.findMany as jest.Mock
const mockStudy = jest.mocked(getStudyById)
const mockDuplicate = jest.mocked(duplicateTrainingStudy)
const sourceSite = {
  id: 'source-site',
  organizationId: 'source-organization',
  oldBCId: 'legacy-site',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  name: 'Site modèle',
  etp: 12,
  ca: 340000,
  postalCode: '75001',
  city: 'Paris',
  address: 'Adresse du site',
  country: null,
  volunteerNumber: 3,
  beneficiaryNumber: 4,
  cncId: null,
  establishmentId: null,
  establishmentYear: '2000',
  superficy: 120,
  studentNumber: 25,
  academy: 'Paris',
  establishmentType: null,
}
const sourceStudySite = getMockedDetailedFullStudySite('source-site', 'study-site', 'Site modèle')

describe('professor correction client', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.replaceProperty(process, 'env', {
      ...process.env,
      STUDY_TEMPLATE_ORGANIZATION_ID: getMockedFullStudy().organizationVersion.organization.id,
    })
    mockFindClient.mockResolvedValue(null)
    mockCreateClient.mockResolvedValue({ id: 'correction-client', organizationId: 'client-org' })
    mockFindAccount.mockResolvedValue({
      id: 'professor-account',
      organizationVersion: { organizationId: 'professor-organization' },
    })
    mockTemplates.mockResolvedValue([{ studyId: 'correction-1' }, { studyId: 'correction-2' }])
    mockStudy.mockImplementation(async (id) => getMockedFullStudy({ id, sites: [sourceStudySite] }))
    mockDuplicate.mockReset()
    mockDuplicate.mockResolvedValue({ id: 'new-copy', exports: null, sites: [], simplified: false })
    mockCopies.mockResolvedValue([])
    mockFindCopiedSites.mockImplementation(({ where }) =>
      where.id ? [sourceSite].filter(({ id }) => where.id.in.includes(id)) : [],
    )
    mockCopiedStudySites.mockResolvedValue([
      { id: 'study-copy', siteId: 'copied-site' },
      { id: 'existing-study-site', siteId: 'existing-site-copy' },
    ])
    mockProfessors.mockResolvedValue([])
  })

  afterEach(() => jest.restoreAllMocks())

  it.each([
    [Environment.COURSE_BC, Environment.BC],
    [Environment.COURSE_TILT, Environment.TILT],
  ])('copies all %s corrections from %s with Validator rights and shared site mapping', async (environment, source) => {
    mockStudy.mockImplementation(async (id) => {
      const study = getMockedFullStudy({ id, sites: [sourceStudySite] })
      return { ...study, organizationVersion: { ...study.organizationVersion, environment: source } }
    })
    await expect(ensureProfessorCorrectionClient('professor-org', environment, prismaClient)).resolves.toEqual({
      id: 'correction-client',
    })
    expect(mockTemplates).toHaveBeenCalledWith(DuplicableStudy.TrainingCorrectionExercise, source, prismaClient)
    expect(mockCreateClient).toHaveBeenCalledTimes(1)
    const data = mockCreateClient.mock.calls[0][0].data
    expect(data.environment).toBe(environment)
    expect(data.parent).toEqual({ connect: { id: 'professor-org' } })
    expect(data.organization.create.name).toBe('Etudes corrigées')
    expect(prismaClient.site.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          id: 'copied-site',
          organizationId: 'client-org',
          name: sourceSite.name,
          etp: 12,
          ca: 340000,
          superficy: 120,
          studentNumber: 25,
          establishmentYear: '2000',
        }),
      ],
    })
    expect((prismaClient.site.createMany as jest.Mock).mock.calls[0][0].data[0]).not.toHaveProperty('oldBCId')
    expect(mockDuplicate).toHaveBeenCalledTimes(2)
    for (const call of mockDuplicate.mock.calls) {
      expect(call[1]).toEqual([{ id: 'professor-account', environment }])
      expect(call[2]).toBe(StudyRole.Validator)
      expect(call[3]).toBe(prismaClient)
      expect(call[5]).toEqual({
        organizationVersionId: 'correction-client',
        siteIds: new Map([['source-site', 'copied-site']]),
        emissionFactorIds: new Map(),
      })
    }
    expect(mockDuplicate.mock.calls.map(([study]) => study.id)).toEqual(['correction-1', 'correction-2'])
    expect(prismaClient.emissionFactor.findMany).not.toHaveBeenCalled()
  })

  it('preserves study-site values during initial provisioning', async () => {
    mockStudy.mockImplementation(async (id) =>
      getMockedFullStudy({
        id,
        sites: [{ ...sourceStudySite, etp: 0, ca: 0, numberOfSessions: 12 }],
      }),
    )
    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(prismaClient.studySite.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ etp: 0, ca: 0, numberOfSessions: 12 }) }),
    )
  })

  it('ignores ambiguous organization sites not used by the templates', async () => {
    const sites = [sourceSite, { ...sourceSite, id: 'unused-site', name: 'SITE MODELE' }]
    mockFindCopiedSites.mockImplementation(({ where }) =>
      where.id ? sites.filter(({ id }) => where.id.in.includes(id)) : [],
    )

    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(mockDuplicate).toHaveBeenCalledTimes(2)
    expect(prismaClient.site.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ name: sourceSite.name })],
    })
  })

  it('copies a shared manual factor with its parts and translations once per batch', async () => {
    const study = getMockeFullStudy()
    const manual = study.emissionSources[0]
    mockStudy.mockImplementation(async (id) => ({
      ...study,
      id,
      emissionSources: [
        manual,
        {
          ...manual,
          emissionFactor: {
            ...mockedEmissionSourceEmissionFactor,
            id: 'base-factor',
            importedFrom: Import.BaseEmpreinte,
          },
        },
      ],
    }))
    const translations = [
      { language: 'fr', title: 'Facteur' },
      { language: 'en', title: 'Factor' },
    ]
    const part = { type: EmissionFactorPartType.Amont, totalCo2: 12, metaData: [{ language: 'fr', title: 'Amont' }] }
    const factor = { importedFrom: Import.Manual, totalCo2: 42, co2f: 12 }
    const findFactors = prismaClient.emissionFactor.findMany as jest.Mock
    const createFactor = prismaClient.emissionFactor.create as jest.Mock
    findFactors.mockResolvedValue([
      {
        ...factor,
        id: TEST_IDS.emissionFactor,
        organizationId: 'source-organization',
        metaData: translations,
        emissionFactorParts: [part],
      },
    ])
    createFactor.mockResolvedValue({ id: 'copied-manual-factor' })

    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(findFactors).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          importedFrom: Import.Manual,
          OR: [{ id: { in: [TEST_IDS.emissionFactor] } }, { organizationId: 'professor-organization' }],
        },
      }),
    )
    expect(createFactor).toHaveBeenCalledTimes(1)
    expect(createFactor).toHaveBeenCalledWith({
      data: {
        ...factor,
        organizationId: 'professor-organization',
        metaData: { create: translations },
        emissionFactorParts: { create: [{ ...part, metaData: { create: part.metaData } }] },
      },
      select: { id: true },
    })
    expect(mockDuplicate.mock.calls.map((call) => call[5]?.emissionFactorIds)).toEqual([
      new Map([[TEST_IDS.emissionFactor, 'copied-manual-factor']]),
      new Map([[TEST_IDS.emissionFactor, 'copied-manual-factor']]),
    ])
  })

  it.each([
    ['identical content', 'existing-manual-factor'],
    ['different gas breakdown', 'new-manual-factor'],
    ['different translation', 'new-manual-factor'],
    ['different component breakdown', 'new-manual-factor'],
  ])('links to the correct manual factor for %s', async (scenario, expectedId) => {
    mockStudy.mockResolvedValue(getMockeFullStudy())
    const metaData = [
      { language: 'fr', title: 'Facteur' },
      { language: 'en', title: 'Factor' },
    ]
    const part = { type: EmissionFactorPartType.Amont, totalCo2: 12, metaData }
    const otherPart = { ...part, totalCo2: 30 }
    const source = {
      id: TEST_IDS.emissionFactor,
      organizationId: 'source-organization',
      importedFrom: Import.Manual,
      subPosts: [SubPost.Achats, SubPost.EquipementsDesSalaries],
      totalCo2: 42,
      co2f: 42,
      metaData,
      emissionFactorParts: [part, otherPart],
    }
    const candidate = {
      ...source,
      id: 'existing-manual-factor',
      organizationId: 'professor-organization',
      subPosts: [...source.subPosts].reverse(),
      co2f: scenario === 'different gas breakdown' ? 41 : source.co2f,
      metaData: [
        metaData[1],
        { ...metaData[0], title: scenario === 'different translation' ? 'Autre facteur' : metaData[0].title },
      ],
      emissionFactorParts: [
        otherPart,
        {
          ...part,
          totalCo2: scenario === 'different component breakdown' ? 90 : part.totalCo2,
          metaData: [...metaData].reverse(),
        },
      ],
    }
    const findFactors = prismaClient.emissionFactor.findMany as jest.Mock
    const createFactor = prismaClient.emissionFactor.create as jest.Mock
    findFactors.mockResolvedValue([candidate, source, { ...source, id: 'other-organization-factor' }])
    createFactor.mockResolvedValue({ id: 'new-manual-factor' })

    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(createFactor).toHaveBeenCalledTimes(expectedId === candidate.id ? 0 : 1)
    expect(mockDuplicate.mock.calls[0][5]?.emissionFactorIds?.get(source.id)).toBe(expectedId)
  })

  it('does not duplicate corrections if a required manual factor cannot be copied', async () => {
    mockStudy.mockResolvedValue(getMockeFullStudy())
    jest.mocked(prismaClient.emissionFactor.findMany).mockResolvedValue([])

    await expect(ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)).rejects.toThrow(
      'Missing manual emission factor',
    )
    expect(mockDuplicate).not.toHaveBeenCalled()
  })

  it('reuses a renamed child whose corrections have all been copied without reading full studies', async () => {
    mockFindClient.mockResolvedValue({ id: 'existing-child', organizationId: 'client-org' })
    mockCopies.mockResolvedValue([{ sourceTemplateStudyId: 'correction-1' }, { sourceTemplateStudyId: 'correction-2' }])
    expect(await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)).toEqual({
      id: 'existing-child',
    })
    expect(mockCreateClient).not.toHaveBeenCalled()
    expect(mockDuplicate).not.toHaveBeenCalled()
    expect(mockStudy).not.toHaveBeenCalled()
    expect(prismaClient.site.createMany).not.toHaveBeenCalled()
    expect(mockCopies).toHaveBeenCalledWith({
      where: {
        organizationVersionId: 'existing-child',
        sourceTemplateStudyId: { in: ['correction-1', 'correction-2'] },
      },
      select: { sourceTemplateStudyId: true },
    })
    expect(mockFindClient).toHaveBeenCalledWith({
      where: { parentId: 'professor-org', environment: Environment.COURSE_BC },
      select: { id: true, organizationId: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
  })

  it('adds only missing corrections and new sites without modifying an existing client', async () => {
    mockFindClient.mockResolvedValue({ id: 'existing-child', organizationId: 'client-org' })
    mockCopies.mockResolvedValue([{ sourceTemplateStudyId: 'correction-1' }])

    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(mockCreateClient).not.toHaveBeenCalled()
    expect(mockStudy).toHaveBeenCalledTimes(1)
    expect(mockStudy).toHaveBeenCalledWith('correction-2', null, prismaClient)
    expect(mockDuplicate).toHaveBeenCalledTimes(1)
    expect(mockDuplicate.mock.calls[0][0].id).toBe('correction-2')
    expect(mockDuplicate.mock.calls[0][5]?.organizationVersionId).toBe('existing-child')
    expect(prismaClient.site.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ id: 'copied-site', organizationId: 'client-org', name: sourceSite.name })],
    })
  })

  describe('copy study correction', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      mockFindOrganizationVersion.mockResolvedValue({
        organization: { id: 'trainee-organization', sites: [] },
      })
      mockFindCopiedSites.mockResolvedValue([])
    })

    describe('copy professor corrections', () => {
      const source = getMockedFullStudy({
        id: 'template',
        sites: [
          getMockedDetailedFullStudySite('source-site', 'study-site', 'Site modèle', {
            etp: 0,
            ca: 0,
            numberOfSessions: 12,
            openingHours: [
              {
                id: 'hours',
                studySiteId: 'study-site',
                isHoliday: false,
                day: 'Monday',
                openHour: '09:00',
                closeHour: '18:00',
                createdAt: new Date('2026-01-01'),
                updatedAt: new Date('2026-01-01'),
              },
            ],
          }),
        ],
      })
      const target = { organizationVersionId: 'correction-client', organizationId: 'client-org' }
      const professor = {
        accountId: 'professor-account',
        organizationId: 'professor-organization',
        environment: Environment.COURSE_BC,
      }

      beforeEach(() => {
        mockFindCopiedSites.mockReset()
        mockFindCopiedSites
          .mockResolvedValueOnce([sourceSite])
          .mockResolvedValueOnce([{ id: 'copied', name: 'SITE MODELE' }])
        mockDuplicate.mockResolvedValue({ id: 'new-copy', exports: null, sites: [], simplified: false })
        mockCopiedStudySites.mockResolvedValue([{ id: 'study-copy', siteId: 'copied' }])
      })

      it('copies the current template into the same client with its mapped site', async () => {
        const newCopy = { id: 'new-copy', exports: null, sites: [], simplified: false }
        mockDuplicate.mockResolvedValue(newCopy)

        await expect(copyProfessorCorrections(prismaClient, [source], target, professor)).resolves.toEqual([newCopy])
        expect(mockDuplicate).toHaveBeenCalledWith(
          source,
          [{ id: 'professor-account', environment: Environment.COURSE_BC }],
          StudyRole.Validator,
          prismaClient,
          undefined,
          {
            organizationVersionId: 'correction-client',
            siteIds: new Map([['source-site', 'copied']]),
            emissionFactorIds: new Map(),
          },
        )
        expect(prismaClient.site.createMany).not.toHaveBeenCalled()
        expect(prismaClient.studySite.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 'study-copy' },
            data: expect.objectContaining({
              etp: 0,
              ca: 0,
              numberOfSessions: 12,
              openingHours: {
                createMany: {
                  data: [{ isHoliday: false, day: 'Monday', openHour: '09:00', closeHour: '18:00' }],
                },
              },
            }),
          }),
        )
      })

      it('rejects a template from another organization before copying any study', async () => {
        const other = {
          ...source,
          id: 'other-template',
          organizationVersion: {
            ...source.organizationVersion,
            organization: { ...source.organizationVersion.organization, id: 'other-organization' },
          },
        }

        await expect(copyProfessorCorrections(prismaClient, [source, other], target, professor)).rejects.toThrow(
          'Correction template other-template is not from the authorized organization',
        )
        expect(mockFindCopiedSites).not.toHaveBeenCalled()
        expect(mockDuplicate).not.toHaveBeenCalled()
      })

      it.each([undefined, ''])('rejects a missing template organization configuration (%s)', async (organizationId) => {
        if (organizationId === undefined) {
          delete process.env.STUDY_TEMPLATE_ORGANIZATION_ID
        } else {
          process.env.STUDY_TEMPLATE_ORGANIZATION_ID = organizationId
        }

        await expect(copyProfessorCorrections(prismaClient, [source], target, professor)).rejects.toThrow(
          'STUDY_TEMPLATE_ORGANIZATION_ID is not configured',
        )
        expect(mockFindCopiedSites).not.toHaveBeenCalled()
        expect(mockDuplicate).not.toHaveBeenCalled()
      })

      it('creates a new site when the template contains a site not yet copied', async () => {
        mockFindCopiedSites.mockReset()
        mockFindCopiedSites.mockResolvedValueOnce([sourceSite]).mockResolvedValueOnce([])
        mockCopiedStudySites.mockResolvedValue([{ id: 'study-copy', siteId: 'copied-site' }])

        await copyProfessorCorrections(prismaClient, [source], target, professor)

        expect(prismaClient.site.createMany).toHaveBeenCalledWith({
          data: [expect.objectContaining({ id: 'copied-site', organizationId: 'client-org', name: sourceSite.name })],
        })
        expect(mockDuplicate.mock.calls[0][5]?.siteIds).toEqual(new Map([['source-site', 'copied-site']]))
      })

      it('copies manual factors into the professor organization before duplicating', async () => {
        const study = { ...source, emissionSources: getMockeFullStudy().emissionSources }
        mockFindEmissionFactors.mockResolvedValue([
          {
            id: TEST_IDS.emissionFactor,
            organizationId: 'template-organization',
            importedFrom: Import.Manual,
            subPosts: [],
            metaData: [],
            emissionFactorParts: [],
          },
        ])
        mockCreateEmissionFactor.mockResolvedValue({ id: 'copied-factor' })

        await copyProfessorCorrections(prismaClient, [study], target, professor)

        expect(mockCreateEmissionFactor).toHaveBeenCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ organizationId: 'professor-organization' }) }),
        )
        expect(mockDuplicate.mock.calls[0][5]?.emissionFactorIds).toEqual(
          new Map([[TEST_IDS.emissionFactor, 'copied-factor']]),
        )
      })

      it('rejects ambiguous existing sites without making a copy', async () => {
        mockFindCopiedSites.mockReset()
        mockFindCopiedSites.mockResolvedValueOnce([sourceSite]).mockResolvedValueOnce([
          { id: 'first', name: 'Site modèle' },
          { id: 'second', name: 'SITE MODELE' },
        ])
        const log = jest.spyOn(console, 'error').mockImplementation()

        await expect(copyProfessorCorrections(prismaClient, [source], target, professor)).rejects.toThrow(
          'Ambiguous correction site names',
        )
        expect(mockDuplicate).not.toHaveBeenCalled()
        log.mockRestore()
      })

      it('rejects missing source sites', async () => {
        mockFindCopiedSites.mockReset().mockResolvedValueOnce([])

        await expect(copyProfessorCorrections(prismaClient, [source], target, professor)).rejects.toThrow(
          'Missing sites for correction template',
        )
        expect(mockDuplicate).not.toHaveBeenCalled()
      })
    })

    it('copies manual emission factors into the recipient organization and maps them to the duplicated study', async () => {
      const source = getMockeFullStudy()
      const manualEmission = {
        ...source.emissionSources[0],
        emissionFactorId: TEST_IDS.emissionFactor,
      }
      const baseEmission = {
        ...manualEmission,
        id: 'base-emission-source',
        emissionFactorId: 'base-factor',
        emissionFactor: {
          ...mockedEmissionSourceEmissionFactor,
          id: 'base-factor',
          importedFrom: Import.BaseEmpreinte,
        },
      }
      const factor = {
        importedFrom: Import.Manual,
        totalCo2: 42,
        co2f: 12,
      }
      const translations = [{ language: 'fr', title: 'Facteur' }]
      mockFindEmissionFactors.mockResolvedValue([
        {
          ...factor,
          id: TEST_IDS.emissionFactor,
          organizationId: 'trainer-organization',
          metaData: translations,
          emissionFactorParts: [],
        },
      ])
      mockCreateEmissionFactor.mockResolvedValue({ id: 'trainee-manual-factor' })

      await copyStudyCorrection(
        prismaClient,
        { ...source, emissionSources: [manualEmission, baseEmission] },
        'session',
        { accountId: 'trainer-account', environment: Environment.COURSE_BC },
        'trainee-organization-version',
        ['trainee-account'],
        false,
      )

      expect(mockFindEmissionFactors).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            importedFrom: Import.Manual,
            OR: [{ id: { in: [TEST_IDS.emissionFactor] } }, { organizationId: 'trainee-organization' }],
          },
        }),
      )
      expect(mockCreateEmissionFactor).toHaveBeenCalledWith({
        data: {
          ...factor,
          organizationId: 'trainee-organization',
          metaData: { create: translations },
          emissionFactorParts: { create: [] },
        },
        select: { id: true },
      })
      expect(mockDuplicate).toHaveBeenCalledWith(
        expect.objectContaining({ id: source.id }),
        [{ id: 'trainee-account', environment: Environment.COURSE_BC }],
        StudyRole.Reader,
        prismaClient,
        undefined,
        {
          organizationVersionId: 'trainee-organization-version',
          siteIds: new Map(),
          emissionFactorIds: new Map([[TEST_IDS.emissionFactor, 'trainee-manual-factor']]),
          correction: { name: source.name, creatorId: 'trainer-account', includePlan: false },
        },
      )
    })
  })

  it('reuses copied sites regardless of case and accents and creates missing sites', async () => {
    mockFindClient.mockResolvedValue({ id: 'existing-child', organizationId: 'client-org' })
    mockCopies.mockResolvedValue([{ sourceTemplateStudyId: 'correction-1' }])
    mockStudy.mockImplementation(async (id) =>
      getMockedFullStudy({
        id,
        sites: [sourceStudySite, getMockedDetailedFullStudySite('new-source-site', 'new-study-site', 'Nouveau site')],
      }),
    )
    mockFindCopiedSites
      .mockResolvedValueOnce([sourceSite, { ...sourceSite, id: 'new-source-site', name: 'Nouveau site' }])
      .mockResolvedValueOnce([{ id: 'existing-site-copy', name: 'SITE MODELE' }])

    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(mockFindCopiedSites).toHaveBeenCalledWith({
      where: { organizationId: 'client-org' },
      select: { id: true, name: true },
    })
    expect(prismaClient.site.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ id: 'copied-site', organizationId: 'client-org', name: 'Nouveau site' })],
    })
    expect(mockDuplicate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'correction-2' }),
      [{ id: 'professor-account', environment: Environment.COURSE_BC }],
      StudyRole.Validator,
      prismaClient,
      undefined,
      {
        organizationVersionId: 'existing-child',
        siteIds: new Map([
          ['source-site', 'existing-site-copy'],
          ['new-source-site', 'copied-site'],
        ]),
        emissionFactorIds: new Map(),
      },
    )
  })

  it('creates no sites when they have all been copied already', async () => {
    mockFindClient.mockResolvedValue({ id: 'existing-child', organizationId: 'client-org' })
    mockCopies.mockResolvedValue([{ sourceTemplateStudyId: 'correction-1' }])
    mockFindCopiedSites.mockResolvedValueOnce([sourceSite]).mockResolvedValueOnce([
      { id: 'existing-site-copy', name: sourceSite.name },
      { id: 'other-site-1', name: 'Autre site' },
      { id: 'other-site-2', name: 'AUTRE SITE' },
    ])

    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)

    expect(prismaClient.site.createMany).not.toHaveBeenCalled()
    expect(mockDuplicate.mock.calls[0][5]?.siteIds).toEqual(new Map([['source-site', 'existing-site-copy']]))
  })

  it('rejects ambiguous copied site names instead of linking a correction to an arbitrary site', async () => {
    mockFindClient.mockResolvedValue({ id: 'existing-child', organizationId: 'client-org' })
    mockCopies.mockResolvedValue([{ sourceTemplateStudyId: 'correction-1' }])
    mockFindCopiedSites.mockResolvedValueOnce([sourceSite]).mockResolvedValueOnce([
      { id: 'site-copy-1', name: sourceSite.name },
      { id: 'site-copy-2', name: 'SITE MODELE' },
    ])
    const log = jest.spyOn(console, 'error').mockImplementation()

    await expect(ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)).rejects.toThrow(
      'Ambiguous correction site names',
    )

    expect(log).toHaveBeenCalledWith('prepareProfessorCorrectionSites: ambiguous site names', {
      professorAccountId: 'professor-account',
      targetOrganizationId: 'client-org',
      sourceSiteIds: ['source-site'],
    })
    expect(prismaClient.site.createMany).not.toHaveBeenCalled()
    expect(mockDuplicate).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('rejects distinct source sites with names differing only in case or accents', async () => {
    mockStudy.mockImplementation(async (id) =>
      getMockedFullStudy({
        id,
        sites: [
          sourceStudySite,
          getMockedDetailedFullStudySite('other-source-site', 'other-study-site', 'SITE MODELE'),
        ],
      }),
    )
    mockFindCopiedSites
      .mockResolvedValueOnce([sourceSite, { ...sourceSite, id: 'other-source-site', name: 'SITE MODELE' }])
      .mockResolvedValueOnce([])
    const log = jest.spyOn(console, 'error').mockImplementation()

    await expect(ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)).rejects.toThrow(
      'Ambiguous correction site names',
    )

    expect(mockDuplicate).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('repairs an empty child without creating another client', async () => {
    mockFindClient.mockResolvedValue({ id: 'existing-child', organizationId: 'client-org' })
    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)
    expect(mockCreateClient).not.toHaveBeenCalled()
    expect(mockDuplicate).toHaveBeenCalledTimes(2)
    expect(prismaClient.site.createMany).toHaveBeenCalledTimes(1)
  })

  it('rejects missing template configuration before creating a client', async () => {
    mockTemplates.mockResolvedValue([])
    const log = jest.spyOn(console, 'error').mockImplementation()
    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)
    expect(log).toHaveBeenCalledWith('No TrainingCorrectionExercise template configured for BC')
    log.mockRestore()
    expect(mockCreateClient).not.toHaveBeenCalled()
  })

  it.each([
    null,
    getMockedFullStudy({
      organizationVersion: {
        ...getMockedFullStudy().organizationVersion,
        environment: Environment.TILT,
      },
    }),
  ])('rejects missing or cross-environment correction studies', async (study) => {
    mockStudy.mockResolvedValue(study)
    const log = jest.spyOn(console, 'error').mockImplementation()
    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)
    expect(log).toHaveBeenCalledWith('Invalid TrainingCorrectionExercise study correction-1 for BC')
    log.mockRestore()
    expect(mockCreateClient).not.toHaveBeenCalled()
  })

  it('propagates a copy failure so the caller transaction can roll back', async () => {
    mockDuplicate.mockRejectedValue(new Error('Cannot copy emissions'))
    await expect(ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)).rejects.toThrow(
      'Cannot copy emissions',
    )
  })

  it('rejects a missing professor account', async () => {
    mockFindAccount.mockResolvedValue(null)
    const log = jest.spyOn(console, 'error').mockImplementation()
    await ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)
    expect(log).toHaveBeenCalledWith('Professor account not found for organization professor-org in COURSE_BC')
    log.mockRestore()
    expect(mockCreateClient).not.toHaveBeenCalled()
  })

  it('rejects a missing source site', async () => {
    mockFindCopiedSites.mockResolvedValueOnce([])
    await expect(ensureProfessorCorrectionClient('professor-org', Environment.COURSE_BC, prismaClient)).rejects.toThrow(
      'Missing sites for correction templates',
    )
    expect(mockDuplicate).not.toHaveBeenCalled()
  })

  it('rejects non-training environments', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation()
    await ensureProfessorCorrectionClient('professor-org', Environment.BC, prismaClient)
    expect(log).toHaveBeenCalledWith('Cannot create professor corrections outside training environments: BC')
    log.mockRestore()
    expect(mockFindClient).not.toHaveBeenCalled()
  })

  it('checks professors with sessions that are ongoing or ended within the last two weeks', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-12T12:00:00.000Z'))
    mockProfessors.mockResolvedValue([
      { id: 'existing-professor', environment: Environment.COURSE_BC },
      { id: 'new-professor', environment: Environment.COURSE_TILT },
    ])
    mockFindClient.mockResolvedValue({ id: 'child', organizationId: 'client-org' })
    mockCopies.mockResolvedValue([{ sourceTemplateStudyId: 'correction-1' }, { sourceTemplateStudyId: 'correction-2' }])
    try {
      await ensureCourseProfessorCorrections()
    } finally {
      jest.useRealTimers()
    }
    expect(mockProfessors).toHaveBeenCalledWith({
      where: {
        environment: { in: [Environment.COURSE_BC, Environment.COURSE_TILT] },
        professorCourseSessions: { some: { endDate: { gt: new Date('2026-10-29T12:00:00.000Z') } } },
      },
      select: { id: true, environment: true },
    })
    expect(mockFindClient.mock.calls.map(([query]) => query.where)).toEqual([
      { parentId: 'existing-professor', environment: Environment.COURSE_BC },
      { parentId: 'new-professor', environment: Environment.COURSE_TILT },
    ])
    expect(mockDuplicate).not.toHaveBeenCalled()
  })

  it('rolls back a failed professor and continues with the other environments', async () => {
    mockProfessors.mockResolvedValue([
      { id: 'failed-professor', environment: Environment.COURSE_BC },
      { id: 'bc-professor', environment: Environment.COURSE_BC },
      { id: 'tilt-professor', environment: Environment.COURSE_TILT },
    ])
    let studyCount = 0
    mockStudy.mockImplementation(async (id) => {
      studyCount++
      const study = getMockedFullStudy({ id })
      const environment = studyCount > 4 ? Environment.TILT : Environment.BC
      return { ...study, organizationVersion: { ...study.organizationVersion, environment } }
    })
    const error = new Error('Cannot copy emissions')
    mockDuplicate.mockRejectedValueOnce(error)
    const log = jest.spyOn(console, 'error').mockImplementation()

    try {
      await expect(ensureCourseProfessorCorrections()).resolves.toBeUndefined()
      expect(prismaClient.$transaction).toHaveBeenCalledTimes(3)
      await expect(jest.mocked(prismaClient.$transaction).mock.results[0].value).rejects.toThrow(error)
      expect(log).toHaveBeenCalledWith('Error creating correction studies for professor:', {
        professorOrganizationVersionId: 'failed-professor',
        environment: Environment.COURSE_BC,
        error,
      })
      expect(mockFindClient.mock.calls.map(([query]) => query.where.parentId)).toEqual([
        'failed-professor',
        'bc-professor',
        'tilt-professor',
      ])
      expect(mockDuplicate).toHaveBeenCalledTimes(5)
      expect(mockDuplicate.mock.calls[4][1]).toEqual([
        { id: 'professor-account', environment: Environment.COURSE_TILT },
      ])
    } finally {
      log.mockRestore()
    }
  })
})
