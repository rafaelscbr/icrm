import { afterEach, describe, expect, it, vi } from 'vitest'
import { compartilhaArquivo, compartilhar } from '../lib/salvarImagem'

/** Salvar a imagem da proposta no iPhone (03/12/2026): folha de compartilhar. */
describe('salvar a imagem da proposta', () => {
  const arquivo = new File(['x'], 'fluxo.png', { type: 'image/png' })
  const nav = navigator as unknown as { share?: unknown; canShare?: unknown }

  afterEach(() => {
    delete nav.share
    delete nav.canShare
    vi.restoreAllMocks()
  })

  function celular(toque: boolean) {
    vi.spyOn(window, 'matchMedia').mockImplementation(q => ({ matches: q === '(pointer: coarse)' && toque } as MediaQueryList))
  }

  it('no computador continua o download (sem folha de compartilhar)', () => {
    celular(false)
    nav.canShare = () => true
    expect(compartilhaArquivo()).toBe(false)
  })

  it('no celular que compartilha arquivo, usa a folha do sistema', () => {
    celular(true)
    nav.canShare = () => true
    expect(compartilhaArquivo()).toBe(true)
  })

  it('fechar a folha não é erro', async () => {
    nav.share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }))
    expect(await compartilhar(arquivo)).toEqual({ r: 'cancelada' })
  })

  it('se o iPhone pedir um toque novo, a imagem fica pronta para o segundo toque', async () => {
    nav.share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' }))
    expect(await compartilhar(arquivo)).toEqual({ r: 'pendente', arquivo })
  })

  it('compartilhou: sem aviso de "baixada"', async () => {
    nav.share = vi.fn().mockResolvedValue(undefined)
    expect(await compartilhar(arquivo)).toEqual({ r: 'compartilhada' })
  })
})
