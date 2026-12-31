import type { FullStudy, MinimalStudyForRights } from '@/db/study'
import type { Prisma, Study } from '@abc-transitionbascarbone/common/db'
import {
  ControlMode,
  EmissionFactorBase,
  Environment,
  Export,
  Import,
  Level,
  StudyResultUnit,
  StudyRole,
  SubPost,
  Unit,
} from '@abc-transitionbascarbone/common/db/enums'
import { mockedUser } from '@abc-transitionbascarbone/common/services/tests/models/user'
import { DeepPartial } from '@abc-transitionbascarbone/common/utils/types'
import { mockedOrganizationVersion, mockedOrganizationVersionId } from './organization'
import { mockedAccountId } from './user'

export const COMMON_DATES = {
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  realizationStartDate: new Date('2024-02-01'),
  realizationEndDate: new Date('2024-11-30'),
}

export const COMMON_DATES_STR = {
  startDate: '2024-01-01',
  endDate: '2024-12-31',
  realizationStartDate: '2024-02-01',
  realizationEndDate: '2024-11-30',
}

export const TEST_IDS = {
  sourceStudy: 'source-study-id',
  newStudy: 'new-study-id',
  orgVersion: 'org-version-id',
  studySite: 'study-site-id',
  newStudySite: 'new-study-site-id',
  site: 'site-id',
  emissionSource: 'emission-source-id',
  emissionFactor: 'emission-factor-id',
  importVersion: 'import-version-id',
  userStudy: 'user-study-id',
  contributorStudy: 'contributor-study-id',
  account: 'account-id',
  tag: 'tag-id',
}

export const TEST_EMAILS = {
  currentUser: 'current@example.com',
  validator: 'validator@example.com',
  teamMember: 'team@example.com',
  contributor: 'contributor@example.com',
}

export const mockedStudy = {
  id: 'mocked-study-id',
  courseSessionType: null,
  sourceTemplateStudyId: null,
  archived: false,
  name: 'Mocked Study',
  startDate: new Date('2025-01-01T00:00:00.000Z'),
  endDate: new Date('2025-01-01T00:00:00.000Z'),
  isPublic: true,
  level: Level.Initial,
  createdById: mockedUser.id,
  createdBy: mockedAccountId,
  organizationVersionId: mockedOrganizationVersionId,
  resultsUnit: StudyResultUnit.K,
  simplified: false,
  subPostsConfigVersion: null,
}

export const mockedDdStudy = {
  ...mockedStudy,
  oldBCId: null,
  realizationStartDate: null,
  realizationEndDate: null,
  createdAt: new Date('2025-01-01T00:00:00.000Z'),
  updatedAt: new Date('2025-01-01T00:00:00.000Z'),
}

export const mockedFullStudy = {
  ...mockedDdStudy,
  receivedCorrectionDelivery: null,
  createdBy: {
    environment: Environment.BC,
    user: { firstName: 'Test', lastName: 'Student' },
    organizationVersion: null,
  },
  emissionSources: [],
  contributors: [],
  allowedUsers: [],
  sites: [],
  emissionFactorVersions: [],
  exports: {
    types: [],
    control: ControlMode.Operational,
  },
  organizationVersion: mockedOrganizationVersion,
  tagFamilies: [],
  cncVersion: {
    id: '1',
    year: 2023,
  },
  parent: null,
}

export const mockedStudySite = {
  id: 'mocked-study-site-id',
  sourceStudySiteId: null,
  etp: 1,
  ca: 1,
  numberOfSessions: null,
  numberOfTickets: null,
  numberOfOpenDays: null,
  distanceToParis: null,
  openingHours: [],
  volunteerNumber: 0,
  beneficiaryNumber: 0,
  superficy: null,
  studentNumber: null,
  address: null,
  establishmentYear: null,
  country: null,
}

export const mockedDbStudySite = {
  ...mockedStudySite,
  createdAt: new Date('2025-01-01T00:00:00.000Z'),
  updatedAt: new Date('2025-01-01T00:00:00.000Z'),
  site: { connect: { id: 'mocked-site-id' } },
  study: { connect: { id: mockedDdStudy.id } },
}

export const mockedDbFullStudySite = {
  ...mockedStudySite,
  site: {
    id: 'mocked-site-id',
    name: 'Mocked Site',
    postalCode: null,
    city: null,
    cnc: null,
    etp: 0,
    superficy: null,
    studentNumber: null,
    address: null,
    establishmentYear: null,
    country: null,
  },
  cncVersion: null,
}

