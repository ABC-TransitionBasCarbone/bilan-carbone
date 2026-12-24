'use client'

import { OrganizationVersionWithOrganization } from '@/db/organization'
import DynamicSites from '@/environments/core/organization/DynamicSites'
import { updateOrganizationCommand } from '@/services/serverFunctions/organization'
import {
  canUpdateOrganizationSiret,
  UpdateOrganizationCommand,
  UpdateOrganizationCommandValidation,
} from '@/services/serverFunctions/organization.command'
import { findStudiesWithSites } from '@/services/serverFunctions/study'
import { handleWarningText } from '@/utils/components'
import { CA_UNIT_VALUES, displayCA } from '@/utils/number'
import { HelpIcon } from '@abc-transitionbascarbone/common/components'
import { FormTextField } from '@abc-transitionbascarbone/common/components/form/TextField'
import { useServerFunction } from '@abc-transitionbascarbone/common/components/hooks/useServerFunction'
import GlossaryModal from '@abc-transitionbascarbone/common/components/modals/GlossaryModal'
import Modal from '@abc-transitionbascarbone/common/components/modals/Modal'
import Form from '@abc-transitionbascarbone/common/components/ui/base/Form'
import LoadingButton from '@abc-transitionbascarbone/common/components/ui/base/LoadingButton'
import { SiteCAUnit } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { isAdvanced } from '@abc-transitionbascarbone/common/utils/environments'
import type { IsSuccess } from '@abc-transitionbascarbone/common/utils/serverResponse'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'

interface Props {
  organizationVersion: OrganizationVersionWithOrganization
  caUnit: SiteCAUnit
  isCut?: boolean
  disabled?: boolean
}

type StudiesWithSites = IsSuccess<AsyncReturnType<typeof findStudiesWithSites>>

const emptySitesOnError = { authorizedStudySites: [], unauthorizedStudySites: [] }

const EditOrganizationForm = ({ organizationVersion, caUnit, isCut = false, disabled = false }: Props) => {
  const router = useRouter()
  const t = useTranslations('organization.form')
  const tGlossary = useTranslations('organization.form.glossary')
  const tStudySites = useTranslations('organization.studySites')
  const tAction = useTranslations('common.action')

  const [sitesOnError, setSitesOnError] = useState<StudiesWithSites>(emptySitesOnError)
  const [glossary, setGlossary] = useState('')
  const { callServerFunction } = useServerFunction()

  const form = useForm<UpdateOrganizationCommand>({
    resolver: zodResolver(UpdateOrganizationCommandValidation),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      organizationVersionId: organizationVersion.id,
      name: organizationVersion.organization.name,
      siret: organizationVersion.organization.siret ?? '',
      sites: organizationVersion.organization.sites.map((site) => ({
        ...site,
        ca: site.ca ? displayCA(site.ca, CA_UNIT_VALUES[caUnit]) : 0,
        postalCode: site.postalCode ?? '',
        city: site.city ?? '',
        cncId: site.cncId ?? '',
        cncCode: site.cnc?.cncCode || '',
        volunteerNumber: site.volunteerNumber || 0,
        beneficiaryNumber: site.beneficiaryNumber || 0,
        studentNumber: site.studentNumber || 0,
        establishmentYear: site?.establishmentYear ? parseInt(site?.establishmentYear) : 0,
        academy: site.academy ?? '',
        establishmentType: site.establishmentType ?? undefined,
      })),
    },
  })

  const onSubmit = async (command: UpdateOrganizationCommand) => {
    setSitesOnError(emptySitesOnError)
    const deletedSiteIds = organizationVersion.organization.sites
      .filter((site) => !command.sites.find((s) => s.id === site.id))
      .map((site) => site.id)
    const deletedSitesOnStudies = await findStudiesWithSites(deletedSiteIds)
    if (
      deletedSitesOnStudies.success &&
      (deletedSitesOnStudies.data.authorizedStudySites.length > 0 ||
        deletedSitesOnStudies.data.unauthorizedStudySites.length > 0)
    ) {
      setSitesOnError(deletedSitesOnStudies.data)
    } else {
      await callServerFunction(() => updateOrganizationCommand(command), {
        onSuccess: () => {
          router.push(`/organisations/${organizationVersion.id}`)
        },
      })
    }
  }

  const siretIsDisabled = !canUpdateOrganizationSiret(organizationVersion.environment, organizationVersion.parentId)

  const sites = form.watch('sites')
  return (
    <Form onSubmit={form.handleSubmit(onSubmit)}>
      <div className="flex-row justify-between">
        {!isCut && (
          <FormTextField
            className="grow"
            disabled={disabled}
            data-testid="edit-organization-name"
            control={form.control}
            name="name"
            label={t('name')}
          />
        )}
        {isAdvanced(organizationVersion.environment) && (
          <FormTextField
            className="pl2"
            disabled={disabled || siretIsDisabled}
            data-testid="edit-organization-siret"
            control={form.control}
            name="siret"
            label={t('siret')}
            icon={
              siretIsDisabled && (
                <HelpIcon
                  data-testid="edit-organization-siret-help"
                  onClick={() => setGlossary('siret')}
                  label={tGlossary('siret')}
                />
              )
            }
            iconPosition="after"
          />
        )}
      </div>
      <DynamicSites disabled={disabled} sites={sites} form={form} caUnit={caUnit} />
      {!disabled && (
        <LoadingButton type="submit" loading={form.formState.isSubmitting} data-testid="edit-organization-button">
          {t('edit')}
        </LoadingButton>
      )}
      {glossary && (
        <GlossaryModal
          glossary={glossary}
          onClose={() => setGlossary('')}
          label="edit-organization-siret"
          t={tGlossary}
        >
          {tGlossary('siretDescription')}
        </GlossaryModal>
      )}
      <Modal
        open={!!sitesOnError.authorizedStudySites.length || !!sitesOnError.unauthorizedStudySites.length}
        label="delete-site-with-studies"
        title={t('title')}
        onClose={() => setSitesOnError(emptySitesOnError)}
        actions={[
          { actionType: 'button', onClick: () => setSitesOnError(emptySitesOnError), children: tAction('close') },
        ]}
      >
        <div id="delete-site-with-studies-modal-description" className="flex-col">
          {handleWarningText(tStudySites, 'description')}
          <ul>
            {sitesOnError &&
              sitesOnError.authorizedStudySites.map((studySite) => (
                <li key={studySite.id}>
                  {customRich(tStudySites, 'existingSite', {
                    params: {
                      name: () =>
                        `${studySite.site.name}${studySite.study.organizationVersion.isCR ? ` (${studySite.site.organization.name})` : ''}`,
                      studyPerimeterUrl: `/etudes/${studySite.studyId}/perimetre`,
                      studyName: studySite.study.name,
                    },
                  })}
                </li>
              ))}
            {sitesOnError &&
              sitesOnError.unauthorizedStudySites.map((studySite) => (
                <li key={studySite.site.name}>
                  {tStudySites('existingUnauthorizedSite', {
                    name: `${studySite.site.name}${studySite.study.organizationVersion.isCR ? ` (${studySite.site.organization.name})` : ''}`,
                    count: studySite.count,
                  })}
                </li>
              ))}
          </ul>
        </div>
      </Modal>
    </Form>
  )
}

export default EditOrganizationForm
