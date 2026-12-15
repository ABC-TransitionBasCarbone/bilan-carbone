import axios from 'axios'

const ASSOCIATION_API_URL = 'https://lecompteasso.associations.gouv.fr/apim/api-asso/api/structure'

type AssociationResponse = {
  id_siren?: string
  id_rna?: string
  identite?: {
    id_siret_siege?: string
    nom?: string
    id_forme_juridique?: number
  }
  etablissements?: { id_siret?: string; actif?: boolean }[]
}

export const getAssociationByIdentifier = async (identifier: string) => {
  const normalizedIdentifier = identifier.trim().toUpperCase()

  try {
    const { data } = await axios.get<AssociationResponse>(
      `${ASSOCIATION_API_URL}/${encodeURIComponent(normalizedIdentifier)}`,
    )
    const siret =
      data.identite?.id_siret_siege ?? data.etablissements?.find((etablissement) => etablissement.actif)?.id_siret
    // We need that because the api accepts also id in their database, so too much things could be false positive.
    const matchesIdentifier =
      data.id_siren === normalizedIdentifier ||
      data.id_rna?.toUpperCase() === normalizedIdentifier ||
      data.identite?.id_siret_siege === normalizedIdentifier ||
      data.etablissements?.some((etablissement) => etablissement.id_siret === normalizedIdentifier)
    const organizationIdentifier = /^\d{14}$/.test(normalizedIdentifier)
      ? normalizedIdentifier
      : (siret ?? data.id_siren ?? data.id_rna)

    if (!matchesIdentifier || !data.identite?.nom || !organizationIdentifier) {
      return null
    }
    // Codes juridiques des associations :
    // 9210 : Association non déclarée
    // 9220 : Association déclarée
    // 9221 : Association déclarée d'insertion par l'économique
    // 9222 : Association intermédiaire
    // 9223 : Groupement d'employeurs
    // 9224 : Association d'avocats à responsabilité professionnelle individuelle
    // 9230 : Association déclarée, reconnue d'utilité publique
    // 9240 : Congrégation
    // 9260 : Association de droit local (Bas-Rhin, Haut-Rhin et Moselle)
    const associationCategories = [9210, 9220, 9221, 9222, 9223, 9224, 9230, 9240, 9260]

    const categorieJuridique = data.identite.id_forme_juridique ?? 0
    const isAssociation = associationCategories.includes(categorieJuridique)
    if (!isAssociation) {
      return null
    }

    return {
      name: data.identite.nom,
      identifier: organizationIdentifier,
      ...(data.id_siren && { siren: data.id_siren }),
      ...(data.id_rna && { rna: data.id_rna.toUpperCase() }),
    }
  } catch (error) {
    console.error('Error getting association by identifier:', error)
    return null
  }
}

export const getCompanyName = async (siret: string) => {
  const trimmedSiret = siret.trim()
  if (!trimmedSiret || trimmedSiret.length !== 14) {
    return null
  }

  const result = await axios.get(`${process.env.INSEE_SERVICE_URL}/${trimmedSiret}`, {
    headers: {
      'X-INSEE-Api-Key-Integration': process.env.INSEE_API_SECRET,
    },
  })

  return result.data.etablissement?.uniteLegale?.denominationUniteLegale as string
}