export const mockedEmissionSourceEmissionFactor = {
  id: TEST_IDS.emissionFactor,
  importedFrom: Import.Manual,
  totalCo2: 81,
  geographicRepresentativeness: 5,
  completeness: 5,
  reliability: 5,
  technicalRepresentativeness: 5,
  temporalRepresentativeness: 5,
  importedId: '4',
  base: EmissionFactorBase.LocationBased,
  unit: Unit.GWH,
  isMonetary: false,
  location: '',
  customUnit: null,
  versions: [
    {
      importVersionId: TEST_IDS.importVersion,
      importVersion: { id: TEST_IDS.importVersion, name: 'test', source: Import.BaseEmpreinte, archived: false },
    },
  ],
  metaData: [
    {
      language: 'fr',
      frontiere: 'Mocked Frontiere',
      location: 'Mocked Location',
      title: 'Mocked Emission Factor',
      attribute: 'Mocked Attribute',
      comment: 'Mocked Comment',
      tag: null,
    },
  ],
  emissionFactorParts: [],
}

export const getMockedAllowedUser = (user?: DeepPartial<MinimalStudyForRights['allowedUsers'][number]>) => ({
  role: StudyRole.Validator,
  accountId: TEST_IDS.account,
  createdAt: new Date(),
  ...user,
  account: {
    id: TEST_IDS.account,
    organizationVersionId: TEST_IDS.orgVersion,
    readerOnly: false,
    ...user?.account,
    organizationVersion: {
      id: TEST_IDS.orgVersion,
      activatedLicence: [new Date().getFullYear()],
      ...user?.account?.organizationVersion,
    },
    user: {
      email: TEST_EMAILS.teamMember,
      id: TEST_IDS.userStudy,
      level: Level.Initial,
      firstName: 'Team',
      lastName: 'Member',
      ...user?.account?.user,
    },
  },
})

const mockMinimalStudy: MinimalStudyForRights = {
  id: 'study-1',
  receivedCorrectionDelivery: null,
  courseSessionType: null,
  createdBy: mockedFullStudy.createdBy,
  name: 'Study 1',
  organizationVersion: {
    id: 'org-1',
    parentId: null,
    environment: Environment.BC,
    activatedLicence: [2020],
    traineeCourseSessions: [],
    parent: null,
    organization: { name: 'Org' },
    professorCourseSessions: [],
  },
  allowedUsers: [getMockedAllowedUser()],
  contributors: [],
  emissionFactorVersions: [],
  level: Level.Initial,
  isPublic: false,
  simplified: false,
  startDate: new Date('2025-12-01'),
  endDate: new Date('2025-12-01'),
  resultsUnit: StudyResultUnit.K,
}

const isMergeableObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)

const mergeMock = <Value>(defaults: Value, overrides?: DeepPartial<Value>): Value => {
  if (overrides === undefined) {
    return defaults
  }

  if (Array.isArray(defaults) && Array.isArray(overrides)) {
    return overrides.map((override, index) => mergeMock(defaults[index], override)) as Value
  }

  if (isMergeableObject(defaults) && isMergeableObject(overrides)) {
    return Object.fromEntries(
      Object.entries({ ...defaults, ...overrides }).map(([key, value]) => [
        key,
        mergeMock(defaults[key], overrides[key] ?? value),
      ]),
    ) as Value
  }

  return overrides as Value
}

export const getMockedMinimalStudy = (props?: DeepPartial<MinimalStudyForRights>): MinimalStudyForRights =>
  mergeMock<MinimalStudyForRights>(mockMinimalStudy, props)

export const getMockedStudy = (
  props?: Partial<Prisma.StudyCreateInput> & {
    createdAt?: Date
    updatedAt?: Date
    startDate?: Date
    endDate?: Date
    realizationStartDate?: Date
    realizationEndDate?: Date
  },
): Study => ({ ...mockedDdStudy, ...props })

export const getMockedFullStudy = (props?: Partial<FullStudy>): FullStudy => ({
  ...mockedFullStudy,
  ...props,
})

export const getMockedStudyCreateInput = (props: Partial<Prisma.StudyCreateInput>): Prisma.StudyCreateInput => ({
  ...mockedDdStudy,
  organizationVersion: { connect: { id: mockedOrganizationVersionId } },
  createdBy: { connect: { id: mockedUser.id } },
  ...props,
})

export const getMockedStudySite = (
  props?: Partial<Prisma.StudySiteCreateInput> & {
    createdAt?: Date
    updatedAt?: Date
    id: string
  },
): Prisma.StudySiteCreateInput & { id: string } => ({
  ...mockedDbStudySite,
  ...props,
  openingHours: props?.openingHours ?? undefined,
})

export const getMockedFullStudySite = (
  props?: Partial<FullStudy['sites'][0]> & {
    createdAt?: Date
    updatedAt?: Date
  },
): FullStudy['sites'][0] => ({
  ...mockedDbFullStudySite,
  ...props,
})

