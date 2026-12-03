import { useCallback, useState } from 'react'
import toast from 'react-hot-toast'
import { compartilhaArquivo, compartilhar, salvarImagem } from '../lib/salvarImagem'
import type { ResultadoImagem } from '../lib/salvarImagem'

/**
 * O botão de salvar a imagem da proposta (lib/salvarImagem.ts): gera, entrega e
 * diz o que aconteceu de verdade — "baixada" só quando baixou.
 */
export function useSalvarImagem() {
  const [gerando, setGerando] = useState(false)
  // Imagem pronta esperando o segundo toque (o iPhone pediu um toque novo).
  const [pendente, setPendente] = useState<File | null>(null)
  /** Celular com folha de compartilhar: o botão diz "Salvar ou enviar imagem". */
  const celular = compartilhaArquivo()

  const avisar = (res: ResultadoImagem) => {
    if (res.r === 'pendente') { setPendente(res.arquivo); return }
    setPendente(null)
    if (res.r === 'baixada') toast.success('Proposta baixada')
    // compartilhada: a própria folha confirmou; cancelada: a pessoa fechou — sem aviso
  }

  const salvar = useCallback(async (no: HTMLElement | null, nomeArquivo: string, pixelRatio = 3) => {
    if (!no) return
    setGerando(true)
    try {
      avisar(await salvarImagem(no, nomeArquivo, pixelRatio))
    } catch {
      toast.error('Não consegui gerar a imagem. Tente de novo.')
    } finally {
      setGerando(false)
    }
  }, [])

  const tocarDeNovo = useCallback(async () => {
    if (!pendente) return
    try {
      avisar(await compartilhar(pendente))
    } catch {
      toast.error('Não consegui abrir as opções de salvar. Tente de novo.')
    }
  }, [pendente])

  return { gerando, pendente: !!pendente, celular, salvar, tocarDeNovo, descartar: () => setPendente(null) }
}
