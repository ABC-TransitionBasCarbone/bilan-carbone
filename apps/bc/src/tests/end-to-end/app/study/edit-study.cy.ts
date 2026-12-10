import dayjs from 'dayjs'

describe('Edit study', () => {
  before(() => {
    cy.resetTestDatabase()
  })

  beforeEach(() => {
    cy.intercept('POST', '**/etudes/creer**').as('create')
  })

  it('Should be able to edit a study sites', () => {
    cy.login('bc-admin-0@yopmail.com', 'password-0')
    cy.url().should('not.include', '/login')

    cy.visit('/etudes/creer')
    cy.getByTestId('organization-sites-select-all-checkbox').click()
    cy.getByTestId('organization-sites-select-all-checkbox').find('input').should('be.checked')
    cy.getByTestId('organization-sites-select-all-checkbox').click()
    cy.getByTestId('organization-sites-select-all-checkbox').find('input').should('not.be.checked')
    cy.getByTestId('organization-sites-checkbox').eq(1).click()
    cy.getByTestId('organization-sites-checkbox').eq(1).find('input').should('be.checked')
    cy.getByTestId('organization-sites-etp').eq(1).find('input').should('be.enabled')
    cy.getByTestId('organization-sites-etp').eq(1).find('input').clear()
    cy.getByTestId('organization-sites-etp').eq(1).find('input').type('1')
    cy.getByTestId('organization-sites-etp').eq(1).find('input').should('have.value', '1')
    cy.getByTestId('organization-sites-ca').eq(1).find('input').clear()
    cy.getByTestId('organization-sites-ca').eq(1).find('input').type('1')
    cy.getByTestId('organization-sites-ca').eq(1).find('input').should('have.value', '1')

    cy.getByTestId('new-study-organization-button').should('not.be.disabled')
    cy.getByTestId('new-study-organization-button').click()

    cy.getByTestId('new-study-name').type('My new study')
    cy.getByTestId('new-validator-name').within(() => {
      cy.get('input').type('bc-collaborator-0@yopmail.com')
    })
    cy.get('[data-option-index="0"]').click()

    cy.getByTestId('new-study-endDate').within(() => {
      cy.get('span').first().type(dayjs().add(1, 'y').format('DD/MM/YYYY'))
    })
    cy.getByTestId('new-study-level').click()
    cy.get('[data-value="Initial"]').click()
    cy.getByTestId('new-study-create-button').click()

    cy.wait('@create').its('response.statusCode').should('eq', 200)
    cy.location('pathname')
      .should('match', /^\/etudes\/[^/]+\/comptabilisation\/saisie-des-donnees$/)
      .then((path) => cy.visit(`${path.split('/').slice(0, 3).join('/')}/perimetre`))

    cy.getByTestId('sites-table-row').should('have.length', 1)
    cy.getByTestId('sites-etp').should('have.text', '1')
    cy.getByTestId('sites-ca').should('have.text', '1')

    cy.getByTestId('edit-study-sites').click()
    cy.getByTestId('sites-name').eq(1).invoke('text').should('not.be.empty').as('newSiteName', { type: 'static' })

    cy.getByTestId('organization-sites-checkbox').first().find('input').should('be.checked')
    cy.getByTestId('organization-sites-checkbox').first().click()
    cy.getByTestId('organization-sites-checkbox').first().find('input').should('not.be.checked')
    cy.getByTestId('organization-sites-checkbox').eq(1).click()
    cy.getByTestId('organization-sites-checkbox').eq(1).find('input').should('be.checked')
    cy.getByTestId('organization-sites-etp').eq(1).find('input').should('be.enabled')
    cy.getByTestId('organization-sites-etp').eq(1).find('input').clear()
    cy.getByTestId('organization-sites-etp').eq(1).find('input').type('2')
    cy.getByTestId('organization-sites-etp').eq(1).find('input').should('have.value', '2')
    cy.getByTestId('organization-sites-ca').eq(1).find('input').clear()
    cy.getByTestId('organization-sites-ca').eq(1).find('input').type('2')
    cy.getByTestId('organization-sites-ca').eq(1).find('input').should('have.value', '2')
    cy.getByTestId('organization-sites-ca')
      .eq(1)
      .find('input')
      .then(($input) => {
        cy.intercept('GET', '**/perimetre?_rsc=*').as('perimeterRefresh')
        cy.contains('label', 'Bilan GES Réglementaire').click()
        cy.wait('@perimeterRefresh')
        cy.wrap($input).its('0.isConnected').should('eq', false)
      })
    cy.getByTestId('organization-sites-etp').eq(1).find('input').should('have.value', '2')
    cy.getByTestId('organization-sites-ca').eq(1).find('input').should('have.value', '2')
    cy.getByTestId('organization-sites-checkbox').first().find('input').should('not.be.checked')
    cy.getByTestId('organization-sites-checkbox').eq(1).find('input').should('be.checked')
    cy.getByTestId('confirm-edit-study-sites').click()
    cy.getByTestId('replicate-sites-changes-modal').within(() => {
      cy.contains('button', 'Non').click()
    })

    cy.getByTestId('sites-table-row').should('have.length', 1)
    cy.getByTestId('sites-etp').should('have.text', '2')
    cy.getByTestId('sites-ca').should('have.text', '2')
    cy.getByTestId('edit-study-sites').click()
    cy.getByTestId('organization-sites-ca').first().find('input').clear()
    cy.getByTestId('organization-sites-ca').first().find('input').type('3')
    cy.getByTestId('cancel-edit-study-sites').click()
    cy.getByTestId('edit-study-sites').click()
    cy.getByTestId('organization-sites-ca').first().find('input').should('have.value', '2')
    cy.getByTestId('cancel-edit-study-sites').click()
    cy.reload()
    cy.getByTestId('sites-table-row').should('have.length', 1)
    cy.get('@newSiteName').then((name) => {
      cy.getByTestId('sites-name').should('have.text', name)
    })
    cy.getByTestId('sites-etp').should('have.text', '2')
    cy.getByTestId('sites-ca').should('have.text', '2')
  })
})
