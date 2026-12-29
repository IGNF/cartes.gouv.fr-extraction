<script setup lang="ts">
import { DsfrButton } from '@gouvminint/vue-dsfr'
import type { ExtractibleRelation, RelationInput } from '@/types/extractibles.types'
import type { ClauseWhere } from '@/types/sql.types'
import { clauseWhereToRelationInput, relationInputToClauseWhere } from '@/composables/sqlUtils'
import AdvancedRequestAccordion from './AdvancedRequestAccordion.vue'

const props = withDefaults(defineProps<{
	relations: ExtractibleRelation[]
}>(), {
	relations: () => [],
})

const model = defineModel<RelationInput>({ required: true, default: () => ({}) })

const defaultClause = (): ClauseWhere => undefined

const items = ref<ClauseWhere[]>([defaultClause()])

// Clé stable par requête : sans elle, supprimer une requête réutiliserait son formulaire pour la suivante.
let nextKey = 0
const clauseKeys = ref(items.value.map(() => nextKey++))
const expandedKey = ref<number>()

const initModel = ref<RelationInput | undefined>(model.value)
const isHydrating = ref(false)

watch(
	() => model.value,
	(newModel) => {
		initModel.value = newModel
	},
	{ deep: true, immediate: true }
)

/**
 * Reconstruit les clauses depuis le modèle reçu (ex : relance d'une extraction).
 * Ignoré si le modèle reçu correspond déjà aux clauses actuelles : il s'agit alors d'un
 * écho de notre propre mise à jour, pas d'une nouvelle donnée à hydrater.
 */
watch(
	initModel,
	async (newModel) => {
		if (!newModel) return

		const currentRelationInput = clauseWhereToRelationInput(items.value.filter((item) => item?.table))
		if (JSON.stringify(currentRelationInput) === JSON.stringify(newModel)) return

		isHydrating.value = true
		const clauses = relationInputToClauseWhere(newModel)
		items.value = clauses.length ? clauses : [defaultClause()]
		clauseKeys.value = items.value.map(() => nextKey++)
		expandedKey.value = undefined

		await nextTick()
		isHydrating.value = false
	},
	{ deep: true, immediate: true }
)

watch(items, () => {
	if (isHydrating.value) return

	model.value = clauseWhereToRelationInput(items.value.filter((item) => item?.table))
}, { deep: true })


function addClause() {
	expandedKey.value = nextKey++
	items.value.push(defaultClause())
	clauseKeys.value.push(expandedKey.value)
}

function deleteClause(index: number) {
	items.value.splice(index, 1)
	clauseKeys.value.splice(index, 1)
}
</script>

<template>
	<div class="fr-grid-row fr-grid-row--gutters">
		<div class="fr-col-12">
			<DsfrButton
				label="Ajouter une requête"
				icon="fr-icon-add-line"
				secondary
				@click="addClause"
			/>
		</div>
		<div class="fr-col-12">
			<div class="fr-accordions-group">
				<AdvancedRequestAccordion
					v-for="(key, index) in clauseKeys"
					:key="key"
					v-model="items[index]"
					:relations="relations"
					:expanded="key === expandedKey"
					@update:expanded="expandedKey = $event ? key : undefined"
					@delete="deleteClause(index)"
				/>
			</div>
		</div>
	</div>
</template>
