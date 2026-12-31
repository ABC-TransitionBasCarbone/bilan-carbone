import {
  getCorrectionTargets,
  getCorrectionTargetSnapshot,
  type CorrectionRecipient,
} from '@/services/studyCorrectionSharing'
import { Environment, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { canArchiveCorrectionStudy, partitionCorrectionStudiesByArchive } from './study.utils'

const professor = { environment: Environment.COURSE_BC, organizationVersionId: 'professor-org' }
const correction = {
  organizationVersion: {
    id: 'correction-space',
    environment: Environment.COURSE_BC,
    parentId: professor.organizationVersionId,
    parent: { professorCourseSessions: [{ id: 'session' }] },
  },
}

describe('canArchiveCorrectionStudy', () => {
  it('allows the professor organization to share its own correction with remaining recipients', () => {
    expect(canArchiveCorrectionStudy(professor, correction, 'correction-space', StudyRole.Validator)).toBe(true)

    const recipients: CorrectionRecipient[] = (['notSent', 'withoutPlan', 'withPlan'] as const).map((status) => ({
      id: status,
      organizationVersionId: `org-${status}`,
      firstName: 'Camille',
      lastName: 'Martin',
      status,
    }))
    const withoutPlan = getCorrectionTargets(recipients, false)
    const withPlan = getCorrectionTargets(recipients, true)
    expect(withoutPlan.map(({ id }) => id)).toEqual(['notSent'])
    expect(withPlan.map(({ id }) => id)).toEqual(['notSent', 'withoutPlan'])
    expect(getCorrectionTargetSnapshot(withPlan)).toBe(getCorrectionTargetSnapshot([...withPlan].reverse()))
    expect(getCorrectionTargetSnapshot(withPlan)).not.toBe(getCorrectionTargetSnapshot(withoutPlan))
  })

  describe('correction archives', () => {
    const correctionSpace = correction

    it('allows a validator to archive a study in their correction space', () => {
      expect(canArchiveCorrectionStudy(professor, correctionSpace, 'correction-space', StudyRole.Validator)).toBe(true)
      expect(canArchiveCorrectionStudy(professor, correctionSpace, 'other-space', StudyRole.Validator)).toBe(false)
      expect(canArchiveCorrectionStudy(professor, correctionSpace, null, StudyRole.Validator)).toBe(false)
      expect(
        canArchiveCorrectionStudy(
          { ...professor, organizationVersionId: 'other' },
          correctionSpace,
          'correction-space',
          StudyRole.Validator,
        ),
      ).toBe(false)
      expect(
        canArchiveCorrectionStudy(
          { ...professor, environment: Environment.BC },
          correctionSpace,
          'correction-space',
          StudyRole.Validator,
        ),
      ).toBe(false)
    })

    it.each([StudyRole.Editor, StudyRole.Reader, null])('does not allow role %s to archive', (role) => {
      expect(canArchiveCorrectionStudy(professor, correctionSpace, 'correction-space', role)).toBe(false)
    })

    it('keeps archives visible to a trainer who cannot modify them', () => {
      const archived = { ...correctionSpace, archived: true }
      expect(canArchiveCorrectionStudy(professor, archived, 'correction-space', StudyRole.Reader)).toBe(false)
      expect(partitionCorrectionStudiesByArchive(professor, [archived], 'correction-space')).toEqual({
        archived: [archived],
        active: [],
      })
    })

    it('returns empty active and archived lists when there are no studies', () => {
      expect(partitionCorrectionStudiesByArchive(professor, [], 'correction-space')).toEqual({
        archived: [],
        active: [],
      })
    })

    it('separates archived studies only for the trainer of the correction space', () => {
      const active = { ...correctionSpace, id: 'active', archived: false }
      const archived = { ...correctionSpace, id: 'archived', archived: true }
      const other = {
        ...archived,
        id: 'other',
        organizationVersion: { ...correctionSpace.organizationVersion, parentId: 'other' },
      }

      expect(partitionCorrectionStudiesByArchive(professor, [active, archived, other], 'correction-space')).toEqual({
        archived: [archived],
        active: [active, other],
      })
      expect(
        partitionCorrectionStudiesByArchive(
          { ...professor, environment: Environment.BC },
          [archived],
          'correction-space',
        ),
      ).toEqual({ archived: [], active: [archived] })
      expect(partitionCorrectionStudiesByArchive(professor, [archived], 'correction-space')).toEqual({
        archived: [archived],
        active: [],
      })
    })
  })

  it('does not allow another organization or training environment to share it', () => {
    expect(
      canArchiveCorrectionStudy(
        { ...professor, organizationVersionId: 'other-org' },
        correction,
        'correction-space',
        StudyRole.Validator,
      ),
    ).toBe(false)
    expect(
      canArchiveCorrectionStudy(
        { ...professor, environment: Environment.COURSE_TILT },
        correction,
        'correction-space',
        StudyRole.Validator,
      ),
    ).toBe(false)
  })

  it('does not allow sharing when the parent organization has no professor sessions', () => {
    expect(
      canArchiveCorrectionStudy(
        professor,
        {
          ...correction,
          organizationVersion: { ...correction.organizationVersion, parent: { professorCourseSessions: [] } },
        },
        'correction-space',
        StudyRole.Validator,
      ),
    ).toBe(false)
  })
})
