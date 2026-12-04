<script setup lang="ts">
import { useGetJobByID } from '@/composables/Extractions/Requests/gpfRequests';
import { useRouter } from 'vue-router';
import { useNormalizeString } from '@/composables/formatUtils';
import type { Extraction, ExtractionJob } from '@/types/my-extractions.types';
import ExtractionListElement from './ExtractionListElement.vue';
import { useStartNewExtraction } from '@/composables/Extractions/Requests/useExtraction.js';

const router = useRouter();

const emit = defineEmits<{
    (e: 'download', extraction: Extraction): void
    (e: 'delete', extraction: Extraction): void
    (e: 'relaunch', extraction: Extraction): void
}>()

const searchValue = ref<string>('')
const jobs = ref<ExtractionJob[]>([])

const startNewExtraction = useStartNewExtraction();

import { useGetHistoricDocumentList } from '@/composables/Extractions/Requests/historicRequests'
import type { HistoricContentWithDocumentID } from '@/types/historique.types'

type EnrichedExtractionJob = HistoricContentWithDocumentID & ExtractionJob

async function fetchJobs() {
  try {
    // jobs.value = await useGetJobs()
    const historicDocuments = await useGetHistoricDocumentList()

    jobs.value = (
      await Promise.all(
        historicDocuments.map(async (document) => {
          try {
            const job = await useGetJobByID(document.jobID)

            return {
              ...job,
              ...document,
            }
          } catch (error) {
            console.error(`Erreur lors de la récupération du job pour le document ${document.documentID} :`, error)
            return null
          }
        })
      )
    ).filter((job): job is EnrichedExtractionJob => job !== null)
  } catch (error) {
    console.error('Erreur lors de la récupération des jobs :', error)
  }
}

onMounted(() => {
    void fetchJobs()
})

const filteredExtractions = computed(() => {
    const query = useNormalizeString(searchValue.value)
    const extractions: Extraction[] = jobs.value.map(job => ({
        status: job.status,
        name: job.jobName?.trim() || `Extraction sans nom : ${job.jobID}`,
        jobID: job.jobID,
        message: job.message || '',
        url: `https://data.geopf.fr/extraction${job.links?.[0]?.href || ''}`,
        updated: new Date(job.updated),
    }))

    return query
        ? extractions.filter(extraction => useNormalizeString(extraction.name).includes(query))
        : extractions
})

</script>
<template>
    <div class="fr-grid-row fr-mb-10v w-100">
        <div class="fr-grid-row">
            <h2 class="fr-mr-2v">Extractions</h2><span class="fr-badge">{{ jobs.length }}</span>
        </div>
        <DsfrButton
            class="fr-ml-auto"
            icon="fr-icon-add-line"
            icon-right
            @click="startNewExtraction"
        >
            Créer une extraction
        </DsfrButton>
    </div>
    <DsfrSearchBar
        class="mw-50 fr-mb-20v"
        placeholder="Rechercher"
        v-model="searchValue"
    />  
    <ExtractionListElement
        v-for="extraction in filteredExtractions"
        :key="extraction.jobID"
        :extraction="extraction"
        @download="emit('download', $event)"
        @delete="emit('delete', $event)"
        @relaunch="emit('relaunch', $event)"
    />
</template>

<style scoped>
h2 {
    margin: 0;
}

.mw-50{
    max-width: 50%;
}

</style>