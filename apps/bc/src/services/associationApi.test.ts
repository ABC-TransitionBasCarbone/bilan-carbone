import axios from 'axios'
import { getAssociationByIdentifier } from './associationApi'

jest.mock('axios')

const mockAxiosGet = axios.get as jest.Mock
const associationResponse = {
  id_siren: '538170093',
  id_rna: 'W763021036',
  identite: {
    id_siret_siege: '53817009300040',
    nom: 'ASSOCIATION POUR LA TRANSITION BAS CARBONE (ABC)',
    id_forme_juridique: 9220,
  },
  etablissements: [{ id_siret: '53817009300040', actif: false }],
}
const rnaOnlyAssociationResponse = {
  id_rna: 'W763021036',
  identite: {
    nom: 'ASSOCIATION POUR LA TRANSITION BAS CARBONE (ABC)',
    id_forme_juridique: 9220,
  },
}

describe('getAssociationByIdentifier', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAxiosGet.mockResolvedValue({ data: associationResponse })
  })

  it.each([
    ['538170093', '538170093'],
    ['53817009300040', '53817009300040'],
    ['w763021036', 'W763021036'],
  ])('looks up associations by identifier %s', async (identifier, normalizedIdentifier) => {
    await expect(getAssociationByIdentifier(identifier)).resolves.toEqual({
      name: associationResponse.identite.nom,
      identifier: associationResponse.identite.id_siret_siege,
      siren: associationResponse.id_siren,
      rna: associationResponse.id_rna,
      establishments: [],
    })
    expect(mockAxiosGet).toHaveBeenCalledWith(
      `https://lecompteasso.associations.gouv.fr/apim/api-asso/api/structure/${normalizedIdentifier}`,
    )
  })

  it('preserves the RNA when the association has no SIREN or SIRET', async () => {
    mockAxiosGet.mockResolvedValue({ data: rnaOnlyAssociationResponse })

    await expect(getAssociationByIdentifier('W763021036')).resolves.toEqual({
      name: rnaOnlyAssociationResponse.identite.nom,
      identifier: 'W763021036',
      rna: 'W763021036',
      establishments: [],
    })
  })

  it('preserves the SIRET of a secondary establishment', async () => {
    mockAxiosGet.mockResolvedValue({
      data: {
        ...associationResponse,
        etablissements: [...associationResponse.etablissements, { id_siret: '53817009300057', actif: true }],
      },
    })

    await expect(getAssociationByIdentifier(' 53817009300057 ')).resolves.toEqual({
      name: associationResponse.identite.nom,
      identifier: '53817009300057',
      siren: associationResponse.id_siren,
      rna: associationResponse.id_rna,
      establishments: [{ siret: '53817009300057', name: associationResponse.identite.nom, address: '' }],
    })
  })

  it('returns only active establishments with a SIRET and their available address', async () => {
    mockAxiosGet.mockResolvedValue({
      data: {
        ...associationResponse,
        etablissements: [
          ...associationResponse.etablissements,
          {
            id_siret: '53817009300057',
            actif: true,
            adresse: { num_voie: '12', type_voie: 'rue', voie: 'Verte', cp: '75000', commune: 'Paris' },
          },
          { id_siret: '53817009300065', actif: true },
          { actif: true },
          { id_siret: 'invalid', actif: true },
        ],
      },
    })

    await expect(getAssociationByIdentifier('538170093')).resolves.toMatchObject({
      establishments: [
        { siret: '53817009300057', name: associationResponse.identite.nom, address: '12 rue Verte 75000 Paris' },
        { siret: '53817009300065', name: associationResponse.identite.nom, address: '' },
      ],
    })
  })

  it('rejects API responses that do not match the requested identifier', async () => {
    mockAxiosGet.mockResolvedValue({
      data: {
        ...associationResponse,
        id_siren: '222222222',
        id_rna: 'W222222222',
        identite: { ...associationResponse.identite, id_siret_siege: '22222222200022' },
        etablissements: [],
      },
    })

    await expect(getAssociationByIdentifier('111111111')).resolves.toBeNull()
    await expect(getAssociationByIdentifier('11111111100011')).resolves.toBeNull()
  })

  it('rejects structures whose legal form is not an association', async () => {
    mockAxiosGet.mockResolvedValue({
      data: {
        ...associationResponse,
        identite: { ...associationResponse.identite, id_forme_juridique: 1000 },
      },
    })

    await expect(getAssociationByIdentifier('538170093')).resolves.toBeNull()
  })
})
