<script setup lang="ts">
import { DsfrAccordion, registerAccordionKey } from '@gouvminint/vue-dsfr'
import type { ExtractibleRelation } from '@/types/extractibles.types'
import type { ClauseWhere } from '@/types/sql.types'
import { provideFilterErrors } from '@/composables/useFilterErrors'
import AdvancedRequestForm from './AdvancedRequestForm.vue'

defineProps<{
	relations: ExtractibleRelation[]
}>()

const emit = defineEmits<{ delete: [] }>()

const clause = defineModel<ClauseWhere>({ required: true })
const isExpanded = defineModel<boolean>('expanded', { default: false })

const hasFilterError = provideFilterErrors()

const title = computed(() => clause.value?.table
	? `Condition sur ${clause.value.table}`
	: 'Veuillez sélectionner une table')

// Remplace DsfrAccordionsGroup, qui numérote les accordéons par ordre de montage :
// après une suppression, ces numéros ne correspondent plus aux requêtes.
provide(registerAccordionKey, () => ({
	isActive: isExpanded,
	expand: () => { isExpanded.value = !isExpanded.value },
}))
</script>

<template>
	<DsfrAccordion class="advanced-request-accordion">
		<template #title>
			<span class="advanced-request-accordion__title">
				<span>
					{{ title }}
					<span v-if="hasFilterError" class="advanced-request-accordion__error fr-message fr-message--error">
						Filtre en erreur
					</span>
				</span>
				<span
					class="advanced-request-accordion__delete-button fr-icon-delete-bin-line"
					role="button"
					tabindex="0"
					aria-label="Supprimer la condition"
					@click.stop.prevent="emit('delete')"
					@keydown.enter.stop.prevent="emit('delete')"
					@keydown.space.stop.prevent="emit('delete')"
				/>
			</span>
		</template>
		<AdvancedRequestForm
			:relations="relations"
			v-model="clause"
		/>
	</DsfrAccordion>
</template>

<style scoped>
.advanced-request-accordion > :deep([id^="accordion-v"]) {
	margin-left: 0;
	margin-right: 0;
	border-left: 1px solid var(--border-action-high-blue-france);
	border-right: 1px solid var(--border-action-high-blue-france);
	border-bottom: 1px solid var(--border-action-high-blue-france);
}

.advanced-request-accordion__title {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 1rem;
	width: 100%;
}

.advanced-request-accordion__error {
	margin: 0;
	font-weight: 400;
}

.advanced-request-accordion__delete-button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: 0 0 auto;
	margin-right: 1rem;
	width: 2rem;
	height: 2rem;
	color: var(--text-action-high-blue-france);
}

.advanced-request-accordion__delete-button:focus-visible {
	outline: 2px solid var(--border-action-high-blue-france);
	outline-offset: 2px;
}
</style>
