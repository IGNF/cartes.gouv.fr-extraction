import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import Feature from 'ol/Feature'
import { fromExtent } from 'ol/geom/Polygon'
import VectorLayer from 'ol/layer/Vector'
import { transformExtent } from 'ol/proj'
import VectorSource from 'ol/source/Vector'
import type { Extractible, ExtractionRequestBody } from '@/types/extractibles.types'
import { useCreateExtractionStore } from '@/stores/createExtractionStore'
import ChooseSqlParams from './ChooseSqlParams_v1.vue'

vi.mock('../Cartes/ChooseSqlParamsMap.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@ignf/cartes.gouv.fr-vue-components', () => ({ CgfrSelectList: { template: '<div />' } }))
vi.mock('@/composables/getDefaultControlOptions.js', () => ({ layerImportOptions: {} }))
// Charger le vrai registre CRS sans importer les widgets cartographiques du bundle.
vi.mock('geopf-extensions-openlayers', async () => ({
  CRS: (await import('geopf-extensions-openlayers/src/packages/CRS/CRS.js')).default,
}))

const extractible = {
  name: 'Bâtiments',
  srs: 'EPSG:2154',
  type_infos: { relations: [{ name: 'batiments', type: 'table', attributes: { nom: 'text' } }] },
} as unknown as Extractible

function createLayer(lonLatExtent: number[]) {
  const geometry = fromExtent(transformExtent(lonLatExtent, 'EPSG:4326', 'EPSG:3857'))
  return new VectorLayer({ source: new VectorSource({ features: [new Feature(geometry)] }) })
}

const PARIS = [2.2, 48.8, 2.4, 48.9]
const LYON = [4.7, 45.7, 4.9, 45.8]

function createRequest(filters?: string): ExtractionRequestBody {
  return {
    inputs: { format: 'GPKG', srs: 'EPSG:4326', relations: { batiments: { attributes: ['nom'], ...(filters && { filters }) } }, append: true },
    outputs: { logs: {}, summary: {}, extractedData: {} },
  }
}

/** Monte l'étape 3 et retourne la dernière requête émise. */
async function mountStep(request: ExtractionRequestBody) {
  let current = request
  const { unmount } = render(ChooseSqlParams, {
    props: {
      extractible,
      modelValue: request,
      'onUpdate:modelValue': (value?: ExtractionRequestBody) => { current = value! },
    },
    global: { stubs: { AdvancedRequestBuilder: true, RequestBuilder: true } },
  })
  await nextTick()
  await nextTick()
  return { unmount, request: () => current, filters: () => current.inputs.relations.batiments?.filters }
}

const checkbox = () => screen.getByRole('checkbox', { name: /Ne conserver que les objets/ })
const countIntersects = (filters = '') => filters.match(/ST_Intersects/g)?.length ?? 0

describe("case « Ne conserver que les objets situés dans l'emprise »", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(cleanup)

  it("est décochée et désactivée sans emprise, et n'envoie aucun filtre", async () => {
    const step = await mountStep(createRequest())

    expect(checkbox()).toBeDisabled()
    expect(checkbox()).not.toBeChecked()
    expect(step.request().inputs.relations).toStrictEqual({ batiments: { attributes: ['nom'] } })
  })

  it("est cochée et active avec une emprise, et la décocher retire le filtre", async () => {
    useCreateExtractionStore().setExtentLayer(createLayer(PARIS))
    const step = await mountStep(createRequest())

    expect(checkbox()).toBeEnabled()
    expect(checkbox()).toBeChecked()
    expect(countIntersects(step.filters())).toBe(1)

    checkbox().click()
    await nextTick()
    expect(checkbox()).not.toBeChecked()
    expect(step.request().inputs.relations).toStrictEqual({ batiments: { attributes: ['nom'] } })
  })

  it("n'envoie plus l'ancienne emprise quand elle a été supprimée ou remplacée entre-temps", async () => {
    const store = useCreateExtractionStore()
    store.setExtentLayer(createLayer(PARIS))
    const first = await mountStep(createRequest("nom = 'A'"))
    const parisFilters = first.filters()
    first.unmount()

    store.setExtentLayer(createLayer(LYON))
    const second = await mountStep(first.request())
    expect(countIntersects(second.filters())).toBe(1)
    expect(second.filters()).not.toBe(parisFilters)
    second.unmount()

    store.removeExtentLayer()
    const third = await mountStep(second.request())
    expect(checkbox()).toBeDisabled()
    expect(third.filters()).toBe("nom = 'A'")
  })

  it("ne duplique pas l'emprise d'une extraction relancée et permet de la retirer", async () => {
    const store = useCreateExtractionStore()
    store.setExtentLayer(createLayer(PARIS))
    const first = await mountStep(createRequest("nom = 'A'"))
    first.unmount()

    store.setExtentLayerFromRequestBody(first.request())
    const relaunched = await mountStep(first.request())
    expect(countIntersects(relaunched.filters())).toBe(1)

    checkbox().click()
    await nextTick()
    expect(relaunched.filters()).toBe("nom = 'A'")
  })
})
