import { computed, watch, type Ref } from 'vue'
import type VectorLayer from 'ol/layer/Vector'
import { transformExtent } from 'ol/proj'
import { intersects, type Extent } from 'ol/extent'
import { DEFAULT_GEOJSON_SRS, DEFAULT_MAP_SRS } from '@/composables/useMapConstants'

export interface ProjectionSystem {
	crs: string
	label: string
	type: 'Geographical' | 'Metric'
	/** Zone de validité en WGS84. Sans geoBBox, le système est valable partout. */
	geoBBox?: { left: number, bottom: number, right: number, top: number }
}

/**
 * Systèmes de projection proposés en sortie d'extraction
 * (repris de la configuration du contrôle MousePosition de geopf-extensions).
 */
export const PROJECTION_SYSTEMS: ProjectionSystem[] = [
	{ label: 'Géographique', crs: 'EPSG:4326', type: 'Geographical' },
	{ label: 'Web Mercator', crs: 'EPSG:3857', type: 'Metric' },
	{ label: 'Lambert 93', crs: 'EPSG:2154', type: 'Metric', geoBBox: { left: -9.86, bottom: 41.15, right: 10.38, top: 51.56 } },
	{ label: 'Lambert II étendu', crs: 'EPSG:27572', type: 'Metric', geoBBox: { left: -4.87, bottom: 42.33, right: 8.23, top: 51.14 } },
	{ label: 'UTM 20N (Guadeloupe, Martinique)', crs: 'EPSG:32620', type: 'Metric', geoBBox: { left: -66.00, bottom: 0.00, right: -60.00, top: 84.00 } },
	{ label: 'UTM 21N (Saint-Pierre-et-Miquelon)', crs: 'EPSG:4467', type: 'Metric', geoBBox: { left: -57.10, bottom: 43.41, right: -55.90, top: 47.37 } },
	{ label: 'UTM 22N (Guyane)', crs: 'EPSG:2972', type: 'Metric', geoBBox: { left: -54.60, bottom: 2.11, right: -49.46, top: 8.88 } },
	{ label: 'UTM 30N (France métropolitaine)', crs: 'EPSG:32630', type: 'Metric', geoBBox: { left: -6.00, bottom: 0.00, right: 0.00, top: 84.00 } },
	{ label: 'UTM 31N (France métropolitaine)', crs: 'EPSG:32631', type: 'Metric', geoBBox: { left: 0.00, bottom: 0.00, right: 6.00, top: 84.00 } },
	{ label: 'UTM 32N (France métropolitaine)', crs: 'EPSG:32632', type: 'Metric', geoBBox: { left: 6.00, bottom: 0.00, right: 12.00, top: 84.00 } },
	{ label: 'UTM 38S (Mayotte)', crs: 'EPSG:4471', type: 'Metric', geoBBox: { left: 43.68, bottom: -14.49, right: 46.70, top: -11.33 } },
	{ label: 'UTM 40S (Réunion)', crs: 'EPSG:2975', type: 'Metric', geoBBox: { left: 51.83, bottom: -24.72, right: 58.24, top: -18.28 } },
	{ label: 'UTM 5S (Polynésie)', crs: 'EPSG:3296', type: 'Metric', geoBBox: { left: -158.13, bottom: -26.70, right: -150.00, top: -12.50 } },
	{ label: 'UTM 6S (Polynésie)', crs: 'EPSG:3297', type: 'Metric', geoBBox: { left: -150.00, bottom: -31.20, right: -144.00, top: -7.29 } },
	{ label: 'UTM 7S (Polynésie)', crs: 'EPSG:32707', type: 'Metric', geoBBox: { left: -144.00, bottom: -80.00, right: -138.00, top: 0.00 } },
	{ label: 'UTM 8S (Polynésie)', crs: 'EPSG:32708', type: 'Metric', geoBBox: { left: -138.00, bottom: -80.00, right: -132.00, top: 0.00 } },
	{ label: 'UTM 12N (Île de Clipperton)', crs: 'EPSG:26912', type: 'Metric', geoBBox: { left: -109.5, bottom: 10.17, right: -109, top: 10.5 } },
	{ label: 'UTM 42S (Îles Kerguelen)', crs: 'EPSG:32742', type: 'Metric', geoBBox: { left: 66.00, bottom: -80.00, right: 72.00, top: 0.00 } },
	{ label: 'UTM 39S (Îles Crozet)', crs: 'EPSG:32739', type: 'Metric', geoBBox: { left: 48.00, bottom: -80.00, right: 54.00, top: 0.00 } },
	{ label: 'UTM 43S (Îles St-Paul et Amsterdam)', crs: 'EPSG:32743', type: 'Metric', geoBBox: { left: 72.00, bottom: -80.00, right: 78.00, top: 0.00 } },
	{ label: 'Stéréographique polaire (Terre Adélie)', crs: 'EPSG:2986', type: 'Metric', geoBBox: { left: 136.00, bottom: -67.13, right: 142.00, top: -65.61 } },
	{ label: 'UTM 37S (Îles du canal de Mozambique)', crs: 'EPSG:32737', type: 'Metric', geoBBox: { left: 36.00, bottom: -80.00, right: 42.00, top: 0.00 } },
	{ label: 'UTM 38S (Îles du canal de Mozambique)', crs: 'EPSG:32738', type: 'Metric', geoBBox: { left: 42.00, bottom: -80.00, right: 48.00, top: 0.00 } },
	{ label: 'UTM 1S (Wallis-et-Futuna)', crs: 'EPSG:2988', type: 'Metric', geoBBox: { left: -176.25, bottom: -13.41, right: -176.07, top: -13.16 } },
	{ label: 'RGNC91-93 (Nouvelle-Calédonie)', crs: 'EPSG:3163', type: 'Metric', geoBBox: { left: 156.25, bottom: -26.45, right: 174.28, top: -14.83 } },
]

