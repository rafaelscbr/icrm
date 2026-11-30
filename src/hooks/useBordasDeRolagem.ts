import { useEffect } from 'react'
import type { RefObject } from 'react'

/**
 * Faixa que rola para o lado (abas, escolhas, chips) — mobile-first, 30/11/2026.
 *
 * No celular a faixa não cabe e a última opção aparecia cortada no meio da
 * palavra ("Conversã"), como se fosse defeito. Aqui a faixa ganha as marcas
 * `data-mais-dir` / `data-mais-esq` enquanto houver conteúdo escondido daquele
 * lado; o CSS (.rola-com-borda) esmaece a borda — o sinal universal de "tem
 * mais, arraste". E o item ativo é trazido para dentro da área visível: quem
 * abre a tela na 5ª aba vê a 5ª aba.
 *
 * `ativo` é o seletor do item escolhido dentro da faixa (ex.: '[aria-selected="true"]').
 */
export function useBordasDeRolagem(ref: RefObject<HTMLElement | null>, ativo?: string, chave?: unknown) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const marcar = () => {
      const max = el.scrollWidth - el.clientWidth
      el.toggleAttribute('data-mais-esq', max > 1 && el.scrollLeft > 1)
      el.toggleAttribute('data-mais-dir', max > 1 && el.scrollLeft < max - 1)
    }
    marcar()
    el.addEventListener('scroll', marcar, { passive: true })
    const ro = new ResizeObserver(marcar)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', marcar); ro.disconnect() }
  }, [ref])

  // O escolhido sempre à vista (sem rolar a página inteira: só a faixa).
  useEffect(() => {
    const el = ref.current
    if (!el || !ativo) return
    const alvo = el.querySelector<HTMLElement>(ativo)
    if (!alvo) return
    const esq = alvo.offsetLeft - 16
    const dir = alvo.offsetLeft + alvo.offsetWidth + 16 - el.clientWidth
    if (el.scrollLeft > esq) el.scrollLeft = Math.max(0, esq)
    else if (el.scrollLeft < dir) el.scrollLeft = dir
  }, [ref, ativo, chave])
}
