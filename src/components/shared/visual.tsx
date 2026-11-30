import { useEffect, useRef, useState } from 'react'
import { useBordasDeRolagem } from '../../hooks/useBordasDeRolagem'
import type { ReactNode } from 'react'
import { useContagem } from '../../hooks/useContagem'
import type { LucideIcon } from 'lucide-react'
import { Lightbulb } from 'lucide-react'
import { destacar } from './Destaque'

/**
 * Vocabulário visual do Souza OS.
 *
 * Nasceu nas telas de Prospecção Ativa e subiu para cá porque o sistema
 * inteiro precisa falar a mesma língua: superfície com grão e degradê, filete
 * de marca no título do painel, rótulo em Space Grotesk maiúsculo, número
 * grande em tabular, ícone sempre dentro de um bloco tonalizado.
 *
 * A regra que mantém isso funcionando é o racionamento do dourado: ele marca
 * dinheiro, meta e marca. Se todo painel receber `dourado`, nenhum destaca — e
 * a tela vira o "dashboard gamer" que a identidade evita.
 *
 * Referência de composição: `modules/pulse/components`.
 */

/** Tons semânticos. Cor aqui é significado, nunca decoração. */
export type Tom = 'marca' | 'sucesso' | 'atencao' | 'risco' | 'info' | 'neutro'

export const TOM: Record<Tom, {
  texto: string; fundo: string; borda: string; ponto: string; solido: string
}> = {
  marca:   { texto: 'text-brand-text', fundo: 'bg-brand-tint',   borda: 'border-brand/25',     ponto: 'bg-brand',   solido: 'var(--brand)'   },
  sucesso: { texto: 'text-success',    fundo: 'bg-success-bg',   borda: 'border-success-line', ponto: 'bg-success', solido: 'var(--success)' },
  atencao: { texto: 'text-warning',    fundo: 'bg-warning-bg',   borda: 'border-warning-line', ponto: 'bg-warning', solido: 'var(--warning)' },
  risco:   { texto: 'text-error',      fundo: 'bg-error-bg',     borda: 'border-error-line',   ponto: 'bg-error',   solido: 'var(--error)'   },
  info:    { texto: 'text-info',       fundo: 'bg-info-bg',      borda: 'border-info-line',    ponto: 'bg-info',    solido: 'var(--info)'    },
  neutro:  { texto: 'text-t3',         fundo: 'bg-s3/60',        borda: 'border-line',         ponto: 'bg-t4',      solido: 'var(--t3)'      },
}

/** Superfície padrão: grão + degradê diagonal. Nunca fundo chapado. */
export function Painel({ children, className = '', dourado = false, as: Tag = 'section' }: {
  children: ReactNode
  className?: string
  /** só para blocos de dinheiro, meta e marca */
  dourado?: boolean
  as?: 'section' | 'div' | 'article'
}) {
  return (
    // 24/11/2026: o painel "dourado" (dinheiro, meta, marca) virou o bloco
    // Marinho da dashboard; o branco ganhou o canto e a sombra do painel branco.
    <Tag
      className={dourado
        ? `relative marinho marinho-bloco overflow-hidden ${className}`
        : `relative rounded-[24px] border border-line surface-premium bento overflow-hidden ${className}`}
    >
      {children}
    </Tag>
  )
}

/** Cabeçalho de painel — filete de tom, ícone e rótulo. */
export function PainelTitulo({ icon: Icon, children, extra, tom = 'marca' }: {
  icon: LucideIcon
  children: ReactNode
  extra?: ReactNode
  tom?: Tom
}) {
  return (
    <header className="flex items-center gap-2 px-5 pt-4 pb-3">
      <span className={`w-1 h-3.5 rounded-full ${TOM[tom].ponto}`} aria-hidden />
      <Icon size={15} strokeWidth={1.6} className="text-t3" aria-hidden />
      <h2 className="font-label text-[11px] uppercase tracking-[0.14em] text-t3">{children}</h2>
      {extra && <div className="ml-auto">{extra}</div>}
    </header>
  )
}

/** Rótulo de dado — Space Grotesk maiúsculo, o padrão da identidade. */
export function Rotulo({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`text-[12.5px] font-medium text-t4 ${className}`}>
      {children}
    </span>
  )
}

/** Ícone em bloco tonalizado — nunca solto sobre o fundo. */
export function IconeTom({ icon: Icon, tom = 'neutro', tamanho = 'md' }: {
  icon: LucideIcon
  tom?: Tom
  tamanho?: 'sm' | 'md' | 'lg'
}) {
  const caixa = { sm: 'w-7 h-7 rounded-[9px]', md: 'w-9 h-9 rounded-[11px]', lg: 'w-11 h-11 rounded-[14px]' }[tamanho]
  const px    = { sm: 13, md: 16, lg: 19 }[tamanho]
  const t = TOM[tom]
  return (
    <span className={`${caixa} ${t.fundo} border ${t.borda} flex items-center justify-center shrink-0`} aria-hidden>
      <Icon size={px} strokeWidth={1.6} className={t.texto} />
    </span>
  )
}

