import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import UserSettingsView from '@cornflow-ui/core/views/UserSettingsView.vue'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import appConfig from '@/app/config'

const { changeLanguage, snackbar, authConfig, theme } = vi.hoisted(() => ({
  changeLanguage: vi.fn(),
  snackbar: vi.fn(),
  authConfig: { auth: { type: 'cornflow' }, initConfig: vi.fn(async () => undefined) },
  theme: { enabled: false, preference: { value: 'light' }, setPreference: vi.fn() },
}))

const cornflowAuth = vi.hoisted(() => ({
  logout: vi.fn(),
  mfaSetup: vi.fn(),
  mfaVerify: vi.fn(),
  createApiKey: vi.fn(),
  getApiKeyStatus: vi.fn(),
  revokeApiKey: vi.fn(),
}))
vi.mock('qrcode', () => ({ toDataURL: vi.fn(async () => 'data:image/png;base64,QR') }))

vi.mock('@cornflow-ui/core/plugins/i18n', () => ({ changeLanguage }))
vi.mock('@cornflow-ui/core/services/AuthServiceFactory', () => ({
  getSpecificAuthService: vi.fn(async () => cornflowAuth),
}))
vi.mock('@cornflow-ui/core/services/SnackbarService', () => ({ showSnackbar: snackbar }))
vi.mock('@cornflow-ui/core/config', () => ({ default: authConfig }))
vi.mock('@cornflow-ui/core/plugins/theme', async () => {
  const { ref } = await import('vue')
  const preference = ref('light')
  return {
    useTheme: () => {
      preference.value = theme.preference.value
      return { enabled: theme.enabled, preference, setPreference: theme.setPreference }
    },
  }
})

const messages = {
  settings: {
    user: 'User settings',
    userDescription: 'Your account, the language of the app and your password',
    username: 'User name',
    roles: 'Roles',
    theme: 'Appearance',
    selectTheme: 'Light, dark, or as your system is',
    light: 'Light',
    dark: 'Dark',
    system: 'As the system',
    language: 'Language',
    selectLanguage: 'The language the app shows',
    english: 'English',
    spanish: 'Spanish',
    french: 'French',
    portuguese: 'Portuguese',
    password: 'Password',
    changePassword: 'Choose a new password to sign in with',
    currentPassword: 'Current password',
    passwordChangeForced: 'Your password has expired or must be renewed. Set a new one to go on using the app.',
    snackbarMessageSuccessRelogin: 'Password updated. Sign in again with your new password.',
    newPassword: 'New password',
    confirmPassword: 'Repeat the new password',
    showPasswords: 'Show the passwords',
    hidePasswords: 'Hide the passwords',
    passwordNeeds: 'What the password needs',
    passwordRules: {
      length: 'At least {length} characters',
      characters: 'Upper and lower case letters, numbers and a special character',
      spaces: 'No spaces',
      digits: 'No runs of 6 or more digits (such as dates)',
      strength: 'Hard to guess: no common words or patterns',
      match: 'Both passwords match',
    },
    savePassword: 'Change password',
    snackbarMessageSuccess: 'Password updated successfully',
    snackbarMessageError: 'An error occurred while updating the password',
    mfaTitle: 'Two-factor authentication',
    mfaOn: 'On',
    mfaOff: 'Off',
    mfaEnableButton: 'Turn on two-factor authentication',
    mfaInvalidCode: 'Invalid authentication code',
    mfaEnrollError: 'Two-factor authentication could not be set up.',
    mfaEnableSuccess: 'Two-factor authentication is on.',
    mfaResetButton: 'Reset two-factor authentication',
    mfaResetSuccess: 'Two-factor authentication has been reset. Sign in again.',
    mfaResetError: 'Two-factor authentication could not be reset.',
    apiKeySuccess: 'Personal access token generated',
    apiKeyError: 'The personal access token could not be generated',
    apiKeyDisabled: 'Personal access tokens are turned off on this deployment.',
    apiKeyGenerateButton: 'Generate token',
    apiKeyActive: 'Active',
    apiKeyExpired: 'Expired',
    apiKeyNone: 'No active token',
    apiKeyScopeFull: 'Full access',
    apiKeyScopeRead: 'Read-only',
    apiKeyDates: 'Created {issued} · expires {expires} ({days} days left)',
    apiKeyExpiredOn: 'Expired on {expires}.',
    apiKeyGrace: 'The token it replaced keeps working until {until}.',
    apiKeyReplaceButton: 'Replace token',
    apiKeyRevokeButton: 'Revoke token',
    apiKeyRevokeConfirm: 'Scripts that use this token stop working at once.',
    apiKeyRevokeSuccess: 'Personal access token revoked',
    apiKeyRevokeError: 'The personal access token could not be revoked',
    cancel: 'Cancel',
  },
}

