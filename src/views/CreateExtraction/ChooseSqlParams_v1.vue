<script setup lang="ts">
import type { Extractible, ExtractionRequestBody, RelationInput } from '@/types/extractibles.types';
import ChooseSqlParamsMap from '../Cartes/ChooseSqlParamsMap.vue';
import { DsfrToggleSwitch } from '@gouvminint/vue-dsfr';
import { storeToRefs } from 'pinia'
import { createIntersectSQL } from '@/composables/Extractions/useExtractionExtentUtils'
import { hasNonSpatialFilter, removeEmptyFilters, removeSpatialFilters } from '@/composables/sqlUtils'
import { DEFAULT_MAP_SRID } from '@/composables/useMapConstants'
import { useCreateExtractionStore } from '@/stores/createExtractionStore'

const props = defineProps<{
    extractible: Extractible | null
}>()

const requestBodyModel = defineModel<ExtractionRequestBody>()
const initModel = ref<ExtractionRequestBody | undefined>(requestBodyModel.value)
const isHydrating = ref(false)

const code = ref()
const format = ref<ExtractionRequestBody['inputs']['format']>('GPKG')
const projection = ref('EPSG:4326')
const encoding = ref('UTF-8')
const relations = ref<RelationInput>({})
const createExtractionStore = useCreateExtractionStore()
const { extentLayer } = storeToRefs(createExtractionStore)

const tables = computed(() => {
    if (!props.extractible) return []
    return props.extractible.type_infos.relations.map(rel => rel.name)
})

const title1 = ref('Emprise')
const activeAccordion = ref<number>(0)
const inExtent = ref(true)
const advancedSettings = ref(false)

const destinationSrid = computed(() => {
    const match = props.extractible?.srs?.match(/(\d+)/)
    if (!match) return DEFAULT_MAP_SRID

    const srid = Number.parseInt(match[1], 10)
    return Number.isNaN(srid) ? DEFAULT_MAP_SRID : srid
})

const extentFilter = computed(() => {
    if (!extentLayer.value) return ''
    return createIntersectSQL(extentLayer.value, destinationSrid.value)
})

// Sans emprise, il n'y a rien à filtrer : la case est décochée et désactivée.
const hasExtentFilter = computed(() => extentFilter.value !== '')
const filterByExtent = computed({
    get: () => hasExtentFilter.value && inExtent.value,
    set: (value: boolean) => { inExtent.value = value },
})

const withExtentFilter = (filter?: string) => {
    if (!filterByExtent.value) return filter
    if (!filter) return extentFilter.value

    return `(${filter}) AND (${extentFilter.value})`
}

const relationsWithExtentFilter = computed<RelationInput>(() => {
    const filteredRelations = Object.entries(relations.value).reduce<RelationInput>((accumulator, [tableName, relation]) => {
        accumulator[tableName] = {
            ...relation,
            filters: withExtentFilter(relation.filters),
        }

        return accumulator
    }, {})

    return removeEmptyFilters(filteredRelations)
})

onMounted(() => {
    console.log('Extractible reçu dans ChooseSqlParams :', props.extractible);
    
})

// Ce watch est utilisé lors de l'hydratation (lorsqu'on relance une extraction existante)
// Permet de reconstruire les model de données locaux à partir d'un requestBody existant.
watch(
  initModel,
  async (newModel) => {
    if (!newModel) return
    console.log("Nouveau modèle reçu dans ChooseSqlParams :", newModel);

    isHydrating.value = true
    console.log("Hydratation du modèle avec les valeurs reçues :", {
      format: newModel.inputs?.format,
      projection: newModel.inputs?.srs,
      relations: newModel.inputs?.relations,
    });
    format.value = newModel.inputs?.format ?? 'GPKG'
    projection.value = newModel.inputs?.srs ?? 'EPSG:4326'
    // Le filtre d'emprise reçu est retiré : il est recalculé à partir de l'emprise courante,
    // qui a pu être modifiée ou supprimée depuis.
    relations.value = removeEmptyFilters(Object.fromEntries(
        Object.entries(newModel.inputs?.relations ?? {}).map(([tableName, relation]) => [
            tableName,
            { ...relation, filters: removeSpatialFilters(relation.filters ?? '') },
        ]),
    ))
    // Si des filtres sont présents dans les relations
    // et qu'ils ne correspondent pas uniquement au filtre d'emprise,
    // alors on active les paramètres avancés.
    if (Object.values(relations.value).some(relation => hasNonSpatialFilter(relation.filters))) {
        advancedSettings.value = true
    }
    console.log("Relations après application du filtre d'emprise :", relations.value);

    await nextTick()
    requestBodyModel.value = requestBody.value
    isHydrating.value = false
  },
  { deep: true, immediate: true }
)

