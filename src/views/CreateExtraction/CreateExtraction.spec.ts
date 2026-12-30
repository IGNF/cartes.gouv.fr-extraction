import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DsfrSelect } from '@gouvminint/vue-dsfr'
import SqlInput from '@/components/requestBuilder/Advanced/SqlInput.vue'
import NameExtractionModal from '@/components/Modals/NameExtractionModal.vue'
import { useCreateExtractionStore } from '@/stores/createExtractionStore'
import type { Extractible, ExtractionRequestBody } from '@/types/extractibles.types'
import CreateExtraction from './CreateExtraction.vue'

const extractible = vi.hoisted(() => ({
	name: 'BD TOPO', srs: 'EPSG:2154', processID: 'p1',
	type_infos: { relations: [
		{ name: 'batiment', type: 'table', attributes: { hauteur: 'numeric(5,1)', nature: 'text' } },
		{ name: 'route', type: 'table', attributes: { largeur: 'numeric(5,1)' } },
	] },
}))

vi.mock('./ChooseArea.vue', () => ({ default: { template: '<div />' } }))
vi.mock('./ChooseExtractible.vue', () => ({ default: { template: '<div />' } }))
vi.mock('./ChooseSqlParams.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../Cartes/ChooseSqlParamsMap.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@ignf/cartes.gouv.fr-vue-components', () => ({ CgfrSelectList: { template: '<div />' } }))
vi.mock('@/composables/getDefaultControlOptions.js', () => ({ layerImportOptions: {} }))
vi.mock('geopf-extensions-openlayers', () => ({ CRS: { load: () => {} } }))
vi.mock('@/composables/Extractions/Requests/gpfRequests', () => ({
	useGetExtractibleByID: async () => extractible as unknown as Extractible,
	isExtractionErrorResponse: () => false,
}))

function request(filters: string, routeFilters?: string): ExtractionRequestBody {
	const relations = {
		batiment: { attributes: ['hauteur'], filters },
		...(routeFilters && { route: { attributes: ['largeur'], filters: routeFilters } }),
	}
	return {
		inputs: { format: 'GPKG', srs: 'EPSG:4326', relations, append: true },
		outputs: { logs: {}, summary: {}, extractedData: {} },
	} as ExtractionRequestBody
}

async function mountView(filters: string, routeFilters?: string) {
	const store = useCreateExtractionStore()
	store.selectedExtractibleID = 'x'
	store.requestBody = request(filters, routeFilters)
	const wrapper = mount(CreateExtraction, { global: { stubs: { teleport: true, NameExtractionModal: true, SuccessModal: true } } })
	await flushPromises()
	const button = (text: string) => wrapper.findAll('button').find(b => b.text().includes(text) || b.attributes('title') === text)!
	return {
		wrapper, button,
		launch: () => button("Lancer l'extraction"),
		filters: (table = 'batiment') => (wrapper.findComponent(NameExtractionModal).props('request') as ExtractionRequestBody)?.inputs.relations[table]?.filters,
		inputs: () => wrapper.findAllComponents(SqlInput).map(i => i.find('input')),
		titles: () => wrapper.findAll('.advanced-request-accordion__title').map(t => t.text().replace(/\s+/g, ' ')),
		type: async (value: string, index = 0) => {
			await wrapper.findAllComponents(SqlInput)[index]!.find('input').setValue(value)
			await flushPromises()
		},
	}
}

const isBlocked = (v: Awaited<ReturnType<typeof mountView>>) => v.launch().attributes('disabled') !== undefined
const values = (v: Awaited<ReturnType<typeof mountView>>) => v.inputs().map(i => (i.element as HTMLInputElement).value)

