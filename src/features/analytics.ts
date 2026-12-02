import type { Router } from 'vue-router'

/**
 * Mesure d'audience Matomo (IGN) + Eulerian (DSFR analytics).
 *
 * Conditions d'activation :
 * - configuration runtime `ANALYTICS_ENABLED` à "true" (activé uniquement sur l'environnement de production)
 * - cookie `mtm_consent_removed` absent (opt-out géré par la page /donnees-personnelles de cartes.gouv.fr)
 *
 * Pas de modale de consentement : ces outils sont configurés pour être exemptés de consentement (CNIL),
 * l'opt-out est proposé sur la page données personnelles.
 *
 * @see https://github.com/IGNF/cartes.gouv.fr-edito/issues/87
 */

const MATOMO_OPTOUT_COOKIE = 'mtm_consent_removed'
const MATOMO_HOST = 'https://matomo.ign.fr'
const MATOMO_SITE_ID = '11'
const MATOMO_TITLE_PREFIX = '[Extraire] '
const EULERIAN_DOMAIN = 'acwg.cartes.gouv.fr'

type PaqCommand = [string, ...unknown[]]

declare global {
  interface Window {
    _paq?: PaqCommand[]
    dsfr?: {
      analytics?: {
        domain?: string
        site?: Record<string, unknown>
        opt?: { enable: () => void, disable: () => void }
        [key: string]: unknown
      }
      [key: string]: unknown
    }
  }
}

function hasCookie(name: string, cookie: string): boolean {
  return cookie.split(';').some(item => item.trim().split('=')[0] === name)
}

export function isAnalyticsOptedOut(cookie: string = document.cookie): boolean {
  return hasCookie(MATOMO_OPTOUT_COOKIE, cookie)
}

export function isAnalyticsEnabled(config: Record<string, string | undefined>): boolean {
  return String(config.ANALYTICS_ENABLED ?? '').trim().toLowerCase() === 'true'
}

async function initEulerian(): Promise<void> {
  if (!window.dsfr?.analytics) {
    window.dsfr = {
      ...window.dsfr,
      analytics: {
        domain: EULERIAN_DOMAIN,
        site: {
          environment: 'production',
          entity: 'IGN',
        },
      },
    }
  }
  try {
    await import('@gouvfr/dsfr/standalone/analytics/analytics.module.standalone.js')
    window.dsfr?.analytics?.opt?.enable()
  }
  catch (error) {
    console.error('Eulerian initialization failed', error)
  }
}

function initMatomo(router: Router): void {
  const paq = (window._paq = window._paq || [])
  paq.push(['setTrackerUrl', `${MATOMO_HOST}/matomo.php`])
  paq.push(['setSiteId', MATOMO_SITE_ID])
  paq.push(['setDoNotTrack', true])

  let previousUrl = window.location.href
  const trackPageView = () => {
    const currentUrl = window.location.href
    // SPA : mise à jour manuelle des urls à chaque navigation
    paq.push(['setReferrerUrl', previousUrl])
    paq.push(['setCustomUrl', currentUrl])
    paq.push(['setDocumentTitle', `${MATOMO_TITLE_PREFIX}${document.title}`])
    paq.push(['deleteCustomVariables', 'page'])
    paq.push(['trackPageView'])
    previousUrl = currentUrl
  }

  trackPageView()
  paq.push(['enableLinkTracking'])

  const script = document.createElement('script')
  script.async = true
  script.src = `${MATOMO_HOST}/matomo.js`
  document.head.appendChild(script)

  // le titre de la page est mis à jour dans un router.beforeEach : il est à jour ici
  router.afterEach((_to, _from, failure) => {
    if (failure)
      return
    trackPageView()
  })
}

export async function initAnalytics(router: Router, config: Record<string, string | undefined>): Promise<void> {
  if (!isAnalyticsEnabled(config) || isAnalyticsOptedOut())
    return

  await initEulerian()
  initMatomo(router)
}
