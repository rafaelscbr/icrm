export type ContactTag = 'owner' | 'investor' | 'buyer'

export interface BaseLeadProfile {
  type?:     string
  region?:   string
  valueMin?: number
  valueMax?: number
  bedrooms?: number
  source?:   string
}

// Um único bem que o contato quer dar em permuta
export interface PermutaItem {
  id: string
  type: 'imovel' | 'carro'
  // campos de imóvel
  region?: string
  value?: number
  // campos de carro
  carModel?: string
  carValue?: number
}

export interface Contact {
  id: string
  name: string
  phone: string
  company?: string
  birthdate?: string
  photoUrl?: string
  tags: ContactTag[]
  hasChildren: boolean
  childrenNames?: string
  isMarried: boolean
  spouseName?: string
  // Permuta — lista de bens para permuta (imóveis e/ou carros)
  permutaItems: PermutaItem[]
  // Base de leads frios
  isBaseLead?:       boolean
  baseLeadProfile?:  BaseLeadProfile
  /** Marcado como contato inválido em alguma campanha — exibir alerta no cadastro */
  invalidContact?:   boolean
  brokerId?: string
  createdAt: string
  updatedAt: string
}

export type PropertyType   = 'apartment' | 'apartment_duplex' | 'penthouse_duplex' | 'house' | 'commercial' | 'land'

/**
 * Rótulo em português de cada tipo de produto.
 *
 * Fica junto do tipo porque o valor cru vazava para a tela: a Base de Leads
 * mostrava "apartment" no perfil da lista. O mesmo mapa já existia copiado em
 * LeadRadarTab e em ContactModal — estas duas cópias seguem lá e valem uma
 * limpeza à parte.
 */
export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  apartment:        'Apartamento',
  apartment_duplex: 'Apartamento duplex',
  penthouse_duplex: 'Cobertura duplex',
  house:            'Casa',
  commercial:       'Comercial',
  land:             'Terreno',
}
export type PropertyStatus = 'opportunity' | 'market_price' | 'above_market'
export type PropertyKind   = 'ready' | 'off_plan'

export interface Property {
  id: string
  kind: PropertyKind        // 'ready' = pronto | 'off_plan' = na planta
  name: string
  developmentName?: string  // nome do empreendimento (off_plan)
  type: PropertyType
  neighborhood: string
  city?: string             // cidade
  address?: string          // rua / logradouro
  complement?: string       // complemento
  unit?: string             // unidade (ex: Apto 203) — aplicável a apartamentos
  bedrooms?: number         // dormitórios
  suites?: number           // suítes
  areaSqm?: number          // área em m²
  condoFee?: number         // valor do condomínio (R$)
  notes?: string            // observações livres
  value: number             // para off_plan = ticket médio
  status: PropertyStatus
  ownerId?: string          // não aplicável para off_plan
  images?: string[]         // undefined = não carregadas (listagem); usePropertiesStore.loadImages carrega sob demanda
  thumbnail?: string        // miniatura leve (JPEG ~480px) exibida em grids e cards
  // Permuta
  acceptsPermuta?: boolean
  permutaTypes?: Array<'imovel' | 'carro'>
  permutaRegions?: string[]
  createdById?: string   // quem cadastrou — controla quem pode editar
  createdAt: string
  updatedAt: string
}

export type TaskStatus    = 'pending' | 'done' | 'cancelled'
export type TaskPriority  = 'low' | 'medium' | 'high'
export type TaskCategory  = 'visita' | 'agenciamento' | 'proposta' | 'busca_imovel' | 'campanhas' | 'administrativo' | 'prospeccao_imoveis' | 'souza_financeiro' | 'outro'

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  description?: string
  dueDate?: string
  dueTime?: string
  status: TaskStatus
  priority: TaskPriority
  category?: TaskCategory   // categoriza a tarefa para avançar metas
  completedAt?: string      // data em que foi marcada como done
  contactId?: string
  /** Vínculo direto com o lead (migração 058). Antes era inferido por contactId. */
  leadId?: string
  propertyId?: string
  googleEventId?: string
  checklist?: ChecklistItem[]   // stored in tasks.checklist (JSONB)
  brokerId?: string
  assignedToId?: string   // delegação 1:1: pessoa para quem a tarefa foi delegada
  participants?: string[] // compartilhamento N:N: IDs dos usuários com acesso compartilhado
  createdAt: string
  updatedAt: string
}

// ─── Perfil declarado do lead ────────────────────────────────────────────────
// O que a pessoa respondeu nos formulários do Meta, normalizado: as três
// campanhas perguntam a mesma coisa com nomes diferentes ("qual sua renda
// familiar?", "qual é a renda familiar bruta?"), e sem normalizar o perfil
// nunca acumularia. Montado pela RPC `lead_profile`.