/**
 * Filtre les systèmes de projection selon l'emprise de l'extraction,
 * sur le modèle du contrôle MousePosition de geopf-extensions :
 * un système est proposé si sa zone de validité intersecte l'emprise.
 * Sans emprise, tous les systèmes sont proposés.
 *
 * Si la projection sélectionnée n'est plus disponible, la sélection
 * bascule sur la première projection disponible.
 *
 * @param extentLayer Couche d'emprise (pour connaître la projection de son extent).
 * @param extent Extent de l'emprise, dans la projection de la couche.
 * @param selectedCrs Projection sélectionnée (EPSG:xxxx), corrigée si besoin.
 */
export function useProjectionSystems(
	extentLayer: Ref<VectorLayer | null>,
	extent: Ref<Extent | null>,
	selectedCrs: Ref<string>,
) {
	const availableProjections = computed<ProjectionSystem[]>(() => {
		const currentExtent = extent.value
		if (!currentExtent || currentExtent.some((value) => !Number.isFinite(value))) {
			return PROJECTION_SYSTEMS
		}

		const sourceProjection = extentLayer.value?.getSource()?.getProjection?.()?.getCode() ?? DEFAULT_MAP_SRS
		const extentWgs84 = transformExtent(currentExtent, sourceProjection, DEFAULT_GEOJSON_SRS)

		return PROJECTION_SYSTEMS.filter(({ geoBBox }) => {
			if (!geoBBox) return true
			return intersects(extentWgs84, [geoBBox.left, geoBBox.bottom, geoBBox.right, geoBBox.top])
		})
	})

	// Options au format DsfrSelect : libellé + code EPSG.
	const projectionOptions = computed(() =>
		availableProjections.value.map(({ crs, label }) => ({ value: crs, text: `${label} (${crs})` })),
	)

	watch(availableProjections, (projections) => {
		if (!projections.some(({ crs }) => crs === selectedCrs.value)) {
			selectedCrs.value = projections[0].crs
		}
	})

	return { availableProjections, projectionOptions }
}