describe('CreateExtraction — valeur de filtre refusée', () => {
	beforeEach(() => { setActivePinia(createPinia()); vi.spyOn(console, 'log').mockImplementation(() => {}) })

	it('bloque le lancement, retire la condition et garde la saisie, puis débloque après correction', async () => {
		const v = await mountView('(hauteur > 10)')
		expect(isBlocked(v)).toBe(false)
		await v.type('10,5')
		expect(isBlocked(v)).toBe(true)
		expect(values(v)).toEqual(['10,5'])
		expect(v.filters() ?? '').toBe('')
		await v.type('10.5')
		expect(isBlocked(v)).toBe(false)
		expect(v.filters()).toBe('(hauteur > 10.5)')
	})

	it("n'envoie pas 0 pour un comparateur sans valeur", async () => {
		const v = await mountView('(hauteur > 10)')
		await v.type('')
		expect(isBlocked(v)).toBe(true)
		expect(v.filters() ?? '').toBe('')
		await v.type('0')
		expect(isBlocked(v)).toBe(false)
		expect(v.filters()).toBe('(hauteur > 0)')
	})

	it('reste bloqué tant qu\'une condition sur deux est en erreur', async () => {
		const v = await mountView("(hauteur > 10 AND hauteur < 20)")
		await v.type('10,5', 0); await v.type('20,5', 1)
		await v.type('10', 0)
		expect(isBlocked(v)).toBe(true)
		expect(v.filters()).toBe('(hauteur > 10)')
		await v.type('20', 1)
		expect(isBlocked(v)).toBe(false)
		expect(v.filters()).toBe('(hauteur > 10 AND hauteur < 20)')
	})

	it('supprime la bonne condition et débloque', async () => {
		const v = await mountView("(hauteur > 10 AND hauteur < 20)")
		await v.type('10,5', 0); await v.type('20,5', 1)
		const del = () => v.wrapper.findAll('button').filter(b => b.attributes('title') === 'Supprimer la condition' || b.text() === 'Supprimer la condition')
		expect(del()).toHaveLength(2)
		await del()[0]!.trigger('click'); await flushPromises()
		expect(values(v)).toEqual(['20,5'])
		expect(isBlocked(v)).toBe(true)
		await del()[0]!.trigger('click'); await flushPromises()
		expect(isBlocked(v)).toBe(false)
	})

	it('groupe imbriqué', async () => {
		const v = await mountView("(hauteur > 10 AND (hauteur < 20 OR nature = 'A'))")
		await v.type('20,5', 1)
		expect(isBlocked(v)).toBe(true)
		expect(v.filters()).toBe("(hauteur > 10 AND (nature = 'A'))")
		await v.type('20', 1)
		expect(isBlocked(v)).toBe(false)
		expect(v.filters()).toBe("(hauteur > 10 AND (hauteur < 20 OR nature = 'A'))")
	})

	it('débloque avec un opérateur sans valeur', async () => {
		const v = await mountView('(hauteur > 10)')
		await v.type('10,5')
		const op = v.wrapper.findAllComponents(DsfrSelect).find(s => s.props('label') === 'Opérateur')!
		await op.vm.$emit('update:modelValue', 'est nul'); await flushPromises()
		expect(isBlocked(v)).toBe(false)
		expect(v.filters()).toBe('(hauteur IS NULL)')
	})

	it('signale la requête en erreur dans le titre de son accordéon, et seulement elle', async () => {
		const v = await mountView('(hauteur > 10)', '(largeur > 3)')
		expect(v.titles()).toEqual(['Condition sur batiment', 'Condition sur route'])
		await v.type('3,5', 1)
		expect(v.titles()).toEqual(['Condition sur batiment', 'Condition sur route Filtre en erreur'])
		expect(isBlocked(v)).toBe(true)
		await v.type('10,5', 0)
		expect(v.titles()).toEqual(['Condition sur batiment Filtre en erreur', 'Condition sur route Filtre en erreur'])
		await v.type('3.5', 1)
		expect(v.titles()).toEqual(['Condition sur batiment Filtre en erreur', 'Condition sur route'])
		expect(isBlocked(v)).toBe(true)
		await v.type('10.5', 0)
		expect(v.titles()).toEqual(['Condition sur batiment', 'Condition sur route'])
		expect(isBlocked(v)).toBe(false)
	})

	it('retire le signalement avec la requête supprimée', async () => {
		const v = await mountView('(hauteur > 10)', '(largeur > 3)')
		await v.type('3,5', 1)
		const del = () => v.wrapper.findAll('.advanced-request-accordion__delete-button')
		await del()[1]!.trigger('click'); await flushPromises()
		expect(v.titles()).toEqual(['Condition sur batiment'])
		expect(isBlocked(v)).toBe(false)
		await v.button('Ajouter une requête').trigger('click'); await flushPromises()
		expect(v.titles()).toEqual(['Condition sur batiment', 'Veuillez sélectionner une table'])
	})

	it('supprimer une requête ne change ni le contenu, ni l\'erreur, ni l\'ouverture des autres', async () => {
		const v = await mountView('(hauteur > 10)', '(largeur > 3)')
		const headers = () => v.wrapper.findAll('.advanced-request-accordion .fr-accordion__btn')
		const expanded = () => headers().map(h => h.attributes('aria-expanded'))
		const del = () => v.wrapper.findAll('.advanced-request-accordion__delete-button')
		await headers()[1]!.trigger('click'); await flushPromises()
		await v.type('3,5', 1)
		expect(expanded()).toEqual(['false', 'true'])

		await del()[0]!.trigger('click'); await flushPromises()
		expect(v.titles()).toEqual(['Condition sur route Filtre en erreur'])
		expect(values(v)).toEqual(['3,5'])
		expect(expanded()).toEqual(['true'])
		expect(isBlocked(v)).toBe(true)

		await v.type('3.5')
		expect(isBlocked(v)).toBe(false)
		expect(v.filters('route')).toBe('(largeur > 3.5)')

		await v.button('Ajouter une requête').trigger('click'); await flushPromises()
		expect(expanded()).toEqual(['false', 'true'])
		await headers()[1]!.trigger('click'); await flushPromises()
		expect(expanded()).toEqual(['false', 'false'])
	})

	it('mode simple : pas de valeur périmée', async () => {
		const v = await mountView('(hauteur > 10)')
		await v.type('10,5')
		await v.wrapper.find('.fr-toggle input').setValue(false); await flushPromises()
		expect(v.filters() ?? '').toBe('')
		expect(isBlocked(v)).toBe(false)
	})

	it('Précédent / Suivant : pas de valeur périmée', async () => {
		const v = await mountView('(hauteur > 10)')
		await v.type('10,5')
		await v.button('Précédent').trigger('click'); await flushPromises()
		await v.button('Suivant').trigger('click'); await flushPromises()
		expect(v.filters() ?? '').toBe('')
		expect(isBlocked(v)).toBe(false)
	})
})
