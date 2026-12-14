import { describe, test, expect, vi, beforeEach } from 'vitest'
import {
  isViewAllowed as coreIsViewAllowed,
  getRoleDefaultView as coreGetRoleDefaultView,
} from '@cornflow-ui/core/services/rolePermissions'

const mockAuthService = vi.hoisted(() => ({
  isAuthenticated: vi.fn(() => true),
}))
vi.mock('@cornflow-ui/core/services/AuthServiceFactory', () => ({
  default: vi.fn().mockResolvedValue(mockAuthService),
}))

vi.mock('@/app/config', () => ({
  default: {
    getDashboardRoutes: () => [],
    getInstanceDashboardRoutes: () => [],
    getAppSectionRoutes: () => [],
    getCore: () => ({
      parameters: { defaultView: 'configuration/section/plans/dashboard' },
    }),
  },
}))

/** The viewer role may not open master data and lands on its own default view. */
const rolesConfig = vi.hoisted(() => ({
  viewer: { forbidden_views: ['configuration'], defaultView: 'history-execution' },
}))
vi.mock('@/app/rolesConfig', () => ({
  isViewAllowed: (roles: string[], view: string) => coreIsViewAllowed(roles, view, rolesConfig),
  getRoleDefaultView: (roles: string[]) => coreGetRoleDefaultView(roles, rolesConfig),
}))

vi.mock('@cornflow-ui/core/config', () => ({
  default: {
    useHashMode: false,
    initConfig: vi.fn().mockResolvedValue(undefined),
  },
}))

const mockStore = vi.hoisted(() => ({
  getUser: { roles: [] as { name: string }[] },
  getSchemaName: 'planning_dag',
  initialDataLoading: false,
  getConfigurations: { masterData: { shifts: { section: 'plans' } } },
}))
vi.mock('@cornflow-ui/core/stores/general', () => ({
  useGeneralStore: () => mockStore,
}))

for (const view of [
  'IndexView',
  'LoginView',
  'ResetPasswordView',
  'CreateExecutionView',
  'HistoryExecutionView',
  'DashboardView',
  'UserSettingsView',
  'SectionView',
  'ConfigurationSectionSubsectionView',
  'RolesManagementView',
  'NotFoundView',
]) {
  vi.doMock(`@cornflow-ui/core/views/${view}.vue`, () => ({
    default: { name: view, template: '<div><router-view /></div>' },
  }))
}

async function navigate(path: string) {
  const { createAppRouter } = await import('@cornflow-ui/core/router/index')
  const router = createAppRouter()
  await router.push(path)
  return router.currentRoute.value
}

describe('default view inside a frontend-automation section', () => {
  beforeEach(() => {
    sessionStorage.clear()
    mockStore.getUser = { roles: [{ name: 'planner' }] }
  })

  test('the app opens on the view of the section', async () => {
    const route = await navigate('/')

    expect(route.path).toBe('/configuration/section/plans/dashboard')
  })

  test('a role that may not open master data lands on its own default view', async () => {
    mockStore.getUser = { roles: [{ name: 'viewer' }] }

    const route = await navigate('/')

    expect(route.path).toBe('/history-execution')
  })
})
