type OrganizationIdentifiers = {
  wordpressId?: string | null
  siret?: string | null
  rna?: string | null
  siren?: string | null
}

export const getOrganizationWordpressId = ({ wordpressId, siret, rna, siren }: OrganizationIdentifiers) =>
  wordpressId || siret?.trim() || rna?.trim().toUpperCase() || siren?.trim() || null