/** Campo canônico — o mesmo dado, venha do formulário que vier. */
export type LeadProfileField =
  | 'objetivo' | 'renda' | 'entrada' | 'fgts' | 'prazo' | 'tipologia'
  | 'capacidade' | 'interesse_visita'
  /**
   * Preferências MÚLTIPLAS de busca, sempre preenchíveis pelo corretor.
   * Nenhum formulário pergunta região, e o Porto Velas nem pergunta tipologia —
   * mas todo lead tem essas duas informações. São o que cruza o perfil com os
   * lançamentos. Guardadas como { values: string[], labels: string[] }.
   */
  | 'regioes' | 'tipologias'
  /** Idade do comprador mais velho (24/11/2026): define o prazo do financiamento. */
  | 'idade'

export interface LeadProfileValue {
  /** Valor canônico: 'morar' | 'investir' | 'sim' | 'imediato' | '2'… */
  value?: string
  /** Texto que a pessoa marcou, como ela viu no formulário. */
  label?: string
  /** Faixa em reais — só em renda e entrada. `max` nulo = aberta para cima. */
  min?: number
  max?: number
  /** Urgência de 1 (só pesquisando) a 4 (imediato) — só em prazo. */
  rank?: number
  /** "Ainda preciso me planejar": ausência de plano, NÃO ausência de dinheiro. */
  unplanned?: boolean
  /**
   * De onde veio o valor. 'formulario' é o que a pessoa declarou no Meta;
   * 'corretor' é o que foi apurado na conversa e sobrepõe o declarado —
   * o original continua no histórico, nunca é apagado.
   */
  source?: 'formulario' | 'corretor'
  question?: string
  formName?: string
  at?: string
}

export interface LeadFormAnswer {
  question: string
  field: LeadProfileField | null
  raw: string
  norm: LeadProfileValue | null
}

export interface LeadFormSubmission {
  eventId: string
  formId?: string
  formName: string
  product?: string
  at: string
  answers: LeadFormAnswer[]
}

/** Lista interna em que o telefone do lead já aparecia. */
export interface LeadKnownList {
  listId: string
  name: string
  profile?: { region?: string; bedrooms?: number; type?: string; valueMin?: number; valueMax?: number; source?: string }
  at: string
}

export interface LeadProfile {
  leadId: string
  phone: string
  /** Por campo, vale a resposta mais recente — campo a campo, não o último formulário inteiro. */
  profile: Partial<Record<LeadProfileField, LeadProfileValue>>
  forms: LeadFormSubmission[]
  lists: LeadKnownList[]
  /** O que ainda falta perguntar. FGTS só entra quando o produto é associativo. */
  missing: LeadProfileField[]
  formCount: number
  /** Já aparecia na base interna antes de virar lead do Meta. */
  isKnown: boolean
}

// ─── Lançamentos ─────────────────────────────────────────────────────────────
// Um lançamento não é uma unidade — é o empreendimento inteiro, com a régua
// comercial que decide para quem ele serve. `Property` continua sendo a
// unidade pronta; aqui mora a condição que qualifica lead.

export type DevelopmentStatus = 'lancamento' | 'em_obra' | 'pronto'

/**
 * Regime da obra — o campo que liga ou desliga o FGTS na qualificação.
 * Em associativo o saldo compõe e a pergunta importa; em pós-chaves o FGTS só
 * aparece no financiamento lá na frente, e cobrar isso do lead é ruído.
 */
export type DevelopmentRegime = 'associativo' | 'pos_chaves'

/**
 * Fluxo de pagamento.
 *
 * As construtoras montam a tabela em PERCENTUAL do valor da unidade ("10% de
 * entrada, 16x somando 10%, 10% de reforço, 70% financiado"), e o mesmo fluxo
 * vale para a unidade de R$ 595 mil e para a de R$ 729 mil. Guardar só o valor
 * fixo obrigaria a cadastrar um fluxo por unidade.
 *
 * Por isso os dois convivem: o percentual gera o valor, e o valor pode ser
 * sobrescrito — negociação real quase nunca fecha no número redondo da tabela.
 * Valor preenchido à mão manda sobre o percentual.
 */
export interface PaymentPlan {
  name: string
  /**
   * Entrada. `Pct` é o TOTAL; `downPayments` é em quantas parcelas ela cai
   * (1 = à vista) e `downPayment` é o valor de CADA uma.
   *
   * Não é detalhe: no Saint Malo a entrada de R$ 70.386 vem em 4× R$ 17.596.
   * Quem tem R$ 20 mil no bolso consegue começar, embora o total esteja bem
   * acima disso. Guardar só o total esconderia esse produto de quem cabe nele.
   */
  downPaymentPct?: number
  downPayments?: number
  downPayment?: number
  /** Parcelas até a entrega: o percentual é o TOTAL das `months` parcelas. */
  installmentsPct?: number
  installment?: number   // valor de cada parcela
  months?: number
  /**
   * Reforço (balão). `Pct` é o TOTAL da série, `reinforcements` é quantos são
   * e `reinforcement` é o valor de CADA um — mesma lógica das mensais.
   *
   * `reinforcementPeriod` NÃO é detalhe: 9 reforços semestrais cabem em 4 anos
   * e meio, os mesmos 9 anuais se espalham por 9. Muda o esforço mensal
   * equivalente do comprador e, portanto, a renda necessária. Sem o campo, a
   * informação vivia solta na observação e nenhuma conta conseguia usá-la.
   * `undefined` = a tabela não informou; não presumir.
   */
  reinforcementPct?: number
  reinforcements?: number
  reinforcement?: number
  reinforcementPeriod?: 'mensal' | 'bimestral' | 'trimestral' | 'semestral' | 'anual'
  /** Saldo financiado na entrega. */
  financingPct?: number
  financing?: number
  notes?: string
}

