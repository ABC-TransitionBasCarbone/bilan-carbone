import { OrganizationVersionCourseAccessSelect } from './organization.select'

export const AccountWithUserSelect = {
  id: true,
  createdAt: true,
  updatedAt: true,
  userId: true,
  importedFileDate: true,
  deactivatableFeatureStatus: true,
  environment: true,
  status: true,
  feedbackDate: true,
  organizationVersionId: true,
  organizationVersion: {
    select: {
      ...OrganizationVersionCourseAccessSelect,
      id: true,
      organizationId: true,
      environment: true,
      activatedLicence: true,
      parent: { include: OrganizationVersionCourseAccessSelect },
    },
  },
  role: true,
  formationName: true,
  formationStartDate: true,
  formationEndDate: true,
  activationRequestedAt: true,
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      level: true,
      email: true,
      createdAt: true,
      updatedAt: true,
      source: true,
      formationFormStartTime: true,
    },
  },
}
