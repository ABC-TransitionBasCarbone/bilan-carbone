import type { Organization } from '@abc-transitionbascarbone/common/db'
import { getOrganizationWordpressId } from '../../utils/organizationIdentifier'

type OrganizationIdentifiers = Pick<Organization, 'id' | 'name' | 'wordpressId' | 'siret' | 'siren' | 'rna'>

const findDuplicates = (
  organizations: OrganizationIdentifiers[],
  identifiersFor: (organization: OrganizationIdentifiers) => (string | null)[],
) => {
  const organizationsByIdentifier = new Map<string, OrganizationIdentifiers[]>()

  for (const organization of organizations) {
    for (const identifier of new Set(identifiersFor(organization))) {
      if (identifier === null) {
        continue
      }

      const matches = organizationsByIdentifier.get(identifier) ?? []
      matches.push(organization)
      organizationsByIdentifier.set(identifier, matches)
    }
  }

  return [...organizationsByIdentifier.entries()]
    .filter(([, matches]) => matches.length > 1)
    .sort(([first], [second]) => first.localeCompare(second))
    .flatMap(([identifier, matches]) =>
      matches
        .sort((first, second) => first.id.localeCompare(second.id))
        .map(({ id, name, wordpressId, siret, rna, siren }) => ({
          identifier,
          organizationId: id,
          name,
          wordpressId,
          siret,
          rna,
          siren,
        })),
    )
}

export const getDuplicateIdentifiers = (organizations: OrganizationIdentifiers[]) =>
  findDuplicates(organizations, (organization) => [
    organization.wordpressId,
    organization.siret,
    getOrganizationWordpressId(organization),
  ])

export const getDuplicateWordpressIds = (organizations: OrganizationIdentifiers[]) =>
  findDuplicates(organizations, (organization) => [
    getOrganizationWordpressId(organization) ?? organization.wordpressId,
  ])