const requestBody = computed((): ExtractionRequestBody => {
    return {
        inputs: {
            format: format.value, 
            srs: projection.value,
            relations: relationsWithExtentFilter.value,
            append: true
        },
        outputs: {
            logs : {},
            summary : {},
            extractedData : {}
        },
    }
})

// MAJ du model de requestBody transmis au composant parent via defineModel
watch(requestBody, (newValue) => {
    if (isHydrating.value) return
    console.log("Nouveau requestBody dans ChooseSqlParams :", newValue);
    requestBodyModel.value = newValue
}, { deep: true })

</script>
<template>
    <ExtractibleGrid icon-class="fr-icon-equalizer-line" title="Paramètres d'extraction">
        <div class="fr-container--fluid">
            <div class="fr-grid-row">
                <div class="fr-mr-16v"><span class="fr-icon-database-fill fr-mr-2v"></span>{{ extractible?.name }}</div>
                <span class="fr-mr-4v text-secondary">|</span>
                <div class="fr-mr-8v text-secondary"><span class="fr-icon-home-4-fill fr-mr-2v"></span>{{ extractible?.contact || 'Producteur inconnu' }}</div>
                <span class="fr-mr-4v text-secondary">|</span>
                <div class="fr-mr-8v text-secondary"><span class="fr-icon-calendar-2-fill fr-mr-2v"></span>{{ extractible?.creation ? new Date(extractible.creation).toLocaleDateString('fr-FR') : '' }}</div>
            </div>
            <br>
            <hr>
            <div class="fr-col gap-24">
                <div class="fr-grid-row fr-grid-row--gutters">
                    <div class="fr-col">
                        <DsfrSelect
                            label="Projection"
                            :options="['EPSG:4326', 'EPSG:3857', 'EPSG:2154']"
                            v-model="projection"
                        />
                    </div>
                    <div class="fr-col ">
                        <DsfrSelect
                            label="Format"
                            :options="['GPKG', 'PGDUMP', 'ESRI SHAPEFILE', 'GEOJSON', 'GML', 'PARQUET']"
                            v-model="format"
                        />
                    </div>
                </div>
                <div class="fr-grid-row fr-grid-row--gutters">
                    <div class="fr-col">
                      <DsfrCheckbox 
                        label="Ne conserver que les objets situés dans l'emprise. "
                        v-model="filterByExtent"
                        :disabled="!hasExtentFilter"
                        name="inExtent"
                        value="inExtent"/>
                    </div>
                </div>
                <div class="fr-grid-row">
                    <DsfrAccordionsGroup v-model="activeAccordion" class="w-100">
                        <DsfrAccordion
                          id="accordion-1"
                          :title="title1"
                          class="w-100"
                        >
                            <ChooseSqlParamsMap :extent="extractible?.extent" />
                        </DsfrAccordion>
                    </DsfrAccordionsGroup>
                </div>
                <div class="fr-grid-row align-right">
                    <DsfrToggleSwitch
                        label="Paramètres avancés"
                        v-model="advancedSettings"
                        no-text
                    />
                </div>
                <div class="w-100">
                    <RequestBuilder
                        v-if="!advancedSettings"
                        :relations="extractible?.type_infos.relations || []"
                        v-model="relations"
                    />
                    <AdvancedRequestBuilder
	                	v-else
	                	:relations="extractible?.type_infos.relations || []"
                    	v-model="relations"
	                />
                </div>
            </div>
        </div>
    </ExtractibleGrid>
</template>
<style scoped> 
.map {
  width: 100%;
  height: 30vh;
  position: relative;
}
.text-secondary {
  color: var(--text-mention-grey);
}

.w-100 {
  width: 100%;
}
:deep(.fr-toggle__label) {
  width: 100%;
}

.align-right {
    justify-content: flex-end;
}

.gap-24 {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
</style>