/**
 * Resolve um fluxo para um preço: aplica os percentuais e deixa passar o que
 * foi digitado à mão. Valor explícito sempre vence o percentual.
 */
export function resolvePaymentPlan(plan: PaymentPlan, price?: number): PaymentPlan {
  if (price == null) return plan
  const pct = (p?: number) => (p == null ? undefined : (price * p) / 100)
  const totalParcelas = pct(plan.installmentsPct)
  const totalReforcos = pct(plan.reinforcementPct)
  return {
    ...plan,
    downPayment: plan.downPayment ??
      (pct(plan.downPaymentPct) != null
        ? pct(plan.downPaymentPct)! / (plan.downPayments ?? 1)
        : undefined),
    financing:   plan.financing   ?? pct(plan.financingPct),
    installment: plan.installment ??
      (totalParcelas != null && plan.months ? totalParcelas / plan.months : undefined),
    reinforcement: plan.reinforcement ??
      (totalReforcos != null ? totalReforcos / (plan.reinforcements ?? 1) : undefined),
  }
}

/** Meses entre um reforço e o seguinte. */
export const REINFORCEMENT_MONTHS: Record<NonNullable<PaymentPlan['reinforcementPeriod']>, number> = {
  mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12,
}

/**
 * Esforço mensal equivalente até a entrega: a mensal somada ao reforço diluído
 * no intervalo dele. É o número que se compara com a renda — quem paga
 * R$ 2.199 por mês e R$ 7.781 a cada semestre desembolsa, na média, R$ 3.496.
 * Sem diluir o reforço, a parcela parece 36% menor do que é.
 */
export function monthlyEffort(plan: PaymentPlan): number | null {
  const mensal = plan.installment ?? 0
  if (!plan.reinforcement || !plan.reinforcementPeriod) {
    return mensal || null
  }
  return mensal + plan.reinforcement / REINFORCEMENT_MONTHS[plan.reinforcementPeriod]
}

/** Soma dos percentuais — deve fechar em 100%, senão falta ou sobra parcela. */
export function paymentPlanTotalPct(plan: PaymentPlan): number | null {
  const partes = [plan.downPaymentPct, plan.installmentsPct, plan.reinforcementPct, plan.financingPct]
  if (partes.every(p => p == null)) return null
  return partes.reduce<number>((s, p) => s + (p ?? 0), 0)
}

export interface Development {
  id: string
  name: string
  builder?: string          // construtora
  region?: string           // bairro
  city: string
  status: DevelopmentStatus
  regime: DevelopmentRegime
  deliveryEstimate?: string // 'YYYY-MM'
  /** comissão bruta da Souza sobre o VGV, em % (5 nos lançamentos; pronto pode ser 6) */
  commissionPct: number
  // Faixa de valor das unidades
  valueMin?: number
  valueMax?: number
  // Régua de qualificação — entre min e ideal fica a zona de "Possível"
  incomeMin?: number
  incomeIdeal?: number
  downPaymentMin?: number
  downPaymentIdeal?: number
  fgtsComposes: boolean     // só significa algo quando regime === 'associativo'
  acceptsResident: boolean
  acceptsInvestor: boolean
  unitTypes: string[]       // tipologias: '1' | '2' | '3' | '4' dormitórios
  paymentPlans: PaymentPlan[]
  // Vigência — a qualificação usa a condição da data de entrada do lead
  validFrom: string
  validUntil?: string
  /** Snapshots da régua anterior a cada edição — auditoria da condição. */
  conditionHistory?: unknown[]
  /** Formulários do Meta que trazem lead para este produto. */
  metaFormIds: string[]
  /** Régua conferida por gente. Nada classifica lead enquanto for false. */
  confirmed: boolean
  active: boolean
  notes?: string
  thumbnail?: string
  createdById?: string
  createdAt: string
  updatedAt: string
}

export const DEVELOPMENT_STATUS_LABEL: Record<DevelopmentStatus, string> = {
  lancamento: 'Lançamento',
  em_obra:    'Em obra',
  pronto:     'Pronto',
}

export const DEVELOPMENT_REGIME_LABEL: Record<DevelopmentRegime, string> = {
  associativo: 'Associativo',
  pos_chaves:  'Pós-chaves',
}

export type SaleType = 'off_plan' | 'ready'

export interface Sale {
  id: string
  clientId: string
  propertyId?: string
  propertyName: string
  /** o lançamento da carteira que foi vendido (migração 113); fora da carteira, vazio */
  developmentId?: string
  developmentUnitId?: string
  date: string
  value: number
  type: SaleType
  notes?: string
  // Comissão
  commissionPct?:   number   // % da venda (ex: 5 = 5%)
  commissionFixed?: number   // valor fixo (alternativa ao %)
  brokerPct?:       number   // % do corretor (default 40)
  brokerId?:        string | null
  createdAt: string
}

