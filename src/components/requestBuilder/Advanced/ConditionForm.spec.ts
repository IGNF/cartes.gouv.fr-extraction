import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { DsfrSelect } from '@gouvminint/vue-dsfr'
import ConditionForm from './ConditionForm.vue'
import SqlInput from './SqlInput.vue'
import type { dataTypes, Filter } from '@/types/sql.types'

function mountForm(filter: Filter = { attribute: 'name', operator: '=', value: 'Paris' }) {
	return mount(ConditionForm, {
		props: {
			relation: { name: 'buildings', type: 'table', attributes: { name: 'text' } },
			modelValue: filter,
		},
	})
}

describe('ConditionForm', () => {
	it.each<{ type: dataTypes; number: boolean; string: boolean }>([
		{ type: 'varchar(255)', number: false, string: true },
		{ type: 'numeric(10, 2)', number: true, string: false },
		{ type: 'boolean', number: false, string: false },
		{ type: 'timestamp with time zone', number: false, string: false },
		{ type: 'geometry(Point,4326)', number: false, string: false },
		{ type: 'jsonb', number: false, string: false },
		{ type: 'bytea', number: false, string: false },
		{ type: 'inet', number: false, string: false },
		{ type: 'uuid', number: false, string: false },
		{ type: 'tsvector', number: false, string: false },
		{ type: 'pg_lsn', number: false, string: false },
	])('filtre les opérateurs pour $type', async ({ type, number, string }) => {
		const wrapper = mountForm()
		await wrapper.setProps({ relation: { name: 'buildings', type: 'table', attributes: { name: type } } })
		const options = wrapper.findAllComponents(DsfrSelect)[1]!.props('options') as unknown as { operator: string; value: string }[]
		expect(options.map(option => option.operator)).toEqual(expect.arrayContaining([
			'=', '!=', 'IN', 'NOT IN', 'IS NULL', 'IS NOT NULL',
		]))
		for (const operator of ['<', '<=', '>', '>=']) {
			expect(options.some(option => option.operator === operator)).toBe(number)
		}
		for (const operator of ['LIKE', 'NOT LIKE']) {
			expect(options.some(option => option.operator === operator)).toBe(string)
		}
		for (const value of ['est vide', "n'est pas vide"]) {
			expect(options.some(option => option.value === value)).toBe(string)
		}
		wrapper.unmount()
	})

	it('ne propose jamais les attributs géométriques', () => {
		const wrapper = mount(ConditionForm, {
			props: {
				relation: {
					name: 'buildings',
					type: 'table',
					attributes: {
						name: 'text',
						geom: 'geometry',
						geom_point: 'geometry(Point,4326)',
						geog: 'geography(Point,4326)',
						height: 'integer',
					},
				},
				modelValue: undefined,
			},
		})
		expect(wrapper.findAllComponents(DsfrSelect)[0]!.props('options')).toEqual(['name', 'height'])
		wrapper.unmount()
	})

	it('remplace un opérateur incompatible lors du changement d’attribut', async () => {
		const wrapper = mountForm({ attribute: 'name', operator: 'LIKE', value: '%true%' })
		await wrapper.setProps({ relation: { name: 'buildings', type: 'table', attributes: { name: 'text', active: 'boolean' } } })
		await wrapper.findAllComponents(DsfrSelect)[0]!.vm.$emit('update:modelValue', 'active')
		await flushPromises()
		expect(wrapper.findAllComponents(DsfrSelect)[1]!.props('modelValue')).toBe('est égal à')
		expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual({
			attribute: 'active', operator: '=', value: 'true',
		})
		wrapper.unmount()
	})

	it.each([
		['commence par', 'LIKE', 'Paris%'],
		['ne commence pas par', 'NOT LIKE', 'Paris%'],
		['finit par', 'LIKE', '%Paris'],
		['ne finit pas par', 'NOT LIKE', '%Paris'],
		['contient', 'LIKE', '%Paris%'],
		['ne contient pas', 'NOT LIKE', '%Paris%'],
		["n'est pas égal à", '!=', 'Paris'],
		['est vide', '=', ''],
		["n'est pas vide", '!=', ''],
		['est nul', 'IS NULL', null],
		["n'est pas nul", 'IS NOT NULL', null],
	])('convertit %s en filtre SQL', async (label, operator, value) => {
		const wrapper = mountForm()
		await wrapper.findAllComponents(DsfrSelect)[1]!.vm.$emit('update:modelValue', label)
		await flushPromises()
		expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual({ attribute: 'name', operator, value })
		if (value === '' || value === null) expect(wrapper.findComponent(SqlInput).exists()).toBe(false)
		wrapper.unmount()
	})

	it('affiche le libellé avec son opérateur SQL', () => {
		const wrapper = mountForm()
		expect(wrapper.findAllComponents(DsfrSelect)[1]!.props('options')).toContainEqual(expect.objectContaining({
			text: "ne contient pas (NOT LIKE '%string%')", value: 'ne contient pas',
		}))
		wrapper.unmount()
	})

	it('restaure un filtre LIKE sans dupliquer les jokers lors de la saisie', async () => {
		const wrapper = mountForm({ attribute: 'name', operator: 'LIKE', value: '%Paris%' })
		await flushPromises()
		expect(wrapper.findComponent(SqlInput).props('modelValue')).toBe('Paris')
		await wrapper.findComponent(SqlInput).vm.$emit('update:modelValue', 'Lyon')
		await flushPromises()
		expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual({
			attribute: 'name', operator: 'LIKE', value: '%Lyon%',
		})
		wrapper.unmount()
	})

	it.each([
		['LIKE', 'Paris%', 'commence par', 'Paris'],
		['NOT LIKE', 'Paris%', 'ne commence pas par', 'Paris'],
		['LIKE', '%Paris', 'finit par', 'Paris'],
		['NOT LIKE', '%Paris', 'ne finit pas par', 'Paris'],
	])('restaure %s %s avec le bon opérateur', async (operator, value, expectedOperator, expectedValue) => {
		const wrapper = mountForm({ attribute: 'name', operator: operator as 'LIKE' | 'NOT LIKE', value })
		await flushPromises()
		expect(wrapper.findAllComponents(DsfrSelect)[1]!.props('modelValue')).toBe(expectedOperator)
		expect(wrapper.findComponent(SqlInput).props('modelValue')).toBe(expectedValue)
		wrapper.unmount()
	})
})