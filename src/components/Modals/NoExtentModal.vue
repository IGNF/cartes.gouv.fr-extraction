<script setup lang="ts">
import { DsfrModal, DsfrButton } from '@gouvminint/vue-dsfr'
import type { ModalInterface } from '@/types/UITypes'

const emit = defineEmits<{
  (event: 'continue'): void
}>()

const isNoExtentModalOpened = ref(false)

function openModal() {
  isNoExtentModalOpened.value = true
}

function closeModal() {
  isNoExtentModalOpened.value = false
}

function continueExtraction() {
  closeModal()
  emit('continue')
}

const modalInterface: ModalInterface = {
  openModal,
  closeModal,
}

defineExpose(modalInterface)
</script>

<template>
  <DsfrModal
    title="Aucune emprise sélectionnée"
    :opened="isNoExtentModalOpened"
    @close="closeModal"
  >
    <p>
      Aucune emprise d'extraction n'est sélectionnée. Si vous continuez, l'extraction portera sur l'ensemble du territoire disponible, ce qui peut prendre du temps.
    </p>
    <template #footer>
      <div class="modal-actions">
        <DsfrButton
          secondary
          @click="continueExtraction"
        >
          Poursuivre l'extraction
        </DsfrButton>
        <DsfrButton
          @click="closeModal"
        >
          Choisir une emprise
        </DsfrButton>
      </div>
    </template>
  </DsfrModal>
</template>

<style scoped>
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  width: 100%;
}
</style>
