/**
 * router/index.ts
 *
 * The router is built LAZILY, never at module evaluation time. Its history mode depends on
 * `config.useHashMode`, which is only populated by `config.initConfig()` (async: it may fetch
 * values.json). Since ES imports are evaluated before any function body runs, creating the router
 * at module scope would always read the hardcoded default (`useHashMode: false`) and silently
 * ignore the deployed configuration. `createCornflowApp` builds it via `getRouter()` inside
 * `registerPlugins`, i.e. after `initConfig()` has resolved.
 */
// Composables
import {
  createRouter,
  Router,
  RouteRecordRaw,
  createWebHistory,
  createWebHashHistory,
} from 'vue-router'
import IndexView from '@cornflow-ui/core/views/IndexView.vue'
import LoginView from '@cornflow-ui/core/views/LoginView.vue'
import CreateExecutionFlowView from '@cornflow-ui/core/views/CreateExecutionFlowView.vue'
import HistoryExecutionView from '@cornflow-ui/core/views/HistoryExecutionView.vue'
import DashboardView from '@cornflow-ui/core/views/DashboardView.vue'
import UserSettingsView from '@cornflow-ui/core/views/UserSettingsView.vue'
import SectionView from '@cornflow-ui/core/views/SectionView.vue'
import ConfigurationSectionSubsectionView from '@cornflow-ui/core/views/ConfigurationSectionSubsectionView.vue'
import RolesManagementView from '@cornflow-ui/core/views/RolesManagementView.vue'
import NotFoundView from '@cornflow-ui/core/views/NotFoundView.vue'
import getAuthService from '@cornflow-ui/core/services/AuthServiceFactory'
import config from '@cornflow-ui/core/config'
import appConfig from '@/app/config'
import { getAppParameters } from '@cornflow-ui/core/utils/appParameters'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'
import { isViewAllowed, getRoleDefaultView } from '@/app/rolesConfig'
import {
  canEditExecutions,
  CREATE_EXECUTION_VIEW,
} from '@cornflow-ui/core/composables/useExecutionPermissions'
import { readStoredActiveSchema } from '@cornflow-ui/core/utils/activeSchemaStorage'
import {
  isEntryVisibleFor,
  type NavigationGating,
} from '@cornflow-ui/core/utils/navigationGating'

let authService = null

// Initialize auth service
const initAuthService = async () => {
  if (!authService) {
    authService = await getAuthService()
  }
  return authService
}

// Helper function to check if a route needs configurations
const isConfigurationRoute = (path: string): boolean => {
  return (
    path.startsWith('/configuration') ||
    path.startsWith('/input-data') ||
    path.startsWith('/results')
  )
}

// Helper function to ensure configurations are loaded
const ensureConfigurationsLoaded = async () => {
  const generalStore = useGeneralStore()

  // Check if configurations are already loaded
  if (generalStore.getConfigurations) {
    return true
  }

  // If not loaded, initialize the required store data
  try {
    // Load schema first (required by configurations)
    if (!generalStore.getSchemaConfig?.name) {
      await generalStore.setSchema()
    }

    // Then load configurations
    await generalStore.setConfigurations()
    return true
  } catch (error) {
    console.error('Failed to load configurations:', error)
    return false
  }
}

// Helper function to get the default view from app config
const getDefaultView = (): string => {
  try {
    return getAppParameters()?.defaultView || 'history-execution'
  } catch {
    return 'history-execution'
  }
}

// The DAG the session works on. The first navigation starts before the store has resolved it
// after a reload: until then, the one the session keeps, which the store restores.
const activeSchema = (): string => {
  const store = useGeneralStore()
  if (store.dataInitialized && !store.initialDataLoading) return store.getSchemaName
  return readStoredActiveSchema() ?? store.getSchemaName
}

