// Browser integration test: authentication responses are mocked, so this is not an end-to-end test.
describe('MFA login', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/auth/providers', {
      credentials: { id: 'credentials', name: 'Credentials', type: 'credentials' },
    })
    cy.intercept('GET', '/api/auth/csrf', { csrfToken: 'test-token' })
  })

  it('clears the challenge and code when changing accounts', () => {
    let attempts = 0
    cy.intercept('POST', '/api/auth/callback/credentials', (request) => {
      attempts += 1
      const error = attempts === 2 ? 'CredentialsSignin' : 'MFA_REQUIRED'
      request.reply({ statusCode: 401, body: { url: `${new URL(request.url).origin}/api/auth/error?error=${error}` } })
    }).as('mfaLogin')

    cy.visit('/login')
    cy.getByTestId('input-email').find('input').type('mfa@example.com')
    cy.getByTestId('input-password').find('input').type('password')
    cy.getByTestId('login-button').click()
    cy.wait('@mfaLogin')
    cy.get('input[autocomplete="one-time-code"]').type('123456')

    cy.getByTestId('input-email').find('input').clear().type('other@example.com')
    cy.get('input[autocomplete="one-time-code"]').should('not.exist')
    cy.getByTestId('login-button').click()
    cy.wait('@mfaLogin').then(({ request }) => {
      const body = new URLSearchParams(request.body)
      cy.wrap(body.get('email')).should('eq', 'other@example.com')
      cy.wrap(body.has('totp')).should('eq', false)
    })

    cy.getByTestId('input-email').find('input').clear().type('mfa@example.com')
    cy.getByTestId('login-button').click()
    cy.wait('@mfaLogin')
    cy.get('input[autocomplete="one-time-code"]').should('have.value', '')
  })

  it('ignores a challenge received after the email changes', () => {
    let releaseResponse: (() => void) | undefined
    cy.intercept('POST', '/api/auth/callback/credentials', (request) => {
      return new Cypress.Promise<void>((resolve) => {
        releaseResponse = () => {
          request.reply({
            statusCode: 401,
            body: { url: `${new URL(request.url).origin}/api/auth/error?error=MFA_REQUIRED` },
          })
          resolve()
        }
      })
    }).as('delayedMfaLogin')

    cy.visit('/login')
    cy.getByTestId('input-email').find('input').type('mfa@example.com')
    cy.getByTestId('input-password').find('input').type('password')
    cy.getByTestId('login-button').click()
    cy.wrap(null).should(() => {
      if (!releaseResponse) {
        throw new Error('Login request has not been intercepted')
      }
    })
    cy.getByTestId('input-email').find('input').clear().type('other@example.com')
    cy.then(() => releaseResponse?.())
    cy.wait('@delayedMfaLogin')
    cy.getByTestId('login-button').should('not.be.disabled')
    cy.get('input[autocomplete="one-time-code"]').should('not.exist')
  })
})
