import { ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface SidePanelProps {
  isOpen: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  /** Largura em desktop. `lg` cabe formulário de duas colunas. */
  size?: 'md' | 'lg' | 'xl'
  footer?: ReactNode
  /** Ações no cabeçalho, à esquerda do X. */
  headerActions?: ReactNode
  /** Há algo digitado e não salvo: fechar (X, Esc, clique fora) pergunta antes
      de descartar. O botão "Cancelar" do formulário fecha direto. */
  confirmarSaida?: boolean
}

const larguras = {
  md: 'sm:max-w-[34rem]',
  lg: 'sm:max-w-[42rem]',
  xl: 'sm:max-w-[52rem]',
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Painel lateral — o padrão de trabalho do sistema.
 *
 * Um modal centralizado cobre a tela e diz "pare tudo e resolva isto". A maior
 * parte do que se faz aqui não é assim: o corretor mexe num lead sem perder o
 * Kanban de vista, o admin ajusta a régua de um lançamento comparando com a
 * lista atrás. O painel preserva esse contexto — por isso o overlay é leve
 * (25%, não 65%): o que está atrás precisa continuar legível.
 *
 * Em telas pequenas vira tela cheia, onde dividir espaço não faz sentido.
 *
 * O LeadModal já fazia isso, inline. Aqui vira componente para as próximas
 * telas não reinventarem — e para o focus trap e o Escape virem junto de graça,
 * em vez de dependerem de quem copiou o bloco lembrar deles.
 */
export function SidePanel({
  isOpen, onClose, title, subtitle, children,
  size = 'lg', footer, headerActions, confirmarSaida = false,
}: SidePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const [perguntando, setPerguntando] = useState(false)

  // Fechar por gesto (X, Esc, clique fora) não pode apagar o que foi digitado
  // sem perguntar — um clique fora do painel jogava fora um cadastro inteiro.
  function pedirFechar() {
    if (confirmarSaida) setPerguntando(true)
    else onClose()
  }
  useEffect(() => { if (!isOpen) setPerguntando(false) }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (perguntando) setPerguntando(false)
      else if (confirmarSaida) setPerguntando(true)
      else onClose()
    }
    document.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handler)
      document.body.style.overflow = ''
    }
  }, [isOpen, onClose, confirmarSaida, perguntando])

  // Foco entra no painel ao abrir e volta para a origem ao fechar.
  // Um dono só do foco — ver a nota em Modal.tsx.
  useEffect(() => {
    if (!isOpen) return
    previousFocus.current = document.activeElement as HTMLElement | null
    const t = setTimeout(() => {
      const campo = panelRef.current?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])'
      )
      if (campo) campo.focus()
      else panelRef.current?.focus()
    }, 0)
    return () => { clearTimeout(t); previousFocus.current?.focus?.() }
  }, [isOpen])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'Tab' || !panelRef.current) return
    const focusables = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
    if (focusables.length === 0) return
    const primeiro = focusables[0]
    const ultimo = focusables[focusables.length - 1]
    const ativo = document.activeElement
    if (e.shiftKey && (ativo === primeiro || ativo === panelRef.current)) {
      e.preventDefault(); ultimo.focus()
    } else if (!e.shiftKey && ativo === ultimo) {
      e.preventDefault(); primeiro.focus()
    }
  }

  if (!isOpen) return null

  // Portal no <body>, como o Modal: dentro da tela o painel herdava o
  // contexto de empilhamento do conteúdo e a faixa de abas (sticky, z-10)
  // passava por cima dele, cortando o primeiro campo do formulário.
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/25 animate-overlay"
        onClick={pedirFechar}
        aria-hidden
      />

      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- o painel é role=dialog e já tem onKeyDown (armadilha de foco) */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`relative w-full ${larguras[size]} h-full modal-surface shadow-modal
          overflow-hidden sm:rounded-l-[20px] border-l border-line flex flex-col
          lg:h-[calc(100%-16px)] lg:my-2 lg:mr-2 lg:rounded-[20px] lg:border
          focus:outline-none
          animate-panel-up sm:animate-panel-right`}
      >
        {/* Cabeçalho fixo */}
        <div
          className="flex-shrink-0 flex items-start justify-between gap-3 px-6 pt-5 pb-2"
        >
          <div className="min-w-0 flex-1">
            <h2 className="text-[13px] font-semibold text-t3 leading-tight truncate">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-t3 mt-0.5 break-words sm:truncate">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {headerActions}
            <button
              onClick={pedirFechar}
              aria-label="Fechar painel"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-t3
                         hover:bg-s2 hover:text-t1 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Corpo rolável — o único que rola */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-4">
          {children}
        </div>

        {perguntando && (
          <div role="alertdialog" aria-label="Descartar alterações"
               className="flex-shrink-0 mx-4 mb-3 flex items-center gap-3 rounded-[12px] bg-warning-bg px-4 py-3 animate-in fade-in duration-150">
            <p className="flex-1 text-[13.5px] text-t1">Você tem alterações que não foram salvas.</p>
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a pergunta acabou de aparecer: o foco vai para a opção segura */}
            <button type="button" onClick={() => setPerguntando(false)} autoFocus
              className="h-9 px-3 rounded-[10px] text-[13px] font-semibold text-t1 hover:bg-s2 cursor-pointer">
              Continuar editando
            </button>
            <button type="button" onClick={() => { setPerguntando(false); onClose() }}
              className="h-9 px-3 rounded-[10px] text-[13px] font-semibold text-error hover:bg-error-bg cursor-pointer">
              Descartar
            </button>
          </div>
        )}

        {/* Rodapé fixo: as ações nunca somem no scroll de um formulário longo */}
        {footer && (
          <div
            className="dialogo-rodape flex-shrink-0 px-6 py-4"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  , document.body)
}
