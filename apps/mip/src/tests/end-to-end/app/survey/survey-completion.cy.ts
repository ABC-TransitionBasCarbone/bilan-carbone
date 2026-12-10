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
      if ($body.find('[data-testid="survey-complete-button"]').length > 0) {
        cy.getByTestId('survey-complete-button').click()
        cy.get('body').then(($body) => {
          if ($body.find('[data-testid="survey-category-interstitial"]').length > 0) {
            cy.getByTestId('survey-complete-button').click()
          }
        })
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

    cy.reload()

    cy.url().should('include', `/${surveyId}/results`)
    cy.getByTestId('survey-completion-footprint-banner').should('be.visible')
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
