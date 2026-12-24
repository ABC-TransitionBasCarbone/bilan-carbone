import type { FullStudy } from '@/db/study'
import { hasAccessToEmissionSourceValidation } from '@/services/permissions/environment'
import { subPostsByPost } from '@/services/posts'
import { withInfobulle } from '@/utils/post'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { Post } from '@abc-transitionbascarbone/common/utils/charts'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import HelpOutlineIcon from '@mui/icons-material/HelpOutline'
import classNames from 'classnames'
import { useTranslations } from 'next-intl'
import PostIcon from '../infography/icons/PostIcon'
import SelectStudySite from '../site/SelectStudySite'
import styles from './StudyPostsCard.module.css'
import { StyledPostContainer, StyledProgressLayer } from './StudyPostsCard.styles'

interface Props {
  study: FullStudy
  post: Post
  studySite: string
  setSite: (site: string) => void
  setGlossary: (glossary: string) => void
  environment: Environment
  simplified?: boolean
}
const StudyPostsCard = ({ study, post, studySite, setSite, setGlossary, environment, simplified }: Props) => {
  const t = useTranslations('study')
  const tPost = useTranslations('emissionFactors.post')

  const emissionSources = study.emissionSources.filter(
    (emissionSource) =>
      subPostsByPost[post].includes(emissionSource.subPost) && emissionSource.studySite.site.id === studySite,
  )
  const validated = emissionSources.filter((emissionSource) => emissionSource.validated).length
  const percent = emissionSources.length ? Math.floor((validated / emissionSources.length) * 100) : 0

  return (
    <div className={classNames(styles.card, 'flex-col px1')}>
      <div className="justify-end align-center">
        <SelectStudySite
          sites={study.sites}
          defaultValue={studySite}
          setSite={setSite}
          withLabel={false}
          showAllOption={false}
        />
      </div>
      <div className={classNames(styles.postContainer, 'grow flex-col gapped')}>
        <div className="grow justify-center">
          <StyledPostContainer post={post}>
            <div className={classNames(styles.header, 'flex-col align-center grow')}>
              {percent > 0 && <StyledProgressLayer post={post} percent={percent} />}
              <div className={classNames(styles.content, 'flex-cc text-center w100')}>
                <PostIcon className={styles.icon} post={post} />
                {tPost(post)}
                {withInfobulle(post) && (
                  <HelpOutlineIcon
                    className={classNames(styles.icon, 'pointer ml-2')}
                    onClick={() => setGlossary(post)}
                    aria-label={tPost('glossary')}
                    titleAccess={tPost('glossary')}
                  />
                )}
              </div>
            </div>
          </StyledPostContainer>
        </div>
        {hasAccessToEmissionSourceValidation(environment, simplified) && (
          <div className={classNames({ [styles.allValidated]: percent === 100 }, 'grow flex-cc')}>
            <p className={classNames(styles.emissionSources, 'mb1 justify-end grow')}>
              {customRich(t, 'validatedSources', {
                params: {
                  validated: validated,
                  total: emissionSources.length,
                  data: (children) => (
                    <span className={classNames(styles.validated, 'mr-4', { [styles.success]: percent === 100 })}>
                      {children}
                    </span>
                  ),
                },
              })}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default StudyPostsCard