// Whether the user's roles open the view: allowed by them, and, for the view that creates
// executions, on a DAG they don't only read.
const isViewOpen = (roleNames: string[], viewId: string): boolean =>
  isViewAllowed(roleNames, viewId) &&
  (viewId !== CREATE_EXECUTION_VIEW || canEditExecutions(roleNames, activeSchema()))

// Returns the first view the user's role is allowed to access, falling back to user-settings.
// Agent view id is only considered when the Agent feature is enabled; otherwise the route guard
// would redirect away and default-view resolution could loop.
const getFirstAllowedView = (roleNames: string[]): string => {
  const candidates = [
    'history-execution',
    'project-execution',
    'configuration',
    'input-data',
    'results',
  ]
  candidates.push('user-settings')
  for (const view of candidates) {
    if (isViewOpen(roleNames, view)) return view
  }
  return 'user-settings'
}

// Extracts the top-level path segment used as viewId in rolesConfig (e.g. '/history-execution' → 'history-execution').
const routeViewId = (path: string): string => path.replace(/^\//, '').split('/')[0]

// Returns the user's role names. If the store has them, use it directly. Otherwise fall back to sessionStorage.
// If neither is available yet (right after login), waits until initializeData completes.
const getRoleNames = async (): Promise<string[]> => {
  const store = useGeneralStore()

  // Store already has roles — best source
  const storeRoles = store.getUser?.roles?.map((r: { name: string }) => r.name) ?? []
  if (storeRoles.length > 0) return storeRoles

  // sessionStorage populated by fetchUser — available even before the store reactive state propagates
  try {
    const stored = sessionStorage.getItem('userRoles')
    if (stored) return JSON.parse(stored)
  } catch { /* ignore */ }

  // Neither available yet — wait for initializeData to finish (covers fresh login timing gap)
  if (store.initialDataLoading) {
    await new Promise<void>((resolve) => {
      const stop = store.$subscribe(() => {
        if (!store.initialDataLoading) {
          stop()
          resolve()
        }
      })
    })
    return store.getUser?.roles?.map((r: { name: string }) => r.name) ?? []
  }

  return []
}

// Resolve default view respecting role restrictions:
// 1. Use the app-configured default if the role allows it
// 2. Otherwise use the role's own defaultView (from rolesConfig) if defined and allowed
// 3. Fall back to the first allowed view from the priority list
const resolveDefaultView = (roleNames: string[]): string => {
  const configuredDefault = getDefaultView()
  if (isViewOpen(roleNames, routeViewId(configuredDefault))) return `/${configuredDefault}`
  const roleDefault = getRoleDefaultView(roleNames)
  if (roleDefault && isViewOpen(roleNames, routeViewId(roleDefault))) return `/${roleDefault}`
  return `/${getFirstAllowedView(roleNames)}`
}

// Returns true if the role forbids the target view (forbidden/not-found case).
const isViewForbidden = (to: { path: string }, isAuthenticated: boolean, roleNames: string[]): boolean => {
  if (!isAuthenticated || roleNames.length === 0 || to.path === '/not-found') return false
  const viewId = routeViewId(to.path)
  return Boolean(viewId) && !isViewOpen(roleNames, viewId)
}

// Returns true if a matched route declares `roles` or `schemas` in its meta that leave the user out
// (app sections and dashboards gated by role or by DAG).
const isRouteGatedOut = (
  to: { matched?: Array<{ meta?: Record<string, unknown> }> },
  isAuthenticated: boolean,
  roleNames: string[],
): boolean => {
  const gated = (to.matched ?? []).filter(
    (record) => record.meta?.roles || record.meta?.schemas,
  )
  if (!isAuthenticated || gated.length === 0) return false
  const viewer = { roleNames, schema: useGeneralStore().getSchemaName }
  return gated.some(
    (record) => !isEntryVisibleFor(record.meta as NavigationGating, viewer),
  )
}

/**
 * A password that has expired or must be renewed keeps a signed-in user on the settings page,
 * where it is changed, until it is.
 */
const mustChangePasswordFirst = (to: { path: string }, isAuthenticated: boolean): boolean =>
  isAuthenticated &&
  sessionStorage.getItem('pwdChangeRequired') === 'true' &&
  to.path !== '/user-settings'

/**
 * Whether the route sends the user to their default view: signed in and going to the sign-in
 * page or the root, or going to an admin page without being an admin or with roles management off.
 */
const goesToDefaultView = (to: { path: string; meta?: Record<string, unknown> }, isAuthenticated: boolean): boolean => {
  if (isAuthenticated && (to.path === '/sign-in' || to.path === '/')) return true
  if (!to.meta?.requiresAdmin) return false
  return sessionStorage.getItem('isAdmin') !== 'true' || !getAppParameters().enableRolesManagement
}

// Factory for the repeated keep-alive child route shape (path + name + component + keepAlive,
// with an optional meta). Keeps the route table DRY while producing identical records.
const keepAliveRoute = (
  path: string,
  name: string,
  component: RouteRecordRaw['component'],
  meta?: RouteRecordRaw['meta'],
): RouteRecordRaw =>
  ({
    path,
    name,
    component,
    keepAlive: true,
    ...(meta ? { meta } : {}),
  }) as RouteRecordRaw

// Builds the route table. Called from `createAppRouter()`, not at module scope, so the
// app-config-driven routes are read after `appConfig.updateConfig()` has run.
const buildRoutes = (): RouteRecordRaw[] => {
  const dashboardRoutes = appConfig.getDashboardRoutes() || []
  const instanceDashboardRoutes = appConfig.getInstanceDashboardRoutes() || []
  const appSectionRoutes = appConfig.getAppSectionRoutes() || []

  return [
    {
      path: '/sign-in',
      component: LoginView,
    },
    {
      // The page the password reset e-mail links to.
      path: '/reset-password',
      component: () => import('@cornflow-ui/core/views/ResetPasswordView.vue'),
    },
    {
      path: '/',
      name: 'Home',
      component: IndexView,
      beforeEnter: async (to, from, next) => {
        try {
          const auth = await initAuthService()
          if (!auth.isAuthenticated() && to.name !== 'Sign In') {
            next('/sign-in')
          } else {
            next()
          }
        } catch (error) {
          console.error('Route guard error:', error)
          next('/sign-in')
        }
      },
      children: [
        keepAliveRoute('user-settings', 'User settings', UserSettingsView),
        keepAliveRoute('roles-management', 'Roles management', RolesManagementView, {
          requiresAdmin: true,
        }),
        keepAliveRoute('project-execution', 'Project execution', CreateExecutionFlowView),
        keepAliveRoute('history-execution', 'Executions history', HistoryExecutionView),
        keepAliveRoute('dashboard', 'Dashboard', DashboardView),
        ...appSectionRoutes,
        keepAliveRoute(
          'configuration/section/:sectionId/:subsectionKey',
          'Configuration section subsection',
          ConfigurationSectionSubsectionView,
        ),
        keepAliveRoute('configuration/:tableKey', 'Master Data', SectionView),
        keepAliveRoute(
          'configuration/group/:groupName/:tableKey?',
          'Master Data Group',
          SectionView,
        ),
        keepAliveRoute('input-data/:tableKey', 'Input Data Table', SectionView),
        keepAliveRoute('input-data/group/:groupName/:tableKey?', 'Input Data Group', SectionView),
        keepAliveRoute('results/:tableKey', 'Results Table', SectionView),
        keepAliveRoute('results/group/:groupName/:tableKey?', 'Results Group', SectionView),
        ...dashboardRoutes,
        ...instanceDashboardRoutes,
        // Premium routes (enterprise) are injected after module registration via
        // `applyPremiumRoutes` (router.addRoute), not here at build time.
        {
          path: 'not-found',
          name: 'Not Found',
          component: NotFoundView,
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/not-found',
    },
  ]
}

/**
 * Creates a fresh router instance. Reads `config.useHashMode` AT CALL TIME, so it must be invoked
 * after `config.initConfig()` has resolved. Exported mainly for tests; app code uses `getRouter()`.
 */
export function createAppRouter(): Router {
  const router = createRouter({
    history: config.useHashMode ? createWebHashHistory() : createWebHistory(),
    routes: buildRoutes(),
  })

  router.beforeEach(async (to, from, next) => {
    try {
      const auth = await initAuthService()
      const isAuthenticated = auth.isAuthenticated()
      const isSignInPage = to.path === '/sign-in'

      // The reset page works with the e-mailed link, signed in or not.
      if (to.path === '/reset-password') {
        next()
        return
      }

      // If not authenticated and going to a protected page
      if (!isAuthenticated && !isSignInPage) {
        next('/sign-in')
        return
      }

      if (mustChangePasswordFirst(to, isAuthenticated)) {
        next({ path: '/user-settings', query: { changePassword: 'true' } })
        return
      }

      // Resolve current user's role names — waits for initializeData if roles aren't available yet.
      const roleNames = await getRoleNames()

      const defaultView = resolveDefaultView(roleNames)

      if (goesToDefaultView(to, isAuthenticated)) {
        next(defaultView)
        return
      }

      // If the role forbids this view, or the route is gated to other roles or DAGs, show the
      // forbidden/not-found page
      if (
        isViewForbidden(to, isAuthenticated, roleNames) ||
        isRouteGatedOut(to, isAuthenticated, roleNames)
      ) {
        next({ path: '/not-found', query: { reason: 'forbidden' } })
        return
      }

      // If authenticated and going to a configuration route, ensure configurations are loaded
      if (isAuthenticated && isConfigurationRoute(to.path)) {
        const configurationsLoaded = await ensureConfigurationsLoaded()
        if (!configurationsLoaded) {
          console.error('Failed to load configurations for route:', to.path)
          // Optionally redirect to a safe page if configurations fail to load
          // next('/history-execution')
          // return
        }
      }

      // In any other case, allow navigation
      next()
    } catch (error) {
      console.error('Router guard error:', error)
      next('/sign-in')
    }
  })

  return router
}

let routerInstance: Router | null = null

/**
 * Returns the app's router, creating it on first use. Every consumer must go through this
 * accessor (or the default export) instead of holding a module-scope instance, so that the
 * router is not built before `config.initConfig()` has resolved.
 */
export function getRouter(): Router {
  if (!routerInstance) {
    routerInstance = createAppRouter()
  }
  return routerInstance
}

/** Drops the cached instance. Test-only helper. */
export function resetRouter(): void {
  routerInstance = null
}

/**
 * Backwards-compatible default export: a lazy proxy that forwards to `getRouter()`. Consumers that
 * still do `import router from '@cornflow-ui/core/router'` keep working, and the underlying router
 * is only built the first time a property is actually accessed (i.e. at use time, not import time).
 */
export default new Proxy({} as Router, {
  get(_target, prop) {
    const router = getRouter()
    // Receiver is deliberately the real router, not the proxy: getters must not re-enter here.
    const value = Reflect.get(router, prop, router)
    return typeof value === 'function' ? value.bind(router) : value
  },
  set(_target, prop, value) {
    return Reflect.set(getRouter(), prop, value)
  },
  has(_target, prop) {
    return Reflect.has(getRouter(), prop)
  },
  ownKeys() {
    return Reflect.ownKeys(getRouter())
  },
  getOwnPropertyDescriptor(_target, prop) {
    const descriptor = Reflect.getOwnPropertyDescriptor(getRouter(), prop)
    // The proxy invariant requires reported own properties to be configurable on a plain target.
    return descriptor ? { ...descriptor, configurable: true } : undefined
  },
})