/** Calcula comissão total e comissão do corretor a partir de uma venda */
export function calcSaleCommissions(s: Sale) {
  const total  = s.commissionFixed ?? (s.value * (s.commissionPct ?? 0) / 100)
  const broker = total * ((s.brokerPct ?? 40) / 100)
  return { totalCommission: total, brokerCommission: broker }
}

// ─── Campanhas de Prospecção Ativa ───────────────────────────────────────────

export type FunnelStage    = 'new' | 'sent' | 'attended' | 'scheduled' | 'presentation' | 'proposal' | 'sale'
export type LeadSituation  =
  | 'no_interest'
  | 'stop_messages'
  | 'invalid_contact' // Contato inválido (unifica: número inexistente, sem WhatsApp, telefone inválido)

/** Situações que indicam telefone inutilizável e devolvem 1 crédito de disparo */
export const INVALID_PHONE_SITUATIONS = new Set<LeadSituation>([
  'invalid_contact',
])
export type CampaignStatus = 'active' | 'paused' | 'finished'

export interface Campaign {
  id: string
  name: string
  message: string         // mensagem principal (template 1)
  messages?: string[]     // templates adicionais (2, 3, …) — armazenados como JSONB no banco
  status: CampaignStatus
  averageTicket?: number                               // ticket médio do produto (R$)
  conversionRates?: Partial<Record<FunnelStage, number>> // % de conversão por etapa (0-100)
  brokerId?:        string | null
  createdAt: string
  updatedAt: string
}

export interface CampaignLead {
  id: string
  campaignId: string
  name: string
  phone: string
  email?: string
  extra?: string        // colunas opcionais do XLSX
  funnelStage: FunnelStage
  situation?: LeadSituation
  notes?: string
  firstContactAt?: string
  lastMessage?: string
  messageIndex?: number   // índice do template usado (0 = Mensagem 1, 1 = Mensagem 2, …)
  proposalValue?: number
  propertyId?: string
  stageUpdatedAt?: string  // quando a etapa foi alterada pela última vez
  transferredAt?: string          // quando foi migrado para o funil principal
  transferredToLeadId?: string    // ID do lead criado no funil principal
  brokerId?: string
  // Rastreabilidade de disparos
  lastSentById?:   string
  lastSentByName?: string
  lastSentAt?:     string
  // Delegação
  assignedToId?:   string
  assignedToName?: string
  // Contador de disparos (incrementado a cada disparo nesta campanha)
  dispatchCount?: number
  createdAt: string
  updatedAt: string
}

export type CampaignParticipantRole = 'owner' | 'collaborator'

export interface CampaignParticipant {
  id:         string
  campaignId: string
  brokerId:   string
  role:       CampaignParticipantRole
  addedAt:    string
}

export type CampaignActivityType = 'dispatch' | 'stage_change' | 'transfer' | 'assignment' | 'parecer'

export interface CampaignActivity {
  id:          string
  campaignId:  string
  leadId?:     string
  leadName?:   string
  brokerId?:   string
  brokerName?: string
  actionType:  CampaignActivityType
  metadata?:   Record<string, unknown>
  createdAt:   string
}

// ─── Produtividade Diária ────────────────────────────────────────────────────

export interface DailyLog {
  id: string
  date: string            // YYYY-MM-DD
  newLeads: number        // target: 5/dia
  ownerCalls: number      // target: 5/dia
  funnelFollowup: boolean // followup do funil de WhatsApp
  notes?: string
  closed: boolean
  closedAt?: string
  createdAt: string
  updatedAt: string
}

/** Quantas vezes o corretor tenta falar com o lead no followup antes de a cadência acabar. */
export const MAX_TENTATIVAS_FOLLOWUP = 10

export const DAILY_TARGETS = {
  newLeads:   5,
  ownerCalls: 5,
} as const

// ─── Metas ───────────────────────────────────────────────────────────────────

export type GoalCategory = 'acionamento' | 'visita' | 'proposta' | 'venda'
export type GoalPeriod   = 'weekly' | 'monthly'

export interface Goal {
  id: string
  name: string
  category: GoalCategory
  target: number        // quantidade alvo por período
  period: GoalPeriod
  active: boolean
  /** Dono da meta. Na Visão Global as metas de todos chegam juntas e é este
      campo que diz de quem é cada uma — sem ele a tela virava uma parede de
      cards idênticos. */
  brokerId?: string
  createdAt: string
  updatedAt: string
}

// ─── Leads ───────────────────────────────────────────────────────────────────

// 'campanha' = Prospecção · Disparo. O slug ficou por causa do histórico: são
// centenas de leads gravados com ele. Só o rótulo mudou.
export type LeadOrigin       = 'felicita' | 'meta_ads' | 'portal' | 'offline' | 'campanha'
                             | 'indicacao' | 'prospeccao_ligacao' | 'site'
/** 1º contato com o lead (migração 114): por onde foi, o que aconteceu e — só na ligação atendida — o potencial. */
export type CanalPrimeiroContato = 'ligacao' | 'whatsapp'
export type ResultadoPrimeiroContato = 'atendeu' | 'nao_atendeu' | 'mensagem_texto' | 'mensagem_audio' | 'numero_invalido'
export type PotencialLead = 'potencial' | 'sem_potencial' | 'curioso'

