import { Archive, BadgeCheck, GitBranch, IdCard, MessagesSquare } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PainelTitulo, TOM } from './Primitivas'
import type { Tom } from './Primitivas'
import { CorretorComFoto } from '../../../components/shared/CorretorComFoto'
import { STAGE_THEME } from '../../../lib/stageTheme'
import { tempoRelativo } from './config'
import type { CallLeadContexto, CallLeadFalou, CallLeadPerfilItem } from '../../../types'

/**
 * Quem é o contato da fila no funil — antes de ligar (migração 118).
 *
 * A fila é feita de contatos, e muitos já passaram pelo funil: foram
 * descartados, estão com outro corretor, preencheram o formulário do Meta.
 * Sem isto o corretor ligava às cegas. Aqui ele vê a situação (descartado por
 * quê, com quem, em que produto) e o que a pessoa declarou — renda, entrada,
 * objetivo — na mesma leitura que a régua dos produtos usa.
 *
 * Desde a 119 mostra também QUEM descartou (nem sempre o dono) e com quem da
 * equipe a pessoa já falou — para o corretor saber de onde a conversa parou.
 *
 * Duas formas: o bloco completo no discador e poucas linhas no cartão do quadro.
 */

const ROTULO_CAMPO: Record<CallLeadPerfilItem['campo'], string> = {
  renda:     'Renda',
  entrada:   'Entrada',
  objetivo:  'Objetivo',
  prazo:     'Prazo',
  fgts:      'FGTS',
  tipologia: 'Tipologia',
}

function situacaoDe(lead: CallLeadContexto): { tom: Tom; icon: LucideIcon; titulo: string } {
  if (lead.situacao === 'descartado') {
    return {
      tom: 'atencao', icon: Archive,
      titulo: `Descartado · ${lead.motivoLabel ?? 'sem motivo anotado'}`,
    }
  }
  if (lead.situacao === 'ganho') {
    return { tom: 'sucesso', icon: BadgeCheck, titulo: 'Já comprou com a gente' }
  }
  return {
    tom: 'info', icon: GitBranch,
    titulo: `No funil em ${STAGE_THEME[lead.etapa]?.label ?? lead.etapa}`,
  }
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0]

/** ["Ryan", "Dionata", "Rafael"] → "Ryan, Dionata e Rafael" */
function juntar(nomes: string[]): string {
  if (nomes.length <= 1) return nomes.join('')
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`
}

/** 15000 → "R$ 15 mil"; 17500 → "R$ 17,5 mil" */
function mil(v: number): string {
  if (v < 1000) return `R$ ${v.toLocaleString('pt-BR')}`
  return `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
}

/**
 * Faixa curta para o cartão: "R$ 15 mil+", "até R$ 10 mil", "R$ 17 a 30 mil".
 * "Renda mínima de R$ 15 mil" chega como min = max = 15000 e quer dizer "pelo
 * menos isso" — por isso o "+".
 */
export function faixaCurta(item: CallLeadPerfilItem): string {
  if (item.semPlano) return 'sem valor definido'
  const { min, max } = item
  if (min == null && max == null) return item.valor
  if (!min && max) return `até ${mil(max)}`
  if (min && (max == null || max === min)) return `${mil(min)}+`
  if (min && max) {
    return min >= 1000 && max >= 1000
      ? `R$ ${(min / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} a ${mil(max)}`
      : `${mil(min)} a ${mil(max)}`
  }
  return item.valor
}

