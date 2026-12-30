import type { Router } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initAnalytics, isAnalyticsEnabled, isAnalyticsOptedOut } from '@/features/analytics'

const trackers = vi.hoisted(() => ({
  enableEulerian: vi.fn(),
  disableEulerian: vi.fn(),
}))

vi.mock('@gouvfr/dsfr/standalone/analytics/analytics.module.standalone.js', () => {
  window.dsfr!.analytics!.opt = {
    enable: trackers.enableEulerian,
    disable: trackers.disableEulerian,
  }
  return {}
})

type AfterEachHook = (to: unknown, from: unknown, failure?: unknown) => void

function createRouterMock() {
  const afterEach = vi.fn<(hook: AfterEachHook) => () => void>(() => () => {})
  return { router: { afterEach } as unknown as Router, afterEach }
}

const ENABLED = { ANALYTICS_ENABLED: 'true' }

const pageViews = () => window._paq!.filter(([command]) => command === 'trackPageView')

describe('features/analytics', () => {
  let appendChild: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    document.cookie = 'mtm_consent_removed=; Max-Age=0; path=/'
    window.dsfr = undefined
    window._paq = []
    appendChild = vi.spyOn(document.head, 'appendChild').mockImplementation(node => node)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete window._paq
  })

  it('isAnalyticsEnabled - n\'active que sur la valeur "true"', () => {
    expect(isAnalyticsEnabled({ ANALYTICS_ENABLED: 'true' })).toBe(true)
    expect(isAnalyticsEnabled({ ANALYTICS_ENABLED: ' TRUE ' })).toBe(true)
    expect(isAnalyticsEnabled({ ANALYTICS_ENABLED: 'false' })).toBe(false)
    expect(isAnalyticsEnabled({ ANALYTICS_ENABLED: '' })).toBe(false)
    expect(isAnalyticsEnabled({})).toBe(false)
  })

  it('isAnalyticsOptedOut - détecte le cookie de refus Matomo', () => {
    expect(isAnalyticsOptedOut('foo=bar; mtm_consent_removed=1')).toBe(true)
    expect(isAnalyticsOptedOut('foo=bar')).toBe(false)
    expect(isAnalyticsOptedOut('')).toBe(false)
  })

  it('initAnalytics - démarre Eulerian et Matomo avec le préfixe [Extraire]', async () => {
    const { router, afterEach: routerAfterEach } = createRouterMock()

    await initAnalytics(router, ENABLED)

    expect(trackers.enableEulerian).toHaveBeenCalledOnce()
    expect(window.dsfr?.analytics?.domain).toBe('acwg.cartes.gouv.fr')
    expect(appendChild).toHaveBeenCalledOnce()
    expect((appendChild.mock.calls[0][0] as HTMLScriptElement).src).toBe('https://matomo.ign.fr/matomo.js')
    expect(window._paq).toContainEqual(['setTrackerUrl', 'https://matomo.ign.fr/matomo.php'])
    expect(window._paq).toContainEqual(['setSiteId', '11'])
    expect(window._paq).toContainEqual(['setDoNotTrack', true])
    expect(window._paq).toContainEqual(['setDocumentTitle', `[Extraire] ${document.title}`])
    expect(pageViews()).toHaveLength(1)

    const initialTitle = document.title
    const initialUrl = window.location.href
    try {
      window.history.pushState({}, '', '/extraire-une-donnee/mes-extractions/')
      document.title = 'Mes extractions | Extraire une donnée | cartes.gouv.fr'
      const hook = routerAfterEach.mock.calls[0][0]
      hook({}, {})

      expect(pageViews()).toHaveLength(2)
      expect(window._paq).toContainEqual(['setDocumentTitle', '[Extraire] Mes extractions | Extraire une donnée | cartes.gouv.fr'])
      expect(window._paq).toContainEqual(['setReferrerUrl', initialUrl])
      expect(window._paq).toContainEqual(['setCustomUrl', window.location.href])

      // navigation en échec : pas de page vue
      hook({}, {}, new Error('Navigation annulée'))
      expect(pageViews()).toHaveLength(2)
    }
    finally {
      document.title = initialTitle
      window.history.replaceState({}, '', initialUrl)
    }
  })

  it('initAnalytics - charge Matomo même si Eulerian échoue', async () => {
    const { router, afterEach: routerAfterEach } = createRouterMock()
    const eulerianError = new Error('Eulerian indisponible')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    trackers.enableEulerian.mockImplementationOnce(() => {
      throw eulerianError
    })
    window.dsfr = { analytics: { opt: { enable: trackers.enableEulerian, disable: trackers.disableEulerian } } }

    await expect(initAnalytics(router, ENABLED)).resolves.toBeUndefined()

    expect(consoleError).toHaveBeenCalledWith('Eulerian initialization failed', eulerianError)
    expect(appendChild).toHaveBeenCalledOnce()
    expect(pageViews()).toHaveLength(1)
    expect(routerAfterEach).toHaveBeenCalledOnce()
  })

  it('initAnalytics - ne charge aucun tracker si désactivé par la configuration', async () => {
    const { router, afterEach: routerAfterEach } = createRouterMock()

    await initAnalytics(router, { ANALYTICS_ENABLED: 'false' })

    expect(window.dsfr).toBeUndefined()
    expect(trackers.enableEulerian).not.toHaveBeenCalled()
    expect(appendChild).not.toHaveBeenCalled()
    expect(window._paq).toHaveLength(0)
    expect(routerAfterEach).not.toHaveBeenCalled()
  })

  it('initAnalytics - respecte l\'opt-out pour les deux outils', async () => {
    const { router, afterEach: routerAfterEach } = createRouterMock()
    document.cookie = 'mtm_consent_removed=1; path=/'

    await initAnalytics(router, ENABLED)

    expect(window.dsfr).toBeUndefined()
    expect(trackers.enableEulerian).not.toHaveBeenCalled()
    expect(appendChild).not.toHaveBeenCalled()
    expect(window._paq).toHaveLength(0)
    expect(routerAfterEach).not.toHaveBeenCalled()
  })
})