export type LeadFunnelStage  = 'lead' | 'followup' | 'atendimento' | 'visita' | 'proposta' | 'venda'
export type LeadDiscardReason = string
export type LeadInteractionType  = 'ligacao' | 'whatsapp' | 'email' | 'visita' | 'reuniao' | 'nota' | 'stage_change' | 'discard' | 'tarefa'
export type LeadInteractionOutcome = 'interessado' | 'nao_interessado' | 'agendado' | 'sem_resposta' | 'proposta_enviada' | 'fechado' | 'reagendado'

export interface LeadInteraction {
  id:           string
  leadId:       string
  type:         LeadInteractionType
  description?: string
  outcome?:     LeadInteractionOutcome
  interactedAt: string
  createdAt:    string
  brokerId?:    string          // quem realizou a interação
  fromStage?:   LeadFunnelStage // preenchido em stage_change: etapa de origem
  toStage?:     LeadFunnelStage // preenchido em stage_change: etapa de destino
}

export interface Lead {
  id: string
  name: string
  phone: string
  email?: string
  origin: LeadOrigin
  funnelStage: LeadFunnelStage
  followupStep: number        // 1..MAX_TENTATIVAS_FOLLOWUP quando funnelStage === 'followup'; 0 = não iniciado
  discardReason?: LeadDiscardReason
  discardedAt?: string
  propertyId?: string
  propertyName?: string       // nome livre quando imóvel não está cadastrado
  averageTicket?: number      // preenchido automaticamente pelo imóvel ou manualmente
  /**
   * Produto da carteira de lançamentos (migração 108). Com tipologia, o banco
   * mantém `averageTicket` = preço da tabela vigente enquanto o lead está em
   * aberto, e `propertyName` = nome do lançamento. Em Proposta/Venda congela.
   */
  developmentId?: string
  developmentUnitId?: string
  contactId?: string          // preenchido ao converter lead em contato
  convertedAt?: string
  visitaTaskId?: string       // ID da tarefa de visita criada automaticamente
  flagged?: boolean           // prioridade máxima — destaca o card no funil
  notes?: string
  // Permuta
  permutaType?: 'imovel' | 'carro'
  permutaPropertyRegion?: string
  permutaPropertyValue?: number
  permutaCarModel?: string
  permutaCarValue?: number
  // Radar de Interesse
  radarPropertyType?: string
  radarRegion?: string
  radarValueMin?: number
  radarValueMax?: number
  radarAreaMin?: number
  radarBedrooms?: number
  kanbanOrder?: number      // float para ordenação manual dentro da coluna (maior = primeiro)
  stageChangedAt?: string   // quando entrou na etapa atual — base para tempo em etapa
  // Encerramento de venda ganha — tira o lead do funil ativo e vira faturamento
  closedAt?: string         // quando a venda foi concluída (lead ganho encerrado)
  wonValue?: number         // valor real do negócio fechado
  saleId?: string           // registro criado em sales ao concluir
  firstContactAt?: string   // quando o 1º contato WhatsApp foi registrado (gerenciado por trigger)
  lastContactAt?: string    // último contato registrado — whatsapp, ligação ou tarefa concluída (trigger, migração 074)
  slaDueAt?: string         // prazo SLA de 1º contato Meta Ads (gerenciado pelo banco)
  // Reentrada — a pessoa preencheu o formulário do Meta de novo. Tudo gerenciado
  // pelo banco (process_meta_lead); a tela lê, nunca escreve.
  reentryAt?: string        // quando voltou a se cadastrar
  reentryCount?: number     // quantas vezes voltou
  reentrySeenAt?: string    // quando o corretor viu; menor que reentryAt = destaque aceso
  returningFromLeadId?: string // lead ganho anterior — cliente que já comprou e voltou
  // Qualificação — gravada só pelo banco (set_lead_qualified); a tela lê.
  qualifiedAt?: string      // quando foi marcado como qualificado
  qualifiedBy?: string      // quem qualificou (profiles.id)
  // Resultado do 1º contato (migração 114) — gravado só pela RPC
  // registrar_primeiro_contato, uma vez por lead; a tela lê.
  firstContactChannel?: CanalPrimeiroContato
  firstContactResult?: ResultadoPrimeiroContato
  firstContactPotential?: PotencialLead
  firstContactResultAt?: string
  /** Quantos fluxos de pagamento guardados (não arquivados) o lead tem — mantido pelo banco (gatilho, migração 097). */
  fluxosCount?: number
  brokerId?:      string | null
  createdAt: string
  updatedAt: string
}

// ─── Roteamento de leads Meta por campanha (formulário → corretores) ─────────

export interface MetaFormRouting {
  formId:    string
  formName?: string       // nome do formulário = nome do projeto (Rogga, etc.)
  brokerIds: string[]     // corretores que recebem; vazio = rodízio global
  active:    boolean
  leadCount: number       // quantos leads esse formulário já recebeu
  productName?:   string  // produto que o formulário representa → vira property_name do lead
  productTicket?: number  // ticket do produto → vira average_ticket do lead (previsão de VGL)
  /** tipologia da carteira (migração 108): o lead nasce ligado a ela e o VGV vem da tabela */
  developmentUnitId?: string
  updatedAt: string
}

