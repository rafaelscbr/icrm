import { toPng } from 'html-to-image'

/**
 * Salvar a imagem da proposta — 03/12/2026.
 *
 * O Dionata não conseguia "salvar a simulação" no iPhone. O botão fazia
 * `<a download>`: no iPhone isso manda o PNG para o app Arquivos (não para as
 * Fotos), e no app instalado na tela inicial às vezes não acontece nada — mas
 * a tela dizia "Proposta baixada com sucesso!".
 *
 * Agora, em aparelho de toque, a imagem vai para a FOLHA DE COMPARTILHAR do
 * sistema: "Salvar imagem" (Fotos), WhatsApp, AirDrop… No computador continua
 * o download de sempre.
 *
 * O iPhone só abre a folha logo depois de um toque. Gerar a imagem leva um
 * instante e às vezes esse "logo depois" passa: aí a imagem fica pronta e a
 * tela pede um segundo toque (`pendente`), que abre a folha na hora.
 */

export type ResultadoImagem =
  | { r: 'compartilhada' }
  | { r: 'baixada' }
  | { r: 'cancelada' }
  /** imagem pronta, mas o aparelho pede um novo toque para abrir a folha */
  | { r: 'pendente'; arquivo: File }

/** iPhone/iPad (o iPad se apresenta como Mac, mas tem toque). */
function ehIOS(): boolean {
  const ua = navigator.userAgent
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

/** Aparelho de toque que sabe compartilhar arquivo (folha do sistema). */
export function compartilhaArquivo(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') return false
  const toque = window.matchMedia?.('(pointer: coarse)').matches ?? false
  if (!toque) return false
  try {
    return navigator.canShare({ files: [new File([''], 'teste.png', { type: 'image/png' })] })
  } catch {
    return false
  }
}

/** Abre a folha de compartilhar com o arquivo. Chamar direto no toque do usuário. */
export async function compartilhar(arquivo: File): Promise<ResultadoImagem> {
  try {
    await navigator.share({ files: [arquivo] })
    return { r: 'compartilhada' }
  } catch (e) {
    const nome = (e as { name?: string })?.name
    if (nome === 'AbortError') return { r: 'cancelada' }          // fechou a folha: não é erro
    if (nome === 'NotAllowedError') return { r: 'pendente', arquivo } // passou o "logo depois do toque"
    throw e
  }
}

/** Gera o PNG do nó e entrega: folha de compartilhar no celular, download no computador. */
export async function salvarImagem(no: HTMLElement, nomeArquivo: string, pixelRatio = 3): Promise<ResultadoImagem> {
  const opcoes = { pixelRatio, cacheBust: true }
  // No Safari a primeira passada às vezes sai sem fontes/imagens: a segunda vem completa.
  if (ehIOS()) await toPng(no, opcoes)
  const url = await toPng(no, opcoes)

  if (compartilhaArquivo()) {
    const blob = await (await fetch(url)).blob()
    return compartilhar(new File([blob], nomeArquivo, { type: 'image/png' }))
  }

  const a = document.createElement('a')
  a.download = nomeArquivo
  a.href = url
  a.click()
  return { r: 'baixada' }
}