let getLanguages: ReturnType<typeof vi.spyOn>

async function mountView({ authType = 'cornflow', path = '/user-settings', mfaEnabled = false } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: messages, es: messages } })
  authConfig.auth.type = authType
  const store = useGeneralStore()
  store.user = {
    id: 7,
    username: 'aruiz',
    fullName: 'Ana Ruiz',
    email: 'ana@example.com',
    roles: [{ id: 1, name: 'planner' }, { id: 2, name: 'admin' }],
    mfaEnabled,
  } as any
  store.changeUserPassword = vi.fn(async () => ({ success: true })) as any
  store.resetUserMfa = vi.fn(async () => true) as any
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/user-settings', component: { template: '<div />' } },
      { path: '/sign-in', component: { template: '<div />' } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(UserSettingsView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  return { wrapper, store, i18n, router }
}

const field = (wrapper: any, id: string) => wrapper.find(`[data-testid="${id}"]`)
const rule = (wrapper: any, key: string) => wrapper.find(`[data-testid="settings-rule-${key}"]`)

async function typePasswords(wrapper: any, password: string, repeated = password) {
  await field(wrapper, 'settings-new-password').setValue(password)
  await field(wrapper, 'settings-confirm-password').setValue(repeated)
}

describe('UserSettingsView', () => {
  let wrapper: any

  beforeEach(() => {
    vi.clearAllMocks()
    cornflowAuth.getApiKeyStatus.mockResolvedValue({ status: { active: false } })
    getLanguages = vi.spyOn(appConfig, 'getLanguages').mockReturnValue([])
    theme.enabled = false
    theme.preference.value = 'light'
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.restoreAllMocks()
  })

  test('marks the parts its tour points at', async () => {
    ;({ wrapper } = await mountView())
    for (const part of ['settings-account', 'settings-language', 'settings-password']) {
      expect(wrapper.find(`[data-tour="${part}"]`).exists(), part).toBe(true)
    }
  })

  test('shows who is signed in: name, e-mail, user name and roles', async () => {
    ;({ wrapper } = await mountView())
    const account = field(wrapper, 'settings-account')
    expect(account.find('.user-settings__name').text()).toBe('Ana Ruiz')
    expect(account.text()).toContain('ana@example.com')
    expect(account.text()).toContain('User name: aruiz')
    expect(account.findAll('.core-badge').map((badge: any) => badge.text())).toEqual(['planner', 'admin'])
    expect(account.find('.user-settings__avatar').text()).toBe('A')
  })

  describe('appearance', () => {
    test('shows only when the app offers dark mode', async () => {
      ;({ wrapper } = await mountView())
      expect(field(wrapper, 'settings-theme').exists()).toBe(false)
      wrapper.unmount()
      theme.enabled = true
      ;({ wrapper } = await mountView())
      expect(field(wrapper, 'settings-theme').exists()).toBe(true)
    })

    test('offers light, dark and the system, the chosen one picked; picking one changes it', async () => {
      theme.enabled = true
      theme.preference.value = 'system'
      ;({ wrapper } = await mountView())
      const options = wrapper.findAll('[data-testid="settings-theme"] [role="radio"]')
      expect(options.map((option: any) => [option.text(), option.attributes('aria-checked')])).toEqual([
        ['Light', 'false'],
        ['Dark', 'false'],
        ['As the system', 'true'],
      ])
      await options[1].trigger('click')
      expect(theme.setPreference).toHaveBeenCalledWith('dark')
    })
  })

  describe('language', () => {
    test('offers every core language when the app names none', async () => {
      ;({ wrapper } = await mountView())
      expect(wrapper.vm.languages).toEqual([
        { label: 'English', value: 'en' },
        { label: 'Spanish', value: 'es' },
        { label: 'French', value: 'fr' },
        { label: 'Portuguese', value: 'pt' },
      ])
    })

    test('offers only the languages the app names, in its order', async () => {
      getLanguages.mockReturnValue(['es', 'en'])
      ;({ wrapper } = await mountView())
      expect(wrapper.vm.languages.map((l: any) => l.value)).toEqual(['es', 'en'])
    })

    test('leaves out languages the core does not have, and warns each time the list is rebuilt', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const warnings = () => warn.mock.calls.filter(([msg]) => String(msg).includes('[i18n] Language "de"')).length
      getLanguages.mockReturnValue(['en', 'de'])
      let i18n: any
      ;({ wrapper, i18n } = await mountView())
      expect(wrapper.vm.languages.map((l: any) => l.value)).toEqual(['en'])
      expect(warnings()).toBe(1)

      i18n.global.locale.value = 'es'
      await flushPromises()
      expect(warnings()).toBe(2)
    })

    test('picking one switches the app to it', async () => {
      let i18n: any
      ;({ wrapper, i18n } = await mountView())
      // The select works with the position of the option: Spanish is the second one.
      await field(wrapper, 'settings-language').setValue('1')
      expect(i18n.global.locale.value).toBe('es')
      expect(changeLanguage).toHaveBeenCalledWith('es')
    })
  })

  describe('password', () => {
    const STRONG = 'Granite-Orbit-47x'

    async function typeAll(wrapper: any, current: string, password: string, repeated = password) {
      await field(wrapper, 'settings-current-password').setValue(current)
      await typePasswords(wrapper, password, repeated)
      // The strength check loads its dictionaries on demand.
      await vi.waitFor(() => expect(rule(wrapper, 'strength').exists()).toBe(true))
      await flushPromises()
    }

    test('shows only when the app signs in with Cornflow', async () => {
      ;({ wrapper } = await mountView({ authType: 'azure' }))
      expect(field(wrapper, 'settings-password').exists()).toBe(false)
      wrapper.unmount()
      ;({ wrapper } = await mountView())
      expect(field(wrapper, 'settings-password').exists()).toBe(true)
    })

    test("ticks what cornflow's password policy needs as it is typed", async () => {
      ;({ wrapper } = await mountView())

      await typeAll(wrapper, 'old', 'Plan 2026!')
      expect(rule(wrapper, 'length').classes()).not.toContain('is-met')
      expect(rule(wrapper, 'characters').classes()).toContain('is-met')
      expect(rule(wrapper, 'spaces').classes()).not.toContain('is-met')

      await typeAll(wrapper, 'old', 'Report-20261123x')
      expect(rule(wrapper, 'digits').classes()).not.toContain('is-met')

      await typeAll(wrapper, 'old', 'Password1234!')
      expect(rule(wrapper, 'length').classes()).toContain('is-met')
      expect(rule(wrapper, 'strength').classes()).not.toContain('is-met')

      await vi.waitFor(async () => {
        await typeAll(wrapper, 'old', STRONG)
        expect(rule(wrapper, 'strength').classes()).toContain('is-met')
      })

      await typeAll(wrapper, 'old', STRONG, `${STRONG}?`)
      expect(rule(wrapper, 'match').classes()).not.toContain('is-met')
      expect(wrapper.find('.core-text-field.is-invalid').exists()).toBe(true)
    })

    test('is sent only with the current password and a new one that meets it all', async () => {
      ;({ wrapper } = await mountView())
      const save = () => field(wrapper, 'settings-save-password')
      expect(save().attributes('disabled')).toBeDefined()

      await typeAll(wrapper, '', STRONG)
      await vi.waitFor(() => expect(rule(wrapper, 'strength').classes()).toContain('is-met'))
      expect(save().attributes('disabled')).toBeDefined()

      await field(wrapper, 'settings-current-password').setValue('Old-Passphrase!1')
      expect(save().attributes('disabled')).toBeUndefined()
    })

    test('the eye shows and hides the passwords', async () => {
      ;({ wrapper } = await mountView())
      const types = () =>
        ['settings-current-password', 'settings-new-password', 'settings-confirm-password'].map((id) =>
          field(wrapper, id).attributes('type'),
        )
      expect(types()).toEqual(['password', 'password', 'password'])
      await field(wrapper, 'settings-show-passwords').trigger('click')
      expect(types()).toEqual(['text', 'text', 'text'])
    })

    test('saving changes it and, since every session closes, signs in again', async () => {
      let store: any
      let router: any
      ;({ wrapper, store, router } = await mountView())
      await typeAll(wrapper, 'Old-Passphrase!1', STRONG)
      await vi.waitFor(() => expect(rule(wrapper, 'strength').classes()).toContain('is-met'))
      await field(wrapper, 'settings-password').trigger('submit')
      await flushPromises()

      expect(store.changeUserPassword).toHaveBeenCalledWith(7, STRONG, 'Old-Passphrase!1')
      expect(snackbar).toHaveBeenCalledWith('Password updated. Sign in again with your new password.', 'success')
      expect(cornflowAuth.logout).toHaveBeenCalled()
      expect(router.currentRoute.value.path).toBe('/sign-in')
    })

    test("a change the server refuses says why and keeps what was typed", async () => {
      let store: any
      ;({ wrapper, store } = await mountView())
      store.changeUserPassword.mockResolvedValueOnce({ success: false, message: 'The password has been used recently' })
      await typeAll(wrapper, 'Old-Passphrase!1', STRONG)
      await vi.waitFor(() => expect(rule(wrapper, 'strength').classes()).toContain('is-met'))
      await field(wrapper, 'settings-password').trigger('submit')
      await flushPromises()

      expect(snackbar).toHaveBeenLastCalledWith('The password has been used recently', 'error')
      expect((field(wrapper, 'settings-new-password').element as HTMLInputElement).value).toBe(STRONG)
      expect(cornflowAuth.logout).not.toHaveBeenCalled()
    })

    test('a change that fails says so', async () => {
      let store: any
      ;({ wrapper, store } = await mountView())
      vi.spyOn(console, 'error').mockImplementation(() => {})
      store.changeUserPassword.mockRejectedValueOnce(new Error('offline'))
      await typeAll(wrapper, 'Old-Passphrase!1', STRONG)
      await vi.waitFor(() => expect(rule(wrapper, 'strength').classes()).toContain('is-met'))
      await field(wrapper, 'settings-password').trigger('submit')
      await flushPromises()

      expect(snackbar).toHaveBeenLastCalledWith('An error occurred while updating the password', 'error')
    })

    test('a password that must be changed says so', async () => {
      ;({ wrapper } = await mountView({ path: '/user-settings?changePassword=true' }))
      expect(field(wrapper, 'settings-password-forced').text()).toBe(
        'Your password has expired or must be renewed. Set a new one to go on using the app.',
      )
      wrapper.unmount()

      ;({ wrapper } = await mountView())
      expect(field(wrapper, 'settings-password-forced').exists()).toBe(false)
    })
  })

  describe('two-factor authentication', () => {
    test('shows only when the app signs in with Cornflow', async () => {
      ;({ wrapper } = await mountView({ authType: 'azure' }))
      expect(field(wrapper, 'settings-mfa').exists()).toBe(false)
    })

    test('says whether it is on', async () => {
      ;({ wrapper } = await mountView())
      expect(field(wrapper, 'settings-mfa-status').text()).toBe('Off')
      wrapper.unmount()

      ;({ wrapper } = await mountView({ mfaEnabled: true }))
      expect(field(wrapper, 'settings-mfa-status').text()).toBe('On')
    })

    test('turning it on: QR code and secret, first code, then the backup codes', async () => {
      cornflowAuth.mfaSetup.mockResolvedValue({ success: true, secret: 'ABC', provisioningUri: 'otpauth://totp/x' })
      cornflowAuth.mfaVerify.mockResolvedValue({ backupCodes: ['a1', 'b2'] })
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-mfa-enable').trigger('click')
      await flushPromises()
      expect(field(wrapper, 'settings-mfa-qr').attributes('src')).toBe('data:image/png;base64,QR')
      expect(field(wrapper, 'settings-mfa-secret').text()).toBe('ABC')

      await field(wrapper, 'settings-mfa-code').setValue('123456')
      await field(wrapper, 'settings-mfa-enroll').trigger('submit')
      await flushPromises()
      expect(cornflowAuth.mfaVerify).toHaveBeenCalledWith('123456')
      expect(field(wrapper, 'settings-mfa-backup-codes').findAll('code').map((c: any) => c.text())).toEqual([
        'a1',
        'b2',
      ])
      expect(field(wrapper, 'settings-mfa-status').text()).toBe('On')

      await field(wrapper, 'settings-mfa-backup-done').trigger('click')
      expect(snackbar).toHaveBeenCalledWith('Two-factor authentication is on.', 'success')
      expect(field(wrapper, 'settings-mfa-reset').exists()).toBe(true)
    })

    test('a wrong first code keeps it off', async () => {
      cornflowAuth.mfaSetup.mockResolvedValue({ success: true, secret: 'ABC', provisioningUri: 'otpauth://totp/x' })
      cornflowAuth.mfaVerify.mockResolvedValue(null)
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-mfa-enable').trigger('click')
      await flushPromises()
      await field(wrapper, 'settings-mfa-code').setValue('000000')
      await field(wrapper, 'settings-mfa-enroll').trigger('submit')
      await flushPromises()

      expect(snackbar).toHaveBeenCalledWith('Invalid authentication code', 'error')
      expect(field(wrapper, 'settings-mfa-enroll').exists()).toBe(true)
      expect(field(wrapper, 'settings-mfa-status').text()).toBe('Off')
    })

    test('cancelling the enrollment goes back', async () => {
      cornflowAuth.mfaSetup.mockResolvedValue({ success: true, secret: 'ABC', provisioningUri: 'otpauth://totp/x' })
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-mfa-enable').trigger('click')
      await flushPromises()
      await field(wrapper, 'settings-mfa-cancel').trigger('click')

      expect(field(wrapper, 'settings-mfa-enable').exists()).toBe(true)
    })

    test('an enrollment that cannot start says so', async () => {
      cornflowAuth.mfaSetup.mockResolvedValue({ success: false })
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-mfa-enable').trigger('click')
      await flushPromises()

      expect(snackbar).toHaveBeenCalledWith('Two-factor authentication could not be set up.', 'error')
    })

    test('a deployment without two-factor authentication says so in place of the button', async () => {
      cornflowAuth.mfaSetup.mockResolvedValue({ success: false, unavailable: true })
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-mfa-enable').trigger('click')
      await flushPromises()

      expect(field(wrapper, 'settings-mfa-unavailable').exists()).toBe(true)
      expect(field(wrapper, 'settings-mfa-enable').exists()).toBe(false)
      expect(snackbar).not.toHaveBeenCalled()
    })

    test('resetting it, once confirmed, closes the session', async () => {
      let store: any
      let router: any
      ;({ wrapper, store, router } = await mountView({ mfaEnabled: true }))

      await field(wrapper, 'settings-mfa-reset').trigger('click')
      await flushPromises()
      const confirm = [...document.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Reset two-factor authentication' && !b.closest('[data-testid="settings-mfa"]'),
      )
      confirm!.click()
      await flushPromises()

      expect(store.resetUserMfa).toHaveBeenCalledWith(7)
      expect(snackbar).toHaveBeenCalledWith('Two-factor authentication has been reset. Sign in again.', 'success')
      expect(cornflowAuth.logout).toHaveBeenCalled()
      expect(router.currentRoute.value.path).toBe('/sign-in')
    })
  })

  describe('personal access token', () => {
    test('shows when the app signs in with Cornflow and offers it', async () => {
      ;({ wrapper } = await mountView({ authType: 'azure' }))
      expect(field(wrapper, 'settings-api-key').exists()).toBe(false)
      wrapper.unmount()

      ;({ wrapper } = await mountView())
      expect(field(wrapper, 'settings-api-key').exists()).toBe(true)
    })

    test('generates a read-only token and shows it once', async () => {
      cornflowAuth.createApiKey.mockResolvedValue({ success: true, apiKey: 'key-123' })
      ;({ wrapper } = await mountView())

      expect(field(wrapper, 'settings-api-key-code').exists()).toBe(false)
      await field(wrapper, 'settings-api-key-read-only').trigger('click')
      await field(wrapper, 'settings-api-key-form').trigger('submit')
      await flushPromises()

      expect(cornflowAuth.createApiKey).toHaveBeenCalledWith(undefined, 'read')
      expect(field(wrapper, 'settings-api-key-value').text()).toBe('key-123')
    })

    test('a user with two-factor authentication confirms it with a code', async () => {
      cornflowAuth.createApiKey.mockResolvedValue({ success: true, apiKey: 'key-123' })
      ;({ wrapper } = await mountView({ mfaEnabled: true }))

      expect(field(wrapper, 'settings-api-key-generate').attributes('disabled')).toBeDefined()
      await field(wrapper, 'settings-api-key-code').setValue('123456')
      await field(wrapper, 'settings-api-key-form').trigger('submit')
      await flushPromises()

      expect(cornflowAuth.createApiKey).toHaveBeenCalledWith('123456', undefined)
    })

    test('a deployment with tokens off says so instead of the form', async () => {
      cornflowAuth.createApiKey.mockResolvedValue({ success: false, disabled: true })
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-api-key-form').trigger('submit')
      await flushPromises()

      expect(field(wrapper, 'settings-api-key-disabled').text()).toBe(
        'Personal access tokens are turned off on this deployment.',
      )
      expect(field(wrapper, 'settings-api-key-form').exists()).toBe(false)
    })

    test('a token the server refuses says why', async () => {
      cornflowAuth.createApiKey.mockResolvedValue({ success: false, message: 'Invalid code' })
      ;({ wrapper } = await mountView())

      await field(wrapper, 'settings-api-key-form').trigger('submit')
      await flushPromises()

      expect(snackbar).toHaveBeenCalledWith('Invalid code', 'error')
      expect(field(wrapper, 'settings-api-key-result').exists()).toBe(false)
    })

    describe('the token on record', () => {
      const ACTIVE = {
        active: true,
        scope: 'read',
        issuedAt: '2026-12-03T10:00:00+00:00',
        expiresAt: '2027-12-03T10:00:00+00:00',
        daysLeft: 358,
      }
      const dialogButton = (text: string) =>
        [...document.body.querySelectorAll('button')].find(
          (b) => b.textContent?.trim() === text && !b.closest('[data-testid="settings-api-key"]'),
        )

      test('without a token it says so and offers no revoke', async () => {
        ;({ wrapper } = await mountView())
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-state').text()).toBe('No active token')
        expect(field(wrapper, 'settings-api-key-dates').exists()).toBe(false)
        expect(field(wrapper, 'settings-api-key-revoke').exists()).toBe(false)
        expect(field(wrapper, 'settings-api-key-generate').text()).toBe('Generate token')
      })

      test('an active token shows its scope, dates and days left', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValue({ status: ACTIVE })
        ;({ wrapper } = await mountView())
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-state').text()).toBe('Active')
        expect(field(wrapper, 'settings-api-key-scope').text()).toBe('Read-only')
        const dates = field(wrapper, 'settings-api-key-dates').text()
        expect(dates).toContain('2026')
        expect(dates).toContain('2027')
        expect(dates).toContain('358 days left')
        expect(field(wrapper, 'settings-api-key-generate').text()).toBe('Replace token')
      })

      test('an expired token says when it expired', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValue({
          status: { ...ACTIVE, active: false, scope: 'full', daysLeft: -2 },
        })
        ;({ wrapper } = await mountView())
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-state').text()).toBe('Expired')
        expect(field(wrapper, 'settings-api-key-scope').text()).toBe('Full access')
        expect(field(wrapper, 'settings-api-key-dates').text()).toContain('Expired on')
        expect(field(wrapper, 'settings-api-key-revoke').exists()).toBe(false)
        expect(field(wrapper, 'settings-api-key-generate').text()).toBe('Generate token')
      })

      test('a replaced token still in its grace is mentioned', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValue({
          status: { ...ACTIVE, graceUntil: '2026-12-09T11:00:00+00:00' },
        })
        ;({ wrapper } = await mountView())
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-grace').text()).toContain('keeps working until')
      })

      test('revoking asks first, then the card shows no token', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValueOnce({ status: ACTIVE })
        cornflowAuth.revokeApiKey.mockResolvedValue(true)
        ;({ wrapper } = await mountView())
        await flushPromises()

        await field(wrapper, 'settings-api-key-revoke').trigger('click')
        await flushPromises()
        expect(cornflowAuth.revokeApiKey).not.toHaveBeenCalled()
        expect(document.body.textContent).toContain('Scripts that use this token stop working at once.')

        dialogButton('Revoke token')!.click()
        await flushPromises()

        expect(cornflowAuth.revokeApiKey).toHaveBeenCalledTimes(1)
        expect(snackbar).toHaveBeenCalledWith('Personal access token revoked', 'success')
        expect(field(wrapper, 'settings-api-key-state').text()).toBe('No active token')
        expect(field(wrapper, 'settings-api-key-revoke').exists()).toBe(false)
      })

      test('cancelling the confirmation revokes nothing', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValue({ status: ACTIVE })
        ;({ wrapper } = await mountView())
        await flushPromises()

        await field(wrapper, 'settings-api-key-revoke').trigger('click')
        await flushPromises()
        dialogButton('Cancel')!.click()
        await flushPromises()

        expect(cornflowAuth.revokeApiKey).not.toHaveBeenCalled()
        expect(field(wrapper, 'settings-api-key-state').text()).toBe('Active')
      })

      test('a failed revoke says so and keeps the token shown', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValue({ status: ACTIVE })
        cornflowAuth.revokeApiKey.mockResolvedValue(false)
        ;({ wrapper } = await mountView())
        await flushPromises()

        await field(wrapper, 'settings-api-key-revoke').trigger('click')
        await flushPromises()
        dialogButton('Revoke token')!.click()
        await flushPromises()

        expect(snackbar).toHaveBeenCalledWith('The personal access token could not be revoked', 'error')
        expect(field(wrapper, 'settings-api-key-state').text()).toBe('Active')
      })

      test('a new token shows up in the status at once', async () => {
        cornflowAuth.createApiKey.mockResolvedValue({ success: true, apiKey: 'key-123' })
        ;({ wrapper } = await mountView())
        await flushPromises()
        cornflowAuth.getApiKeyStatus.mockResolvedValue({ status: ACTIVE })

        await field(wrapper, 'settings-api-key-form').trigger('submit')
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-state').text()).toBe('Active')
        expect(field(wrapper, 'settings-api-key-value').text()).toBe('key-123')
      })

      test('a deployment with tokens off says so before anything is clicked', async () => {
        cornflowAuth.getApiKeyStatus.mockResolvedValue({ disabled: true })
        ;({ wrapper } = await mountView())
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-disabled').exists()).toBe(true)
        expect(field(wrapper, 'settings-api-key-form').exists()).toBe(false)
        expect(field(wrapper, 'settings-api-key-status').exists()).toBe(false)
      })

      test('when the status can not be read the card still generates tokens', async () => {
        cornflowAuth.getApiKeyStatus.mockRejectedValue(new Error('500'))
        vi.spyOn(console, 'error').mockImplementation(() => {})
        ;({ wrapper } = await mountView())
        await flushPromises()

        expect(field(wrapper, 'settings-api-key-status').exists()).toBe(false)
        expect(field(wrapper, 'settings-api-key-form').exists()).toBe(true)
      })
    })
  })
})