// ─── Rodízio por SLA (lead_sla_config, linha única) ──────────────────────────

/** Janela de um dia da semana. Horários "HH:MM", fuso de São Paulo. */
export interface SlaDia {
  on:    boolean
  start: string
  end:   string
}

export interface LeadSlaConfig {
  enabled:    boolean    // transferência automática ligada
  minutes:    number     // prazo do 1º contato, contado só dentro da agenda
  schedule:   SlaDia[]   // 7 posições, índice = dia da semana (0 = domingo)
  enabledAt?: string     // quando foi ligado — prazos vencidos antes não transferem
  updatedAt:  string
}

// ─── Pausa no recebimento de leads (migração 089) ────────────────────────────

export type LeadPausePreset = '30min' | '1h' | '2h' | '3h' | 'dia'

/** Pausa em vigor: enquanto `untilAt` não chega, nenhum rodízio entrega lead ao corretor. */
export interface LeadPause {
  id:        string
  brokerId:  string
  preset:    LeadPausePreset
  startedAt: string
  untilAt:   string
}

// ─── Configuração de leads (motivos de descarte + origens) ───────────────────

export type LeadConfigType = 'discard_reason' | 'origin'

export interface LeadConfigEntry {
  id: string
  type: LeadConfigType
  slug: string        // valor salvo no banco (ex: 'sem_condicao')
  label: string       // label exibido na UI
  emoji?: string
  color?: string      // classe Tailwind (ex: 'text-rose-400')
  displayOrder: number
  active: boolean
  createdAt: string
  updatedAt: string
}

// ─── Histórico semanal ────────────────────────────────────────────────────────

export interface WeekSnapshotEntry {
  goalId:   string
  goalName: string
  category: GoalCategory
  target:   number
  achieved: number
}

export interface WeekSnapshot {
  id:        string   // weekStart (YYYY-MM-DD) — PK
  weekStart: string   // Domingo YYYY-MM-DD (início da semana)
  weekEnd:   string   // Sábado YYYY-MM-DD (fim da semana)
  entries:   WeekSnapshotEntry[]
  score:     number   // 0–100
  savedAt:   string
}

// ─── Base de Leads ────────────────────────────────────────────────────────────

export type LeadListStatus = 'active' | 'archived'

export interface LeadList {
  id:             string
  name:           string
  description?:   string
  productProfile?: BaseLeadProfile
  totalCount:     number
  status:         LeadListStatus
  brokerId?:      string
  createdAt:      string
  updatedAt:      string
}

export interface LeadListMember {
  id:          string
  listId:      string
  contactId:   string
  importedAt:  string
  importBatch?: string
  rawPhone?:   string
}

export interface CampaignList {
  id:         string
  campaignId: string
  listId:     string
  addedAt:    string
}

export interface LeadCampaignDispatch {
  id:           string
  contactId:    string
  campaignId:   string
  listId?:      string
  brokerId?:    string
  dispatchedAt: string
  messageIndex?: number
  channel:      string
  notes?:       string
  warmupScore:  number
}

// ─── Prospecção Ativa · Ligação WhatsApp ──────────────────────────────────────
//
// Módulo irmão do Disparo, com tabelas próprias (call_*). A FILA é o estado
// (call_queue) e o LOG é o histórico (call_logs) — um registro por clique em
// "Ligar pelo WhatsApp".

export type CallCampaignStatus = 'active' | 'paused' | 'finished'

/** Estados da fila. 'transferido' e 'encerrado' saem da rotação. */
export type CallQueueStatus =
  | 'fila'              // nunca ligado
  | 'tentativa'         // ligou e não falou — volta pela cadência
  | 'retorno_agendado'  // pediu para ligar depois
  | 'interessado'       // falou e quer saber mais → pronto para o funil
  | 'transferido'       // virou lead no funil principal
  | 'encerrado'         // sem interesse / não perturbe / inválido / não localizado

/**
 * Desfechos de uma ligação.
 *
 * 'discou' é o estado inicial: nasce no clique de "Ligar pelo WhatsApp" e
 * significa "o corretor abriu a conversa". Não existe URL que inicie chamada de
 * WhatsApp, então este é o único evento que o sistema observa sozinho — todos
 * os outros desfechos são declarados por quem ligou.
 */
/**
 * Desfecho de uma TENTATIVA de ligação — nunca "ligação feita". O sistema não
 * observa a chamada, só o clique (ver migração 072).
 *
 * Os valores se organizam em três grupos, definidos em `ligacoes/config.ts`:
 * falou com a pessoa, não conversou, e não foi possível ligar. O terceiro
 * grupo não conta para a meta do dia.
 */