export const getMockedFormSite = (id: string, name: string, overrides = {}) => ({
  id,
  name,
  selected: false,
  ca: 0,
  etp: 0,
  emissionSourcesCount: 0,
  ...overrides,
})

export const getMockedDetailedFullStudySite = (
  siteId: string,
  studySiteId: string,
  name: string,
  overrides = {},
): FullStudy['sites'][0] => ({
  ...getMockedFullStudySite({
    id: studySiteId,
    etp: 10,
    ca: 50000,
    site: {
      id: siteId,
      name,
      postalCode: '12345',
      city: 'Test City',
      country: null,
      cnc: {
        id: '1',
        numberOfProgrammedFilms: 10,
        ecrans: 13,
        fauteuils: 10,
      },
      etp: 0,
      superficy: null,
      studentNumber: null,
      address: null,
      establishmentYear: null,
    },
    cncVersion: {
      id: '1',
      year: 2023,
    },
    ...overrides,
  }),
})

export const getMockedDuplicateStudyCommand = (overrides = {}) => ({
  name: 'Duplicated Study',
  organizationVersionId: TEST_IDS.orgVersion,
  validator: TEST_EMAILS.validator,
  isPublic: 'false',
  level: 'Initial' as const,
  sites: [],
  exports: [],
  controlMode: null,
  ...COMMON_DATES_STR,
  ...overrides,
})

export const getMockeFullStudy = (overrides = {}): FullStudy => ({
  id: TEST_IDS.sourceStudy,
  receivedCorrectionDelivery: null,
  createdBy: mockedFullStudy.createdBy,
  courseSessionType: null,
  sourceTemplateStudyId: null,
  archived: false,
  name: 'Source Study',
  simplified: false,
  subPostsConfigVersion: null,
  resultsUnit: StudyResultUnit.K,
  organizationVersionId: TEST_IDS.orgVersion,
  exports: { types: [Export.Beges], control: ControlMode.Operational },
  emissionFactorVersions: [
    {
      source: Import.BaseEmpreinte,
      importVersionId: TEST_IDS.importVersion,
      id: 'fe_version_id',
      importVersion: { name: 'Import v1', id: TEST_IDS.importVersion, source: Import.BaseEmpreinte },
    },
  ],
  emissionSources: [
    {
      id: TEST_IDS.emissionSource,
      name: 'Test Emission Source',
      value: 100,
      studySite: {
        id: TEST_IDS.studySite,
        site: { id: TEST_IDS.site, name: 'Test Site', postalCode: '78500', city: null, establishmentYear: '2000' },
      },
      emissionFactor: mockedEmissionSourceEmissionFactor,
      emissionSourceTags: [],
      validated: true,
      subPost: SubPost.Achats,
      depreciationPeriod: 5,
      caracterisation: null,
      constructionYear: null,
      emissionFactorId: null,
      reliability: null,
      technicalRepresentativeness: null,
      geographicRepresentativeness: null,
      temporalRepresentativeness: null,
      completeness: null,
      source: null,
      type: null,
      comment: null,
      duration: null,
      hectare: null,
      feReliability: null,
      feTechnicalRepresentativeness: null,
      feGeographicRepresentativeness: null,
      feTemporalRepresentativeness: null,
      feCompleteness: null,
      feComment: null,
      lastEditor: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  allowedUsers: [
    {
      account: {
        id: TEST_IDS.account,
        organizationVersionId: TEST_IDS.orgVersion,
        organizationVersion: { id: TEST_IDS.orgVersion, activatedLicence: [new Date().getFullYear()] },
        user: {
          email: TEST_EMAILS.teamMember,
          id: TEST_IDS.userStudy,
          level: 'Initial',
          firstName: 'Team',
          lastName: 'Member',
        },
        readerOnly: false,
      },
      role: StudyRole.Validator,
      accountId: TEST_IDS.account,
      createdAt: new Date(),
    },
  ],
  contributors: [
    {
      accountId: 'contributor-account-id',
      account: {
        id: 'contributor-account-id',
        user: {
          email: TEST_EMAILS.contributor,
          id: '',
          firstName: 'Contributor',
          lastName: 'Contributor',
        },
        organizationVersion: { id: TEST_IDS.orgVersion, activatedLicence: [] },
      },
      subPost: SubPost.Achats,
    },
  ],
  tagFamilies: [],
  organizationVersion: mockedOrganizationVersion,
  sites: [],
  oldBCId: null,
  createdById: TEST_IDS.userStudy,
  isPublic: false,
  startDate: new Date(),
  endDate: new Date(),
  realizationStartDate: null,
  realizationEndDate: null,
  level: 'Initial',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})