/**
 * Barra de progresso com halo.
 *
 * O brilho é o que faz o número parecer meta e não enfeite — receita da barra
 * de VGV no guia de gradientes. Só o tom `marca` recebe halo.
 */
export function Barra({ pct, tom = 'marca', altura = 6, rotuloAcessivel }: {
  pct: number
  tom?: Tom
  altura?: number
  rotuloAcessivel?: string
}) {
  const preenchido = Math.max(0, Math.min(100, pct))
  const dourado = tom === 'marca'
  // A barra nasce vazia e enche: o "dado chegando" que o número conta, a
  // barra desenha. A transição de largura já existia — faltava o ponto de
  // partida. Com prefers-reduced-motion a transição global é instantânea.
  const [largura, setLargura] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setLargura(preenchido))
    return () => cancelAnimationFrame(id)
  }, [preenchido])
  return (
    <div
      className="w-full rounded-full bg-s3 overflow-hidden"
      style={{ height: altura }}
      role="progressbar"
      aria-label={rotuloAcessivel}
      aria-valuenow={Math.round(preenchido)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-[520ms]"
        style={{
          width: `${largura}%`,
          // Os dois pontos são tokens de tema: no papel o ouro escurece em vez
          // de clarear (ver --grad-brand no index.css).
          background: dourado
            ? 'linear-gradient(90deg, var(--brand-fill-deep), var(--brand-fill) 75%)'
            : TOM[tom].solido,
          boxShadow: dourado && preenchido > 0 ? '0 0 16px var(--brand-shadow)' : undefined,
        }}
      />
    </div>
  )
}

/** Número grande com rótulo — o bloco de leitura de relance. */
export function Numero({ valor, rotulo, nota, tom: _tom, icon: _icon, tamanho = 'md' }: {
  valor: ReactNode
  rotulo: string
  nota?: ReactNode
  tom?: Tom
  icon?: LucideIcon
  tamanho?: 'sm' | 'md' | 'lg'
}) {
  const px = { sm: 'text-[22px]', md: 'text-[28px]', lg: 'text-[34px]' }[tamanho]
  // Número puro conta até o valor; texto formatado (R$, %) aparece pronto.
  const numero = typeof valor === 'number' ? valor : null
  const contado = useContagem(numero ?? 0)
  const exibido = numero !== null ? contado.toLocaleString('pt-BR') : valor
  return (
    <div className="flex flex-col gap-1 min-w-0">
      {/* v9: sem a caixinha de ícone — o rótulo basta, e quatro caixinhas
          coloridas por linha de indicadores eram o maior ruído das telas. */}
      <Rotulo>{rotulo}</Rotulo>
      {/* O tom colore o ícone, nunca o número: um indicador de estoque não
          tem estado, e quatro números em quatro cores lado a lado deixam de
          significar qualquer coisa. Número colorido é só para estado — meta
          atingida, risco acima de zero — e quem precisa disso escreve a
          classe na própria tela. */}
      <span className={`font-heading font-extrabold tabular-nums leading-none ${px}
                        tracking-tight truncate text-t1`}>
        {exibido}
      </span>
      {nota && <span className="text-[11px] text-t4 break-words">{nota}</span>}
    </div>
  )
}

/** Cartão de indicador — ícone, rótulo, número e nota, no formato do Pulse. */
export function KpiCard({ icon, rotulo, valor, nota, tom = 'neutro', dourado = false }: {
  icon: LucideIcon
  rotulo: string
  valor: ReactNode
  nota?: ReactNode
  tom?: Tom
  dourado?: boolean
}) {
  return (
    <Painel dourado={dourado} className="px-4 py-3.5">
      <Numero icon={icon} rotulo={rotulo} valor={valor} nota={nota} tom={tom} />
    </Painel>
  )
}

/**
 * Dica — explica a regra que a tela não consegue mostrar sozinha.
 *
 * Sem a regra escrita, quem usa inventa a própria explicação, e ela costuma
 * estar errada.
 */
export function Dica({ children, tom = 'neutro', icon: Icon = Lightbulb }: {
  children: ReactNode
  tom?: Tom
  icon?: LucideIcon
}) {
  const t = TOM[tom]
  return (
    <div className={`flex items-start gap-2.5 rounded-[14px] border ${t.borda} ${t.fundo} px-3.5 py-2.5`}>
      <Icon size={13} strokeWidth={1.6} className={`${t.texto} shrink-0 mt-0.5`} aria-hidden />
      <p className={`text-[13px] leading-relaxed ${tom === 'neutro' ? 'text-t3' : t.texto}`}>{children}</p>
    </div>
  )
}