export type CallOutcome =
  | 'discou'              // tentativa registrada, desfecho ainda não dito
  // ── falou com a pessoa
  | 'interessado'
  | 'pediu_retorno'
  | 'sem_interesse'
  | 'nao_perturbe'
  // ── não conversou
  | 'nao_atendeu'
  | 'caixa_postal'
  | 'atendeu_desligou'
  // ── não foi possível ligar (fora da meta)
  | 'numero_invalido'
  | 'sem_whatsapp'
  | 'telefone_desligado'

export interface CallCampaign {
  id:             string
  name:           string
  description?:   string
  status:         CallCampaignStatus
  ownerBrokerId?: string
  averageTicket?: number
  productName?:   string
  /**
   * Tipologia da carteira (migração 110). Com ela, o banco grava o nome do
   * lançamento e o preço da tabela em productName/averageTicket, e o lead
   * transferido para o funil entra ligado à tipologia.
   */
  developmentUnitId?: string
  /** horas de espera até a próxima tentativa, por número da tentativa */
  retryHours:     number[]
  maxAttempts:    number
  /** minutos que o lead fica reservado para quem o puxou da fila */
  claimMinutes:   number
  createdAt:      string
  updatedAt:      string
}

/** Uma ligação registrada — item do histórico do contato. */
export interface CallLogEntry {
  id:          string
  calledAt:    string
  outcome:     CallOutcome
  attempt:     number
  notes?:      string
  brokerId?:   string
  brokerName?: string
}

/** O lead que o discador entregou, já reservado para o corretor. */
export interface CallQueueLead {
  id:            string
  campaignId:    string
  contactId:     string
  listId?:       string
  name:          string
  phone:         string
  status:        CallQueueStatus
  attemptCount:  number
  nextAttemptAt?: string
  lastCallAt?:   string
  lastOutcome?:  CallOutcome
  notes?:        string
  claimedUntil?: string
  lastTouchAt?:  string
  perfil?:       BaseLeadProfile
  /** o lead do funil por trás do contato (migração 118) — null se nunca entrou */
  lead?:         CallLeadContexto | null
  historico:     CallLogEntry[]
}

/** Uma resposta do formulário, já na leitura da régua (`lead_declared`). */
export interface CallLeadPerfilItem {
  campo:    'renda' | 'entrada' | 'objetivo' | 'prazo' | 'fgts' | 'tipologia'
  valor:    string
  min?:     number | null
  max?:     number | null
  semPlano: boolean
}

/** Um corretor que já falou com o contato: toques somados de todas as passagens. */
export interface CallLeadFalou {
  id:     string
  nome:   string
  toques: number
  ultimo: string
}

/**
 * Quem é o contato da fila no funil — o que o corretor precisa saber ANTES
 * de ligar (migração 118). Vem do banco já escolhido: o lead em aberto, senão
 * o descarte mais recente, senão a venda. Chega mesmo quando o lead é de
 * outro corretor, porque a RPC da fila já checou a campanha.
 */
export interface CallLeadContexto {
  leadId:         string
  situacao:       'aberto' | 'descartado' | 'ganho'
  etapa:          LeadFunnelStage
  motivo?:        string | null
  motivoLabel?:   string | null
  descartadoEm?:  string | null
  /** quem clicou em descartar — nem sempre o dono do lead (119) */
  descartadoPorId?: string | null
  descartadoPor?:   string | null
  /** com quem da equipe já falou, o mais recente primeiro (119) */
  falaram:        CallLeadFalou[]
  corretorId?:    string | null
  corretor?:      string | null
  produto?:       string | null
  entrouEm:       string
  ultimoContato?: string | null
  /** quantos leads o telefone já teve no funil */
  leads:          number
  perfil:         CallLeadPerfilItem[]
}

/** Cartão do kanban — versão enxuta, sem histórico. */
export interface CallBoardCard {
  id:             string
  contactId:      string
  name:           string
  phone:          string
  status:         CallQueueStatus
  attemptCount:   number
  nextAttemptAt?: string
  lastCallAt?:    string
  lastOutcome?:   CallOutcome
  closeReason?:   string
  notes?:         string
  claimedBy?:     string
  claimedUntil?:  string
  transferredToLeadId?: string
  /** só vem no quadro, para quem participa da campanha (migração 118) */
  lead?:          CallLeadContexto | null
}

export interface CallBoard {
  contagem: Partial<Record<CallQueueStatus, number>>
  total:    number
  cartoes:  CallBoardCard[]
}

/**
 * Desempenho por corretor — a régua da prospecção por ligação.
 *
 * `tentativas` conta cliques; é esforço bruto. `validas` tira o que nem chegou
 * a ser ligação (número inválido, sem WhatsApp, telefone desligado) e é o
 * denominador honesto de toda taxa. `alcancou` inclui quem atendeu e desligou;
 * `falou` exige conversa. `baseRuim` é problema de quem monta a lista, não de
 * quem liga — por isso aparece separado, e não escondido numa média.
 * `semDesfecho` expõe quem tenta e não registra: sem esse número, todas as
 * taxas seriam médias sobre uma amostra encolhida em silêncio.
 */
export interface CallBrokerPerformance {
  brokerId:     string
  nome?:        string
  tentativas:   number
  validas:      number
  contatos:     number
  alcancou:     number
  falou:        number
  interessados: number
  baseRuim:     number
  semDesfecho:  number
  hoje:         number
  transferidos: number
  vendas:       number
  vgl:          number
}

