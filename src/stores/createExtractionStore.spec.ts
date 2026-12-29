import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import type Map from 'ol/Map'
import { fromLonLat } from 'ol/proj'
import type { ExtractionRequestBody } from '@/types/extractibles.types'
import { createIntersectSQL } from '@/composables/Extractions/useExtractionExtentUtils'
import { useCreateExtractionStore } from './createExtractionStore'

vi.mock('@/composables/getDefaultControlOptions.js', () => ({
  layerImportOptions: {},
}))

// Charger le vrai registre CRS sans importer les widgets cartographiques du bundle.
vi.mock('geopf-extensions-openlayers', async () => ({
  CRS: (await import('geopf-extensions-openlayers/src/packages/CRS/CRS.js')).default,
}))

function requestWithFilter(filters: string): ExtractionRequestBody {
  return {
    inputs: {
      format: 'GPKG',
      srs: 'EPSG:4326',
      relations: { batiments: { attributes: [], filters } },
      append: true,
    },
    outputs: { logs: {}, summary: {}, extractedData: {} },
  }
}

describe('import et suppression des features de l’emprise', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  function createMap() {
    const layers = new Set<VectorLayer>()
    const map = { removeLayer: vi.fn((layer: VectorLayer) => layers.delete(layer)) }
    return { layers, getMap: () => map as unknown as Map }
  }

  function createLayer() {
    return new VectorLayer({
      source: new VectorSource({
        features: [new Feature(new Point([100, 200])), new Feature(new Point([300, 400]))],
      }),
    })
  }

  it('ne laisse pas la couche importée sous la copie affichée après une suppression', () => {
    const store = useCreateExtractionStore()
    const { layers, getMap } = createMap()
    const importedLayer = createLayer()
    // Le widget ajoute sa couche avant de déclencher layerimport:vector:added.
    layers.add(importedLayer)
    store.handleAddVectorLayer(getMap, importedLayer)

    // VectorLayer.vue affiche une autre couche avec des features clonées.
    const renderedLayer = new VectorLayer({
      source: new VectorSource(store.extentSourceOptions!),
    })
    layers.add(renderedLayer)
    const [selectedFeature, remainingFeature] = renderedLayer.getSource()!.getFeatures()
    store.removeFeatures(getMap, [selectedFeature], renderedLayer)

    expect([...layers]).toEqual([renderedLayer])
    expect(renderedLayer.getSource()!.getFeatures()).toEqual([remainingFeature])
    expect(store.extentLayer).toBe(renderedLayer)
    expect(store.extentGeometries).toHaveLength(1)
    expect(store.extentSourceOptions!.features).toHaveLength(1)
  })

  it('fusionne les imports sans conserver les couches originales sur la carte', () => {
    const store = useCreateExtractionStore()
    const { layers, getMap } = createMap()
    const firstLayer = createLayer()
    const secondLayer = createLayer()
    layers.add(firstLayer)
    store.handleAddVectorLayer(getMap, firstLayer)
    layers.add(secondLayer)
    store.handleAddVectorLayer(getMap, secondLayer)

    expect(layers.size).toBe(0)
    expect(store.extentLayer).toBe(secondLayer)
    expect(store.extentSourceOptions!.features).toHaveLength(4)
  })

  it('ne laisse aucune couche importée après la suppression de la dernière feature', () => {
    const store = useCreateExtractionStore()
    const { layers, getMap } = createMap()
    const importedLayer = createLayer()
    layers.add(importedLayer)
    store.handleAddVectorLayer(getMap, importedLayer)
    const renderedLayer = new VectorLayer({
      source: new VectorSource(store.extentSourceOptions!),
    })
    layers.add(renderedLayer)
    store.removeFeatures(getMap, renderedLayer.getSource()!.getFeatures(), renderedLayer)
    // La disparition de extentSourceOptions démonte le composant VectorLayer.
    expect(store.extentSourceOptions).toBeNull()
    layers.delete(renderedLayer)

    expect(layers.size).toBe(0)
    expect(store.extentLayer).toBeNull()
  })
})

describe('emprise d’une extraction dupliquée', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('reprojette le Lambert-93 avant tout montage de carte', () => {
    const store = useCreateExtractionStore()
    store.setExtentLayerFromRequestBody(requestWithFilter(
      `ST_Intersects(geometrie, ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Point","coordinates":[700000,6600000]}'), 2154))`,
    ))

    const coordinates = (store.extentLayer?.getSource()?.getFeatures()[0].getGeometry() as Point).getCoordinates()
    const expected = fromLonLat([3, 46.5])
    expect(coordinates[0]).toBeCloseTo(expected[0], 2)
    expect(coordinates[1]).toBeCloseTo(expected[1], 2)
  })

  it('exporte en WGS84 une seule fois sans modifier la géométrie de la carte', () => {
    const store = useCreateExtractionStore()
    const coordinates = fromLonLat([2.3522, 48.8566])
    const geometry = new Point(coordinates)
    store.setExtentLayer(new VectorLayer({
      source: new VectorSource({ features: [new Feature(geometry)] }),
    }))

    expect(store.extentGeometries[0]).toMatchObject({
      type: 'Point',
      coordinates: [expect.closeTo(2.3522, 6), expect.closeTo(48.8566, 6)],
    })
    expect(geometry.getCoordinates()).toEqual(coordinates)
  })

  it.each([4326, 3857, 2154])('conserve la position après un aller-retour SQL en EPSG:%i', (srid) => {
    const store = useCreateExtractionStore()
    const coordinates = fromLonLat([2.3522, 48.8566])
    const layer = new VectorLayer({
      source: new VectorSource({ features: [new Feature(new Point(coordinates))] }),
    })
    const filter = createIntersectSQL(layer, srid)
    store.setExtentLayerFromRequestBody(requestWithFilter(filter))

    const restored = (store.extentLayer?.getSource()?.getFeatures()[0].getGeometry() as Point).getCoordinates()
    expect(restored[0]).toBeCloseTo(coordinates[0], 2)
    expect(restored[1]).toBeCloseTo(coordinates[1], 2)
  })

  it('ne conserve pas des coordonnées non reprojetées si le SRID est inconnu', () => {
    const store = useCreateExtractionStore()
    store.setExtentLayerFromRequestBody(requestWithFilter(
      `ST_Intersects(geometrie, ST_SetSRID(ST_GeomFromGeoJSON('{"type":"Point","coordinates":[700000,6600000]}'), 999999))`,
    ))
    expect(store.extentLayer).toBeNull()
  })
})