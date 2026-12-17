describe('Survey completion', () => {
  const surveyId = 'campaign-admin-seed-id'

  before(() => {
    cy.resetTestDatabase()
  })

  const completeSurveyFromCurrentPage = (remainingSteps = 200) => {
    if (remainingSteps <= 0) {
      throw new Error('Survey completion exceeded maximum number of navigation steps')
    }

    cy.get('body').then(($body) => {
      if ($body.find('[data-testid="survey-start-button"]').length > 0) {
        cy.getByTestId('survey-start-button').click()
        completeSurveyFromCurrentPage(remainingSteps - 1)
        return
      }

      if ($body.find('[data-testid="survey-complete-button"]').length > 0) {
        cy.getByTestId('survey-complete-button').click()
        cy.get('body').then(($bodyAfterFirstClick) => {
          if ($bodyAfterFirstClick.find('[data-testid="survey-category-interstitial"]').length > 0) {
            cy.getByTestId('survey-complete-button').click()
          }
        })
        return
      }

      if ($body.find('[data-testid="survey-category-interstitial"]').length > 0) {
        cy.getByTestId('survey-next-button').click()
        completeSurveyFromCurrentPage(remainingSteps - 1)
        return
      }

      cy.getByTestId('survey-next-button').click()
      completeSurveyFromCurrentPage(remainingSteps - 1)
    })
  }

  it('renders completion page and keeps it after refresh', () => {
    cy.visit(`/${surveyId}/results`)

    cy.getByTestId('survey-completion-footprint-banner').should('be.visible')
    cy.getByTestId('survey-completion-footprint-banner').within(() => {
      cy.get('[role="meter"]').should('be.visible')
      cy.contains('[role="tab"]', 'A quoi cela équivaut ?').click()
      cy.get('[role="tab"][aria-selected="true"]').should('contain.text', 'A quoi cela équivaut ?')
    })
    cy.getByTestId('survey-completion-equivalent').should('be.visible')
    cy.getByTestId('survey-completion-summary').should('contain.text', 'Détail de mon empreinte')
    cy.getByTestId('survey-completion-actions').should('be.visible')
    cy.get('img[alt="France Travail"]').should('be.visible')

    cy.reload()

    cy.url().should('include', `/${surveyId}/results`)
    cy.getByTestId('survey-completion-footprint-banner').should('be.visible')
  })

  it('shows applicable actions and expands their descriptions without the FAQ', () => {
    cy.visit(`/${surveyId}/results`, {
      onBeforeLoad: (window) => {
        window.localStorage.setItem(
          `mip-publicodes-state-${surveyId}`,
          JSON.stringify({
            situation: {
              'alimentation . plats . végétalien . nombre': 0,
              'alimentation . plats . végétarien . nombre': 0,
              'alimentation . plats . viande blanche . nombre': 0,
              'alimentation . plats . viande rouge . nombre': 0,
              'alimentation . plats . poisson gras . nombre': 0,
              'alimentation . plats . poisson blanc . nombre': 0,
              'alimentation . boisson . chaude . café . nombre': 0,
              'alimentation . boisson . chaude . chocolat chaud . nombre': 2,
              'transport . avion . présent': 'oui',
              'transport . avion . court courrier . heures de vol': 2,
            },
          }),
        )
      },
    })

    cy.getByTestId('survey-completion-actions').should('contain.text', 'Vos actions individuelles')
    cy.getByTestId('pedagogy-section-ui . pédagogie . sous catégories . alimentation').within(() => {
      cy.contains('Se limiter à un chocolat chaud par jour').should('be.visible')
    })
    cy.getByTestId('pedagogy-section-ui . pédagogie . sous catégories . alimentation . boisson').within(() => {
      cy.contains('summary', 'Se limiter à un chocolat chaud par jour').click()
      cy.contains('Réduire sa consommation de chocolat chaud').should('be.visible')
    })
    cy.getByTestId('pedagogy-section-ui . pédagogie . sous catégories . alimentation')
      .should('contain.text', 'Opter pour un régime végétarien')
      .and('not.contain.text', 'Remplacer une tasse de café par du thé')
    cy.getByTestId('pedagogy-section-ui . pédagogie . sous catégories . transport . avion').within(() => {
      cy.contains('summary', "Ne plus prendre l'avion pour les déplacements professionnels").click()
      cy.contains('Arrêter de prendre l’avion pour les déplacements professionnels').should('be.visible')
    })
    cy.getByTestId('survey-completion-faq').should('not.exist')
  })

  it('respondent can complete survey and keep completion page after refresh', () => {
    cy.clearLocalStorage(`mip-publicodes-state-${surveyId}`)

    cy.visit(`/${surveyId}/survey`)
    cy.getByTestId('survey-start-button').click()

    completeSurveyFromCurrentPage()

    cy.url().should('include', `/${surveyId}/results`)
    cy.window().then((window) => {
      const state = JSON.parse(window.localStorage.getItem(`mip-publicodes-state-${surveyId}`) ?? '{}')
      expect(state.situation).to.deep.equal({})
    })
    cy.getByTestId('survey-completion-footprint-banner').should('be.visible')

    cy.reload()

    cy.url().should('include', `/${surveyId}/results`)
    cy.getByTestId('survey-completion-footprint-banner').should('be.visible')
    cy.getByTestId('survey-completion-actions').should('be.visible')
  })
})