/** Bloco do discador: situação no funil + o que a pessoa declarou. */
export function ContextoDoLeadDiscador({ lead }: { lead: CallLeadContexto }) {
  const s = situacaoDe(lead)
  const t = TOM[s.tom]
  const quando = lead.situacao === 'descartado' ? lead.descartadoEm : lead.ultimoContato
  // Descartado: quem clicou em descartar. Senão: o dono do lead.
  const quem = lead.situacao === 'descartado'
    ? (lead.descartadoPor ? { id: lead.descartadoPorId, nome: lead.descartadoPor } : null)
    : (lead.corretor ? { id: lead.corretorId, nome: lead.corretor } : null)
  // "descartado por Ryan há 30 dias" · "com Ryan · último contato há 3 dias"
  const quandoRotulo = lead.situacao === 'descartado'
    ? (quem ? '' : 'descartado ')
    : (quem ? '· último contato ' : 'último contato ')

  return (
    <div className="border-b border-line">
      <PainelTitulo icon={IdCard} tom={s.tom}>Antes de ligar</PainelTitulo>
      <div className="px-5 pb-4 flex flex-col gap-3">
        <div className={`flex items-start gap-2.5 rounded-[14px] border ${t.borda} ${t.fundo} px-3.5 py-3`}>
          <s.icon size={15} strokeWidth={1.7} className={`${t.texto} shrink-0 mt-0.5`} aria-hidden />
          <div className="flex-1 min-w-0">
            <p className={`text-[13.5px] font-semibold ${t.texto} leading-snug`}>{s.titulo}</p>
            <p className="text-[12.5px] text-t3 mt-1 leading-relaxed">
              {quem && (
                <>
                  {lead.situacao === 'descartado' ? 'descartado por' : 'com'}{' '}
                  <CorretorComFoto id={quem.id} nome={quem.nome} tamanho={20}
                                   className="font-semibold text-t2" />
                </>
              )}
              {quando && (
                <>
                  {quem ? ' ' : ''}
                  {quandoRotulo}{tempoRelativo(quando)}
                </>
              )}
              {lead.produto && <>{quem || quando ? ' · ' : ''}{lead.produto}</>}
              {lead.leads > 1 && <> · {lead.leads} passagens pelo funil</>}
            </p>
          </div>
        </div>

        <JaFalouCom falaram={lead.falaram} />

        {lead.perfil.length > 0 ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            {lead.perfil.map(item => (
              <div key={item.campo} className="min-w-0">
                <dt className="font-label text-[11px] uppercase tracking-[0.14em] text-t4">
                  {ROTULO_CAMPO[item.campo]}
                </dt>
                <dd className="text-[13.5px] text-t1 leading-snug mt-0.5 break-words">{item.valor}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-[12.5px] text-t4">Não respondeu o formulário — renda e entrada a descobrir na ligação.</p>
        )}
      </div>
    </div>
  )
}

/** "Já falou com": cada corretor com foto, quantos toques e quando foi o último. */
function JaFalouCom({ falaram }: { falaram: CallLeadFalou[] }) {
  return (
    <div className="min-w-0">
      <p className="font-label text-[11px] uppercase tracking-[0.14em] text-t4 flex items-center gap-1.5">
        <MessagesSquare size={12} strokeWidth={1.8} aria-hidden />
        Já falou com
      </p>
      {falaram.length === 0 ? (
        <p className="text-[12.5px] text-t3 mt-1">Ninguém da equipe falou com ele ainda.</p>
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1.5">
          {falaram.map(f => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-t3">
              <CorretorComFoto id={f.id} nome={f.nome} tamanho={20} className="font-semibold text-t2" />
              <span>
                {f.toques} {f.toques === 1 ? 'toque' : 'toques'} · último {tempoRelativo(f.ultimo)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** No cartão do quadro: situação, quem descartou e com quem falou, renda · entrada. */
export function ContextoDoLeadCartao({ lead }: { lead: CallLeadContexto }) {
  const s = situacaoDe(lead)
  const renda   = lead.perfil.find(p => p.campo === 'renda')
  const entrada = lead.perfil.find(p => p.campo === 'entrada')
  const resumo = [
    renda   && `Renda ${faixaCurta(renda)}`,
    entrada && `Entrada ${faixaCurta(entrada)}`,
  ].filter(Boolean).join(' · ')
  const falou = juntar(lead.falaram.map(f => primeiroNome(f.nome)))
  const quem = [
    lead.situacao === 'descartado' && lead.descartadoPor && `Por ${primeiroNome(lead.descartadoPor)}`,
    falou ? `falou com ${falou}` : 'ninguém falou ainda',
  ].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className={`flex items-start gap-1.5 text-[11px] font-medium ${TOM[s.tom].texto} leading-snug`}>
        <s.icon size={11} strokeWidth={1.8} className="shrink-0 mt-[2px]" aria-hidden />
        {s.titulo}
      </span>
      <span className="text-[11px] text-t2 leading-snug first-letter:uppercase">{quem}</span>
      {resumo && <span className="text-[11px] text-t3 leading-snug">{resumo}</span>}
    </div>
  )
}