/** Retrato dos três grupos de desfecho no período. */
export interface CallOutcomeGroups {
  falou:        number
  naoConversou: number
  baseRuim:     number
  semDesfecho:  number
}

export interface CallPerformance {
  desde:      string
  corretores: CallBrokerPerformance[]
  grupos:     CallOutcomeGroups
  porHora:    Array<{ hora: number; tentativas: number; produtivas: number }>
  porDia:     Array<{ dia: string; tentativas: number }>
}

export interface CallCampaignParticipant {
  id:         string
  campaignId: string
  brokerId:   string
  role:       'owner' | 'collaborator'
  addedAt:    string
}

// ─── Eventos de Contato (histórico persistente) ───────────────────────────────

export type ContactEventType =
  | 'added_to_list'
  | 'added_to_campaign'
  | 'dispatch_sent'
  | 'entered_funnel'
  | 'funnel_stage_change'
  | 'sale'
  | 'import_skipped'

export interface ContactEvent {
  id:         string
  contactId:  string
  eventType:  ContactEventType
  title:      string
  metadata?:  Record<string, unknown>
  brokerId?:  string
  createdAt:  string
}

// ─── Notificações ─────────────────────────────────────────────────────────────

export type NotificationType =
  | 'task_assigned'
  | 'lead_assigned'
  | 'lead_recaptured'
  | 'lead_reentry'            // lead que já estava no funil preencheu o formulário de novo
  | 'lead_returning_client'   // cliente que já comprou voltou a se cadastrar
  | 'lead_sla_exhausted'      // admin: lead girou 20x no rodízio do SLA sem 1º contato (migração 076)
  | 'lead_all_paused'         // admin: lead chegou com todos os corretores em pausa (migração 089)
  | 'lead_intake_paused'      // admin: um corretor pausou o recebimento de leads (migração 090)
  | 'lead_new_admin'          // admin: entrou um lead novo no sistema, de qualquer origem (migração 092)
  | 'broker_login'            // admin: corretor entrou no sistema pela primeira vez no dia (migração 099)
  | 'broker_late'             // admin: corretores que não entraram até 30 min após o início do expediente (migração 100)
  | 'broker_summary'          // admin: resumo do fim do dia, uma linha por corretor (migração 101)

export interface AppNotification {
  id: string
  userId: string
  type: NotificationType
  title: string
  body?: string        // ex: título da tarefa
  resourceId?: string  // ex: task UUID
  resourceType?: string // 'task'
  read: boolean
  createdAt: string
}

// ─── Tipologias e matching reverso ───────────────────────────────────────────

export interface DevelopmentUnit {
  id: string
  developmentId: string
  name: string
  bedrooms?: number
  suites?: number
  parking?: number
  areaSqm?: number
  price?: number
  priceMin?: number
  priceMax?: number
  /** Régua própria. Ausente = herda a do empreendimento. */
  incomeMin?: number
  incomeIdeal?: number
  downPaymentMin?: number
  downPaymentIdeal?: number
  paymentPlans: PaymentPlan[]
  available: boolean
  unitsAvailable?: number
  notes?: string
  displayOrder: number
  createdAt: string
  updatedAt: string
}

/** A unidade concreta que o sistema sugere para um lead. */
export interface SuggestedUnit {
  unitId: string
  name: string
  bedrooms?: number
  price?: number
  areaSqm?: number
  fit: string
  reasons: { field: string; fit: string; text: string }[]
  /** Bate com a tipologia que a pessoa declarou preferir. */
  matchesPreference: boolean
}

export interface DevelopmentMatch {
  leadId: string
  name: string
  phone: string
  email?: string
  stage: string
  brokerId?: string
  discarded?: string
  fit: 'ideal' | 'possivel' | 'dificil' | 'sem_dados'
  unit?: SuggestedUnit
  renda?: string
  entrada?: string
  objetivo?: string
  urgencia?: number
  /** Já veio deste produto — não é descoberta, é o óbvio. */
  isOrigin: boolean
  createdAt: string
}

export interface DevelopmentMatches {
  developmentId: string
  total: number
  novos: number
  byFit: { ideal: number; possivel: number; dificil: number; sem_dados: number }
  leads: DevelopmentMatch[]
}

// ─── Eventos devolvidos ao Meta (API de Conversões para CRM) ─────────────────
export type MetaConversionStatus = 'pendente' | 'enviando' | 'enviado' | 'erro' | 'expirado' | 'cancelado'

export interface MetaConversionProblem {
  id: string
  lead_id: string | null
  lead_name: string | null
  event_name: string
  status: MetaConversionStatus
  event_time: string
  attempts: number
  http_status: number | null
  last_error: string | null
  fbtrace_id: string | null
  updated_at: string
}

export interface MetaConversionSummary {
  state: { last_run_at: string | null; last_run_note: string | null; test_mode: boolean } | null
  totals: Partial<Record<MetaConversionStatus, number>>
  retrying: number
  sent_by_event: Record<string, number>
  last_sent_at: string | null
  problems: MetaConversionProblem[]
}
