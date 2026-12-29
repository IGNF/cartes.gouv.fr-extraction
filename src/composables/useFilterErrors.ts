import type { InjectionKey, MaybeRefOrGetter } from 'vue'

const filterErrorsKey: InjectionKey<Set<symbol>> = Symbol('filterErrors')

/**
 * Indique si au moins un champ de filtre affiché sous ce composant est en erreur.
 * Peut être imbriqué (vue, puis requête) : chaque niveau transmet son état au niveau supérieur.
 */
export function provideFilterErrors() {
	const errors = shallowReactive(new Set<symbol>())
	const hasError = computed(() => errors.size > 0)
	useFilterError(hasError)
	provide(filterErrorsKey, errors)
	return hasError
}

/** Signale une erreur de filtre au niveau supérieur, jusqu'à sa correction ou son démontage. */
export function useFilterError(hasError: MaybeRefOrGetter<boolean>) {
	const errors = inject(filterErrorsKey, undefined)
	if (!errors) return

	const id = Symbol('filterError')
	watch(() => toValue(hasError), (value) => {
		if (value) errors.add(id)
		else errors.delete(id)
	}, { immediate: true })
	onScopeDispose(() => errors.delete(id))
}