/** Chip de status — cor + ícone, nunca cor sozinha. */
export function Chip({ icon: Icon, tom = 'neutro', children }: {
  icon?: LucideIcon
  tom?: Tom
  children: ReactNode
}) {
  const t = TOM[tom]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg border ${t.borda} ${t.fundo}
                      px-2 py-0.5 text-[11px] font-semibold ${t.texto}`}>
      {Icon && <Icon size={11} strokeWidth={1.8} aria-hidden />}
      {children}
    </span>
  )
}

/**
 * Cabeçalho de seção dentro de uma tela longa.
 *
 * Formulário sem divisão vira parede de campo. Isto quebra em blocos com nome,
 * e o nome carrega um ícone para o olho achar a seção sem ler.
 */
export function SecaoTitulo({ icon: _icon, children, descricao, tom: _tom }: {
  icon: LucideIcon
  children: ReactNode
  descricao?: string
  tom?: Tom
}) {
  return (
    // v9: título de seção é só texto — filete e ícone saíram.
    <div className="mb-3">
      <h3 className="text-[15px] font-semibold text-t1 tracking-[-0.01em]">{destacar(children)}</h3>
      {descricao && <p className="text-[12.5px] text-t4 mt-0.5">{descricao}</p>}
    </div>
  )
}

/**
 * Faixa de números — v10 (01/11/2026).
 *
 * Os indicadores de topo das telas eram três ou quatro cartões soltos, cada um
 * com caixinha de ícone, rótulo, número e nota: ~130px de altura e muito
 * contorno. Aqui viram uma faixa só, com divisórias finas entre os números. O
 * primeiro pode ser `destaque` (o número que define a tela).
 */
export function FaixaNumeros({ itens, className = '' }: {
  itens: { rotulo: string; valor: ReactNode; nota?: ReactNode; destaque?: boolean; tom?: string; onClick?: () => void }[]
  className?: string
}) {
  const cols = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-5' }[itens.length] ?? 'md:grid-cols-4'
  return (
    // 24/11/2026: a faixa virou o bloco Marinho da dashboard. `.marinho` troca
    // os tokens por dentro — o `tom` das telas (text-success…) já lê no azul.
    <div className={`marinho marinho-bloco faixa-numeros faixa-marinho grid grid-cols-2 ${cols} ${itens.length % 2 ? 'faixa-impar' : ''} ${className}`}>
      {itens.map(i => {
        const corpo = (
          <>
            <p className="text-[13px] text-t3 break-words leading-snug">{i.rotulo}</p>
            <p className={`font-display font-extrabold tabular-nums leading-tight tracking-[-0.02em] truncate mt-1
                           ${i.destaque ? 'text-[28px] lg:text-[32px]' : 'text-[22px] lg:text-[26px]'} ${i.tom ?? (i.destaque ? 'marinho-ouro' : 'text-t1')}`}>
              {i.valor}
            </p>
            {i.nota && <p className="text-[12.5px] text-t4 break-words leading-snug mt-1">{i.nota}</p>}
          </>
        )
        return i.onClick ? (
          <button key={i.rotulo} type="button" onClick={i.onClick}
            className="flex flex-col justify-start min-w-0 text-left transition-colors cursor-pointer hover:bg-white/[0.06]
                       focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50">
            {corpo}
          </button>
        ) : (
          <div key={i.rotulo} className="min-w-0">{corpo}</div>
        )
      })}
    </div>
  )
}

/** Escolha curta (Todas · Pronto · Planta) — texto, sem caixa em cada opção. */
export function Segmentado<T extends string | null>({ opcoes, valor, onChange, rotulo }: {
  opcoes: { value: T; label: string }[]
  valor: T
  onChange: (v: T) => void
  rotulo: string
}) {
  // Celular: não quebra o texto dentro da opção ("3\nmeses"); se não couber, a
  // cápsula rola, com a borda esmaecida, e a escolhida fica à vista.
  const ref = useRef<HTMLDivElement>(null)
  useBordasDeRolagem(ref, '[aria-checked="true"]', valor)
  return (
    <div ref={ref} role="radiogroup" aria-label={rotulo}
         className="abas-marinho rola-com-borda relative flex items-center gap-0.5 flex-shrink-0 max-w-full overflow-x-auto rolagem-limpa">
      {opcoes.map(o => {
        const ativo = o.value === valor
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => onChange(o.value)}
            className={`h-10 sm:h-8 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap flex-shrink-0 transition-colors cursor-pointer
              focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60
              ${ativo ? 'bg-white shadow-sm' : ''}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
