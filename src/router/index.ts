import { createRouter, createWebHistory } from 'vue-router'
import { createAuthGuard } from 'authentification-vue-oidc'
import { getBaseUrl } from '@/config/configService'

import MyExtractions from '@/views/MyExtraction/MyExtractionsWithHistory.vue'
import HomePage from '@/views/HomePage.vue'
import CreateExtraction from '@/views/CreateExtraction/CreateExtraction.vue'
import { CgfrNotFound } from '@ignf/cartes.gouv.fr-vue-components'

const MAIN_TITLE = 'Extraire une donnée | cartes.gouv.fr'

const routes = [
  {
    path: '/',
    name: 'extraction',
    component: HomePage,
  },
  {
    path: '/nouvelle-extraction',
    name: 'nouvelle-extraction',
    component: CreateExtraction,
    meta: { requiresAuth: true, title: 'Créer une extraction' },
  },
  {
    path: '/mes-extractions/',
    name: 'repositories',
    component: MyExtractions,
    meta: { requiresAuth: true, title: 'Mes extractions' },
    //    children: [
    //   {
    //     path: '', // /repositories
    //     name: 'RepositoriesList',
    //     component: RepositoryList,
    //     props: true

    //   },
    //   {
    //     path: ':repo_id', // /repositories/123
    //     name: 'RepositoryDetail',
    //     component: RepositoryDetail,
    //     props: true
    //   },
    //   {
    //     path: ':repo_id/:extraction_id', // /repositories/123/456
    //     name: 'ExtractionDetail',
    //     component: ExtractionDetail,
    //     props: true
    //   }
    // ]
  },
  {
    path: '/login',
    name: 'login',
    component: HomePage,
    meta: { isAuthCallback: true },
  },
  {
    path: '/logout',
    redirect: { name: 'extraction' },
  },
  {
    // Toute route inconnue sous la base URL affiche la page 404
    // (le header et le footer sont fournis par le layout Index.vue)
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: CgfrNotFound,
    // Fonction évaluée à la navigation, donc après initializeConfig().
    // cartes.gouv.fr est servi sur le même domaine que l'application
    // (même convention que Alerts.vue et authentification-options.ts).
    props: () => ({
      baseUrl: window.location.origin,
      homeUrl: getBaseUrl(),
    }),
    meta: { title: 'Page non trouvée' },
  },
]

function createAppRouter() {
  const router = createRouter({
    history: createWebHistory(getBaseUrl()),
    routes,
  })

  router.beforeEach((to) => {
    const specificTitle = to.meta.title ? `${to.meta.title} | ` : ''
    document.title = `${specificTitle}${MAIN_TITLE}`
  })
  router.beforeEach(createAuthGuard())

  return router
}

export default createAppRouter


