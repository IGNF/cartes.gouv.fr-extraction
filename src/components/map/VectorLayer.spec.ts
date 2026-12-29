import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, shallowRef } from 'vue'
import BaseObject from 'ol/Object'
import Collection from 'ol/Collection'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
// @ts-expect-error Ce composant existant utilise un script JavaScript sans déclaration.
import VectorLayer from './VectorLayer.vue'

const { mapRef } = vi.hoisted(() => ({ mapRef: { current: null as unknown } }))
vi.mock('@/stores/mapStore', () => ({
  useMapStore: () => ({ getMapRef: () => mapRef.current }),
}))
vi.mock('vue-logger-plugin', () => ({ useLogger: () => ({ debug: vi.fn() }) }))

function createMap(size: number[] | undefined) {
  const map = new BaseObject({ size })
  const layers = new Collection()
  const fit = vi.fn()
  return Object.assign(map, {
    getSize: () => map.get('size'),
    getView: () => ({ fit }),
    getLayers: () => layers,
    addLayer: (layer: unknown) => layers.push(layer),
    removeLayer: (layer: unknown) => layers.remove(layer),
    fit,
  })
}

describe('cadrage de la couche vectorielle', () => {
  let wrapper: ReturnType<typeof mount> | undefined
  afterEach(() => wrapper?.unmount())

  it.each([undefined, [0, 0], [800, 0]].map(size => ({ size })))('attend une taille visible au lieu de cadrer sur $size', async ({ size }) => {
    const map = createMap(size)
    mapRef.current = shallowRef(map)
    wrapper = mount(VectorLayer, {
      props: { sourceOptions: { features: [new Feature(new Point([100, 200]))] } },
    })
    expect(map.fit).not.toHaveBeenCalled()

    map.set('size', [800, 400])
    await nextTick()
    expect(map.fit).toHaveBeenCalledOnce()
    expect(map.fit).toHaveBeenCalledWith([100, 200, 100, 200], expect.objectContaining({ size: [800, 400] }))

    wrapper.unmount()
    wrapper = undefined
    map.set('size', [900, 500])
    expect(map.fit).toHaveBeenCalledOnce()
  })

  it('cadre les features arrivées après le montage et nettoie les écouteurs', async () => {
    const map = createMap([800, 400])
    mapRef.current = shallowRef(map)
    wrapper = mount(VectorLayer)
    expect(map.fit).not.toHaveBeenCalled()

    const source = (map.getLayers().item(0) as import('ol/layer/Vector').default).getSource()!
    source.addFeature(new Feature(new Point([100, 200])))
    await nextTick()
    expect(map.fit).toHaveBeenCalledOnce()

    wrapper.unmount()
    wrapper = undefined
    source.addFeature(new Feature(new Point([300, 400])))
    expect(map.fit).toHaveBeenCalledOnce()
    expect(map.getLayers().getLength()).toBe(0)
  })

  it('retire la couche et les écouteurs de l’ancienne carte lors de son remplacement', async () => {
    const previousMap = createMap([0, 0])
    const currentMap = createMap([800, 400])
    const currentMapRef = shallowRef(previousMap)
    mapRef.current = currentMapRef
    wrapper = mount(VectorLayer, {
      props: { sourceOptions: { features: [new Feature(new Point([100, 200]))] } },
    })

    currentMapRef.value = currentMap
    await nextTick()
    expect(previousMap.getLayers().getLength()).toBe(0)
    expect(currentMap.getLayers().getLength()).toBe(1)
    expect(currentMap.fit).toHaveBeenCalledOnce()

    previousMap.set('size', [800, 400])
    currentMap.set('size', [900, 500])
    expect(previousMap.fit).not.toHaveBeenCalled()
    expect(currentMap.fit).toHaveBeenCalledOnce()
  })
})