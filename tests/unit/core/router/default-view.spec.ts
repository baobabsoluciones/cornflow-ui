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

/**
 * The viewer role may not open master data and lands on its own default view; the analyst only
 * reads the executions of planning_dag.
 */
const rolesConfig = vi.hoisted(() => ({
  viewer: { forbidden_views: ['configuration'], defaultView: 'history-execution' },
  analyst: { read_only_schemas: ['planning_dag'] },
}))
vi.mock('@/app/rolesConfig', () => ({
  default: rolesConfig,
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
  dataInitialized: true,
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
  'CreateExecutionFlowView',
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
    mockStore.getSchemaName = 'planning_dag'
    mockStore.dataInitialized = true
    mockStore.initialDataLoading = false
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

  test('a role that only reads the active DAG may not open the creation of executions', async () => {
    mockStore.getUser = { roles: [{ name: 'analyst' }] }

    const route = await navigate('/project-execution')

    expect(route.path).toBe('/not-found')
    expect(route.query.reason).toBe('forbidden')
  })

  test('the same role creates executions on the DAGs it doesn\'t only read', async () => {
    mockStore.getUser = { roles: [{ name: 'analyst' }] }
    mockStore.getSchemaName = 'other_dag'

    const route = await navigate('/project-execution')

    expect(route.path).toBe('/project-execution')
  })

  test('after a reload, the DAG the session keeps decides before the store resolves it', async () => {
    mockStore.getUser = { roles: [{ name: 'analyst' }] }
    mockStore.initialDataLoading = true
    sessionStorage.setItem('activeSchema', 'other_dag')

    const route = await navigate('/project-execution')

    expect(route.path).toBe('/project-execution')
  })
})
