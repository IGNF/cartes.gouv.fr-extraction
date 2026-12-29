import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { shallowRef } from 'vue'
import Layer from './Layer.vue'
import { getDefaultWmtsConfig } from '@/composables/getLayerDefaultConf.js'

const { mapRef, createLayer } = vi.hoisted(() => ({
  mapRef: { current: null },
  createLayer: vi.fn(),
}))

vi.mock('@/stores/mapStore', () => ({
  useMapStore: () => ({ getMapRef: () => mapRef.current }),
}))
vi.mock('vue-logger-plugin', () => ({ useLogger: () => ({ debug: vi.fn() }) }))
vi.mock('geopf-extensions-openlayers', () => ({
  LayerWMTS: class {
    constructor(options) {
      createLayer(options)
    }
    getZIndex() { return undefined }
    setZIndex() {}
  },
  LayerWMS: vi.fn(),
  LayerMapBox: vi.fn(),
}))

describe('configuration des couches par nom GPF', () => {
  let wrapper
  afterEach(() => {
    wrapper?.unmount()
    vi.clearAllMocks()
  })

  it.each([
    ['ORTHOIMAGERY.ORTHOPHOTOS', true],
    ['GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', false],
  ])('ajoute %s sans objet de configuration dans la vue', (name, visible) => {
    const addLayer = vi.fn()
    mapRef.current = shallowRef({ addLayer })
    wrapper = mount(Layer, { props: { gpfLayerName: name, mapId: 'sqlMap' } })

    expect(createLayer).toHaveBeenCalledWith(expect.objectContaining({
      layer: name,
      configuration: getDefaultWmtsConfig(name),
      olParams: expect.objectContaining({ visible, opacity: 1, grayscale: false }),
    }))
    expect(addLayer).toHaveBeenCalledOnce()
  })

  it('conserve les surcharges explicites de layerOptions', () => {
    mapRef.current = shallowRef({ addLayer: vi.fn() })
    wrapper = mount(Layer, {
      props: {
        gpfLayerName: 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2',
        layerOptions: { visible: true, opacity: 0.5 },
      },
    })
    expect(createLayer).toHaveBeenCalledWith(expect.objectContaining({
      olParams: expect.objectContaining({ visible: true, opacity: 0.5 }),
    }))
  })
})