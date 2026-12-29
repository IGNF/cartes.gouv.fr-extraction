import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExtractionRequestBody } from '@/types/extractibles.types'
import { useCreateExtractionRequest, useDeleteExtractionRequest } from './gpfRequests'
import { useCreateHistoricDocument } from './historicRequests'
import { useRelaunchExtraction } from './useExtraction'

vi.mock('./gpfRequests', () => ({
  useCreateExtractionRequest: vi.fn(),
  useDeleteExtractionRequest: vi.fn(),
  isExtractionErrorResponse: () => false,
}))

vi.mock('./historicRequests', () => ({
  useCreateHistoricDocument: vi.fn(),
  useDeleteExtractionHistoricDocument: vi.fn(),
}))

// Évite de charger OpenLayers, importé par le store.
vi.mock('@/stores/createExtractionStore', () => ({ useCreateExtractionStore: vi.fn() }))

describe('useRelaunchExtraction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useCreateExtractionRequest).mockResolvedValue({ jobID: 'new-job' } as never)
    vi.mocked(useDeleteExtractionRequest).mockResolvedValue({} as never)
  })

  it("n'envoie ni n'historise les filtres vides d'une ancienne extraction", async () => {
    const requestBody: ExtractionRequestBody = {
      inputs: {
        format: 'GPKG',
        relations: {
          batiments: { attributes: ['nom'], filters: '' },
          routes: { attributes: ['nom'], filters: "nom = 'A6'" },
        },
      },
      outputs: { extractedData: {} },
    }

    await useRelaunchExtraction(requestBody, 'old-job', 'process', 'Mon extraction', 'document')

    const expectedParams = {
      inputs: {
        format: 'GPKG',
        relations: {
          batiments: { attributes: ['nom'] },
          routes: { attributes: ['nom'], filters: "nom = 'A6'" },
        },
      },
      outputs: { extractedData: {}, jobName: 'Mon extraction' },
    }
    expect(vi.mocked(useCreateExtractionRequest).mock.calls[0]?.[0]).toStrictEqual(expectedParams)
    expect(vi.mocked(useCreateHistoricDocument).mock.calls[0]?.[0].params).toStrictEqual(expectedParams)
  })
})
