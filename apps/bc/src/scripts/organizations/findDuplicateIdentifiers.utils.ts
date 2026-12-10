import type { Organization } from '@abc-transitionbascarbone/common/db'

type OrganizationIdentifiers = Pick<Organization, 'id' | 'name' | 'wordpressId' | 'siret'>

export const getDuplicateIdentifiers = (organizations: OrganizationIdentifiers[]) => {
  const organizationsByIdentifier = new Map<string, OrganizationIdentifiers[]>()

  for (const organization of organizations) {
    for (const identifier of new Set([organization.wordpressId, organization.siret])) {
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
        .map(({ id, name, wordpressId, siret }) => ({
          identifier,
          organizationId: id,
          name,
          wordpressId,
          siret,
        })),
    )
}
