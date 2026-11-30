import { useEffect, useState, lazy, Suspense } from 'react'
import { Destaque } from '../../components/shared/Destaque'
import { FichaAgora } from '../../components/shared/Ficha'
import { useSearchParams } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2, Circle, Clock, Trash2, Pencil, User,
  Building2, AlertTriangle, CheckCheck, ListTodo, CalendarClock,
  Flame, TrendingUp, Home, FileText, Zap, ChevronDown, ChevronUp,
  BarChart2, UserCheck, CalendarDays, ChevronLeft, ChevronRight, Users, CheckSquare, Plus,} from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { TOM, Dica } from '../../components/shared/visual'
import type { Tom } from '../../components/shared/visual'
import { ListContainer } from '../../components/ui/ListContainer'
import { Button } from '../../components/ui/Button'
import { EstadoTela } from '../../components/shared/EstadoTela'
import { EsqueletoLinhas } from '../../components/shared/Esqueleto'
import { Abas } from '../../components/shared/Abas'
import { Modal } from '../../components/ui/Modal'
import { TaskForm } from './TaskForm'
// Aba com gráfico: o ECharts só baixa quando a aba abre, não junto com a tela.
const TaskHistoryView = lazy(() => import('./TaskHistoryView').then(m => ({ default: m.TaskHistoryView })))
import { useTasksStore } from '../../store/useTasksStore'
import { useContactsStore } from '../../store/useContactsStore'
import { usePropertiesStore } from '../../store/usePropertiesStore'
import { useAuthStore } from '../../store/useAuthStore'
import { Task, TaskPriority, TaskCategory, Contact, Property } from '../../types'
import { buildGoogleCalendarUrl } from '../../lib/googleCalendar'
import { localDateStr } from '../../lib/formatters'
import { ChecklistBadge } from '../../components/shared/ChecklistBadge'
import { avisarComDesfazer } from '../../lib/desfazer'
import { CorretorComFoto } from '../../components/shared/CorretorComFoto'

// ─── helpers ────────────────────────────────────────────────────────────────

const PRIORITY_DOT: Record<TaskPriority, string> = {
  high:   'bg-red-400',
  medium: 'bg-yellow-400',
  low:    'bg-slate-600',
}

const CATEGORY_CONFIG: Record<TaskCategory, { icon: typeof Home; color: string; label: string; motto: string }> = {
  visita:             { icon: Home,       color: 'text-info',    label: 'Visita',                motto: 'bora fechar negócio!'                },
  agenciamento:       { icon: Building2,  color: 'text-brand',  label: 'Agenciamento',          motto: 'hora de ampliar o portfólio!'        },
  proposta:           { icon: FileText,   color: 'text-amber-400',   label: 'Proposta',              motto: 'proposta enviada é venda garantida!'  },
  busca_imovel:       { icon: TrendingUp, color: 'text-brand-text',  label: 'Busca de Imóvel',       motto: 'encontre o imóvel certo para o lead!' },
  prospeccao_imoveis: { icon: TrendingUp, color: 'text-emerald-400', label: 'Prospecção de Imóveis', motto: 'novos imóveis no portfólio!'          },
  campanhas:          { icon: Zap,        color: 'text-brand-text',    label: 'Campanhas',             motto: 'marketing em ação!'                   },
  administrativo:     { icon: FileText,   color: 'text-t2',   label: 'Administrativo',        motto: 'mantendo a casa em ordem!'            },
  souza_financeiro:   { icon: Zap,        color: 'text-green-400',   label: 'Souza Financeiro',      motto: 'financeiro em dia!'                   },
  outro:              { icon: Zap,        color: 'text-t3',   label: 'Outro',                 motto: ''                                        },
}

function todayStr() { return localDateStr() }

function sortKey(t: Task): string {
  const d = t.dueDate ?? '9999-12-31'
  const h = t.dueTime ?? '23:59'
  return `${d}T${h}`
}

function formatDateLabel(date?: string, time?: string): { label: string; isToday: boolean; overdue: boolean } {
  if (!date) return { label: 'Sem data', isToday: false, overdue: false }
  const today = todayStr()
  const isToday  = date === today
  const overdue  = date < today
  const d = new Date(date + 'T00:00:00')
  const dayLabel = isToday ? 'Hoje' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  return { label: time ? `${dayLabel} às ${time}` : dayLabel, isToday, overdue }
}

// ─── SmartBanner ─────────────────────────────────────────────────────────────

// ─── TaskRow ─────────────────────────────────────────────────────────────────

interface TaskRowProps {
  task:         Task
  contacts:     ReturnType<typeof useContactsStore.getState>['contacts']
  properties:   ReturnType<typeof usePropertiesStore.getState>['properties']
  allProfiles:  { id: string; name: string }[]
  currentUserId?: string
  isLast:       boolean
  showCategory?: boolean
  onToggle:     () => void
  onEdit:       () => void
  onDelete:     () => void
  onCalendar:   () => void
}

function TaskRow({ task: t, contacts, properties, allProfiles, currentUserId, isLast, showCategory = true, onToggle, onEdit, onDelete, onCalendar }: TaskRowProps) {
  const navigate = useNavigate()
  const contact  = contacts.find(c => c.id === t.contactId)
  const property = properties.find(p => p.id === t.propertyId)
  const { label: dateLabel, isToday, overdue } = formatDateLabel(t.dueDate, t.dueTime)
  const isDone   = t.status === 'done'
  const CatIcon  = t.category ? CATEGORY_CONFIG[t.category].icon : null

  // Delegação
  const isAssignedToMe = t.assignedToId && t.assignedToId === currentUserId
  const isDelegatedByMe = t.assignedToId && t.brokerId === currentUserId
  const assignedToName = t.assignedToId ? (allProfiles.find(p => p.id === t.assignedToId)?.name ?? '') : ''
  const delegatedByName = t.brokerId && t.brokerId !== currentUserId ? (allProfiles.find(p => p.id === t.brokerId)?.name ?? '') : ''

  return (
    <div className={`lista-linha lista-linha-alta flex items-start gap-3 sm:gap-4 px-4 sm:px-5 py-4 transition-colors hover:bg-s3/50 group relative
      ${!isLast ? 'border-b border-line' : ''}
      ${isDone ? 'opacity-55' : ''}
      ${isToday && !isDone ? 'bg-indigo-500/3' : ''}
    `}>
      {/* Accent bar */}
      {isToday && !isDone && (
        <div className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-indigo-400" />
      )}
      {overdue && !isDone && (
        <div className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-red-400" />
      )}

      {/* Checkbox */}
      {/* 40 px de alvo no celular, o círculo continua de 20 */}
      <button onClick={onToggle} aria-label={isDone ? `Reabrir ${t.title}` : `Concluir ${t.title}`}
              className="-m-2.5 p-2.5 sm:m-0 sm:p-0 mt-0 sm:mt-0.5 flex-shrink-0 cursor-pointer transition-all hover:scale-110">
        {isDone
          ? <CheckCircle2 size={20} className="text-green-400" />
          : <Circle       size={20} className="text-t4 hover:text-brand transition-colors" />
        }
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <p className={`text-sm font-medium ${isDone ? 'line-through text-t3' : 'text-slate-100'}`}>
            {t.title}
          </p>
          <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${PRIORITY_DOT[t.priority]}`} />
          {isToday && !isDone && (
            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-500/25 text-brand-text border border-brand/30">
              HOJE
            </span>
          )}
          {overdue && !isDone && (
            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-red-500/20 text-red-400 border border-red-500/25">
              ATRASADA
            </span>
          )}
        </div>

        {t.description && (
          <p className="text-xs text-t3 mb-1.5 break-words sm:truncate">{t.description}</p>
        )}

        {/* Checklist progress */}
        {t.checklist && t.checklist.length > 0 && (
          <div className="mb-2">
            <ChecklistBadge checklist={t.checklist} />
          </div>
        )}

        <div className="flex items-center gap-3 flex-wrap">
          <span className={`flex items-center gap-1 text-xs
            ${overdue && !isDone ? 'font-bold text-error' : isToday && !isDone ? 'font-bold text-brand-text' : 'text-t3'}`}>
            <Clock size={11} strokeWidth={1.6} aria-hidden />
            {dateLabel}
          </span>

          {showCategory && CatIcon && (
            <span className="flex items-center gap-1 text-xs text-t4">
              <CatIcon size={11} strokeWidth={1.6} aria-hidden />
              {CATEGORY_CONFIG[t.category!].label}
            </span>
          )}

          {contact && (
            <button
              onClick={() => navigate('/contatos')}
              className="flex items-center gap-1 text-xs text-left text-t3 hover:text-brand-text hover:underline transition-colors cursor-pointer"
            >
              <User size={11} strokeWidth={1.6} aria-hidden /> {contact.name}
            </button>
          )}
          {property && (
            <button
              onClick={() => navigate('/imoveis')}
              className="flex items-center gap-1 text-xs text-left text-t3 hover:text-brand-text hover:underline transition-colors cursor-pointer"
            >
              <Building2 size={11} strokeWidth={1.6} aria-hidden /> {property.name}
            </button>
          )}

          {/* Delegação e compartilhamento vinham com borda e fundo próprios,
              no mesmo peso do prazo. São fatos de RESPONSABILIDADE — dizem
              quem, não o que fazer agora — então leem como texto. A linha
              chegava a oito elementos emoldurados; a única coisa que decide a
              ação aqui é o prazo, e é ele que fica com cor. */}
          {/* Foto ao lado do nome (22/11/2026): quem delegou / para quem foi, de relance */}
          {isAssignedToMe && delegatedByName && (
            <span className="flex items-center gap-1 text-xs text-t3 min-w-0">
              <UserCheck size={10} strokeWidth={1.6} aria-hidden /> de{' '}
              <CorretorComFoto id={t.brokerId} nome={delegatedByName} tamanho={24} />
            </span>
          )}
          {isDelegatedByMe && assignedToName && (
            <span className="flex items-center gap-1 text-xs text-t3 min-w-0">
              <UserCheck size={10} strokeWidth={1.6} aria-hidden /> para{' '}
              <CorretorComFoto id={t.assignedToId} nome={assignedToName} tamanho={24} />
            </span>
          )}

          {t.participants && t.participants.length > 0 && t.brokerId === currentUserId && (
            <span className="flex items-center gap-1 text-xs text-t3">
              <Users size={10} strokeWidth={1.6} aria-hidden /> compartilhada com {t.participants.length}
            </span>
          )}
          {t.participants?.includes(currentUserId ?? '') && t.brokerId !== currentUserId && (
            <span className="flex items-center gap-1 text-xs text-t3 min-w-0">
              <Users size={10} strokeWidth={1.6} aria-hidden /> de{' '}
              <CorretorComFoto id={t.brokerId} nome={allProfiles.find(p => p.id === t.brokerId)?.name ?? 'Criador'} tamanho={24} />
            </span>
          )}

          {isDone && t.completedAt && (
            <span className="flex items-center gap-1 text-xs text-t4">
              <CheckCircle2 size={10} strokeWidth={1.6} aria-hidden />
              concluída em {new Date(t.completedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
            </span>
          )}
        </div>

        {/* Celular (30/11/2026): sem mouse não existe "passar por cima" — as
            ações ficavam invisíveis e inalcançáveis, e ainda roubavam a largura
            do texto. Aqui elas descem para uma linha própria, com 40 px. */}
        <div className="sm:hidden mt-2.5 -ml-2 flex items-center gap-1">
          {t.dueDate && (
            <button onClick={onCalendar} className="h-10 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium text-t3 active:bg-s2" aria-label="Adicionar ao Google Agenda">
              <CalendarClock size={15} strokeWidth={1.8} aria-hidden /> Agenda
            </button>
          )}
          <button onClick={onEdit} className="h-10 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium text-t3 active:bg-s2" aria-label={`Editar ${t.title}`}>
            <Pencil size={15} strokeWidth={1.8} aria-hidden /> Editar
          </button>
          <button onClick={onDelete} className="h-10 w-10 ml-auto rounded-full inline-flex items-center justify-center text-t4 active:bg-error-bg active:text-error" aria-label={`Excluir ${t.title}`}>
            <Trash2 size={15} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
      </div>

      {/* Actions (computador: aparecem no hover) */}
      <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex-shrink-0">
        {t.dueDate && (
          <button onClick={onCalendar}
            className="p-2 rounded-lg hover:bg-indigo-500/10 text-t4 hover:text-brand transition-colors cursor-pointer"
            title="Google Agenda">
            <CalendarClock size={13} />
          </button>
        )}
        <button onClick={onEdit}
          className="p-2 rounded-lg hover:bg-s3/70 text-t4 hover:text-t2 transition-colors cursor-pointer">
          <Pencil size={13} />
        </button>
        <button onClick={onDelete}
          className="p-2 rounded-lg hover:bg-red-500/10 text-t4 hover:text-red-400 transition-colors cursor-pointer">
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  )
}

// ─── Section ─────────────────────────────────────────────────────────────────

function Section({
  title, icon, count, tom, tasks, contacts, properties, allProfiles, currentUserId,
  onToggle, onEdit, onDelete, onCalendar,
  collapsible = false, defaultOpen = true, showCategory = true,
}: {
  title: string; icon: React.ReactNode; count: number; tom: Tom
  tasks: Task[]; contacts: Contact[]; properties: Property[]
  allProfiles: { id: string; name: string }[]; currentUserId?: string
  onToggle: (id: string) => void; onEdit: (t: Task) => void
  onDelete: (t: Task) => void; onCalendar: (t: Task) => void
  collapsible?: boolean; defaultOpen?: boolean; showCategory?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  if (tasks.length === 0) return null

  return (
    <div className="mb-5">
      <button
        onClick={() => collapsible && setOpen(v => !v)}
        className={`flex items-center gap-2 mb-1 min-h-10 sm:min-h-0 sm:mb-3 ${collapsible ? 'cursor-pointer group' : 'cursor-default'}`}
      >
        <span className={`w-1 h-4 rounded-full ${TOM[tom].ponto}`} aria-hidden />
        <span className={`flex items-center gap-1.5 font-label text-[11px] font-bold uppercase
                          tracking-[0.14em] ${TOM[tom].texto}`}>
          {icon} {title}
        </span>
        <span className={`font-heading text-[15px] font-extrabold tabular-nums leading-none ${TOM[tom].texto}`}>
          {count}
        </span>
        {collapsible && (open
          ? <ChevronUp size={12} className="text-t4 group-hover:text-t3 ml-1" />
          : <ChevronDown size={12} className="text-t4 group-hover:text-t3 ml-1" />
        )}
      </button>

      {open && (
        <ListContainer>
          {tasks.map((t, i) => (
            <TaskRow
              key={t.id}
              task={t}
              contacts={contacts}
              properties={properties}
              allProfiles={allProfiles}
              currentUserId={currentUserId}
              isLast={i === tasks.length - 1}
              showCategory={showCategory}
              onToggle={() => onToggle(t.id)}
              onEdit={() => onEdit(t)}
              onDelete={() => onDelete(t)}
              onCalendar={() => onCalendar(t)}
            />
          ))}
        </ListContainer>
      )}
    </div>
  )
}

// ─── helpers de data ─────────────────────────────────────────────────────────

function offsetStr(days: number) {
  const d = new Date(); d.setDate(d.getDate() + days)
  return localDateStr(d)
}

// ─── CalendarView ─────────────────────────────────────────────────────────────

function CalendarView({
  tasks, onEdit,
}: {
  tasks: Task[]
  onEdit: (t: Task) => void
}) {
  const today = new Date()
  const [year,  setYear]  = useState(today.getFullYear())
  const [month, setMonth] = useState(today.getMonth())    // 0-indexed

  const firstDay  = new Date(year, month, 1)
  const lastDay   = new Date(year, month + 1, 0)
  const startDow  = firstDay.getDay()   // 0=Sun
  const totalDays = lastDay.getDate()

  // Grid: preenche com nulls antes do primeiro dia
  const cells: (number | null)[] = [
    ...Array(startDow).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => i + 1),
  ]
  // Completa até múltiplo de 7
  while (cells.length % 7 !== 0) cells.push(null)

  const todayStr2 = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  function dateStr(day: number) {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }

  function tasksForDay(day: number) {
    const ds = dateStr(day)
    return tasks
      .filter(t => t.dueDate === ds)
      .sort((a, b) => (a.dueTime ?? '23:59').localeCompare(b.dueTime ?? '23:59'))
  }

  const monthLabel = firstDay.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  const PRIORITY_PILL: Record<string, string> = {
    high:   'bg-red-500/20 text-red-300 border-red-500/30',
    medium: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    low:    'bg-slate-500/15 text-t3 border-slate-500/20',
  }

  const CAT_DOT: Record<string, string> = {
    visita:             'bg-info-bg',
    agenciamento:       'bg-brand',
    proposta:           'bg-amber-400',
    busca_imovel:       'bg-brand-tint',
    prospeccao_imoveis: 'bg-emerald-400',
    campanhas:          'bg-brand-tint',
    administrativo:     'bg-slate-400',
    souza_financeiro:   'bg-green-400',
    outro:              'bg-slate-500',
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Nav do mês */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => { if (month === 0) { setMonth(11); setYear(y => y - 1) } else setMonth(m => m - 1) }}
          className="p-2 rounded-xl bg-s2/60 border border-line text-t3 hover:text-t1 hover:border-line-strong transition-all"
        >
          <ChevronLeft size={16} />
        </button>
        <h2 className="text-sm font-semibold text-t1 capitalize">{monthLabel}</h2>
        <button
          onClick={() => { if (month === 11) { setMonth(0); setYear(y => y + 1) } else setMonth(m => m + 1) }}
          className="p-2 rounded-xl bg-s2/60 border border-line text-t3 hover:text-t1 hover:border-line-strong transition-all"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Grade */}
      <div className="rounded-2xl border border-line overflow-hidden">
        {/* Header dias da semana */}
        <div className="grid grid-cols-7 bg-s2/60 border-b border-line">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => (
            <div key={d} className="py-2 text-center font-label text-[11px] font-bold uppercase tracking-[0.14em] text-t4">{d}</div>
          ))}
        </div>

        {/* Células */}
        <div className="grid grid-cols-7">
          {cells.map((day, idx) => {
            const isToday  = day !== null && dateStr(day) === todayStr2
            const dayTasks = day !== null ? tasksForDay(day) : []
            const MAX_SHOWN = 3

            return (
              <div
                key={idx}
                className={`min-h-[90px] p-1.5 border-b border-r border-line last:border-r-0
                  ${day === null ? 'bg-s2/20' : 'bg-s2/40 hover:bg-s2/70 transition-colors'}
                  ${idx % 7 === 6 ? 'border-r-0' : ''}
                `}
              >
                {day !== null && (
                  <>
                    <div className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full mb-1
                      ${isToday ? 'bg-indigo-500 text-white' : 'text-t3'}`}>
                      {day}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {dayTasks.slice(0, MAX_SHOWN).map(t => (
                        <button
                          key={t.id}
                          onClick={() => onEdit(t)}
                          className={`w-full text-left flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium border truncate transition-all
                            ${t.status === 'done' ? 'opacity-40' : ''}
                            ${PRIORITY_PILL[t.priority]}`}
                          title={`${t.dueTime ? t.dueTime + ' — ' : ''}${t.title}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${t.category ? (CAT_DOT[t.category] ?? 'bg-slate-500') : 'bg-slate-500'}`} />
                          <span className="truncate">
                            {t.dueTime && <span className="opacity-70 mr-1">{t.dueTime}</span>}
                            {t.title}
                          </span>
                        </button>
                      ))}
                      {dayTasks.length > MAX_SHOWN && (
                        <p className="text-[11px] text-t4 pl-1.5">
                          +{dayTasks.length - MAX_SHOWN} mais
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Legenda de categorias */}
      <div className="flex flex-wrap gap-3 px-1">
        {Object.entries(CAT_DOT).slice(0, 6).map(([cat, dot]) => (
          <div key={cat} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${dot}`} />
            <span className="text-[11px] text-t3 capitalize">{cat.replace(/_/g, ' ')}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function TasksPage() {
  const { tasks: allTasks, load, remove, restaurar, toggleDone, loading, erro } = useTasksStore()
  const { contacts, loadByIds: loadContactsByIds }    = useContactsStore()
  const { properties, load: loadProperties }          = usePropertiesStore()
  const { isAdmin, viewAsBrokerId, profile, allProfiles } = useAuthStore()

  // Quando admin está no modo "ver como corretor", filtra tarefas do corretor:
  // criadas por ele OU delegadas para ele OU compartilhadas com ele
  const tasks = isAdmin && viewAsBrokerId
    ? allTasks.filter(t =>
        t.brokerId === viewAsBrokerId ||
        t.assignedToId === viewAsBrokerId ||
        t.participants?.includes(viewAsBrokerId)
      )
    : allTasks

  const [formOpen,     setFormOpen]     = useState(false)
  const [editing,      setEditing]      = useState<Task | undefined>()
  const [deleteTarget, setDeleteTarget] = useState<Task | undefined>()
  const [showDone,     setShowDone]     = useState(false)
  /** Recorte ativo da lista — null = tudo. */
  const [focus,        setFocus]        = useState<'overdue' | 'today' | 'upcoming' | null>(null)
  const [activeTab,    setActiveTab]    = useState<'tasks' | 'calendar' | 'history'>('tasks')

  useEffect(() => { load(); loadProperties() }, [load, loadProperties])

  // `/tarefas?nova=1` abre o formulário (busca ⌘K); `?foco=overdue|today|upcoming`
  // recorta a lista (Próxima melhor ação do Dashboard).
  const [searchParams, setSearchParams] = useSearchParams()
  useEffect(() => {
    const nova = searchParams.get('nova') === '1'
    const foco = searchParams.get('foco')
    if (!nova && !foco) return
    if (nova) { setEditing(undefined); setFormOpen(true) }
    if (foco === 'overdue' || foco === 'today' || foco === 'upcoming') {
      setActiveTab('tasks')
      setFocus(foco)
    }
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  // Só os contatos citados nesta tela — antes era o fetchAll de 12.543 linhas
  // (~7,7 MB) para exibir algumas dezenas de nomes.
  useEffect(() => {
    const ids = tasks.map(t => t.contactId).filter((id): id is string => !!id)
    if (ids.length > 0) loadContactsByIds(ids)
  }, [tasks]) // eslint-disable-line react-hooks/exhaustive-deps

  // Recarrega tarefas ao voltar para a aba/janela (sincroniza com iPhone ou outra sessão)
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [load])

  const today    = todayStr()
  const tomorrow = offsetStr(1)
  const in7days  = offsetStr(7)

  // Ordenação: priority high > medium > low, depois por horário
  const PRIORITY_W: Record<string, number> = { high: 0, medium: 1, low: 2 }
  function taskSort(a: Task, b: Task) {
    const pw = PRIORITY_W[a.priority] - PRIORITY_W[b.priority]
    if (pw !== 0) return pw
    return sortKey(a).localeCompare(sortKey(b))
  }

  const pending = tasks.filter(t => t.status === 'pending')

  // Blocos de tempo
  const overdue  = pending.filter(t => t.dueDate && t.dueDate < today).sort(taskSort)
  const todayT   = pending.filter(t => t.dueDate === today).sort(taskSort)
  const tomorrowT= pending.filter(t => t.dueDate === tomorrow).sort(taskSort)
  const thisWeek = pending.filter(t => t.dueDate && t.dueDate > tomorrow && t.dueDate <= in7days).sort(taskSort)
  const later    = pending.filter(t => t.dueDate && t.dueDate > in7days).sort(taskSort)
  const noDate   = pending.filter(t => !t.dueDate).sort(taskSort)

  const doneList = tasks
    .filter(t => t.status === 'done')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))

  const pendingCount  = pending.length
  const doneCount     = doneList.length
  const overdueCount  = overdue.length
  const todayCount    = todayT.length
  const upcomingCount = tomorrowT.length + thisWeek.length + later.length

  const [excluindo, setExcluindo] = useState(false)
  async function handleDelete() {
    if (!deleteTarget) return
    const tarefa = deleteTarget
    setExcluindo(true)
    try {
      await remove(tarefa.id)
      setDeleteTarget(undefined)
      avisarComDesfazer('Tarefa excluída', () => restaurar(tarefa))
    } catch {
      // deleteOne já mostrou o erro; a tarefa continua na lista.
    } finally {
      setExcluindo(false)
    }
  }

  function openCalendar(t: Task) {
    if (!t.dueDate) return
    const contact  = contacts.find(c => c.id === t.contactId)
    const property = properties.find(p => p.id === t.propertyId)
    const parts: string[] = []
    if (t.description) parts.push(t.description)
    if (contact)  parts.push(`Lead: ${contact.name}`)
    if (property) parts.push(`Imóvel: ${property.name}`)
    const url = buildGoogleCalendarUrl({ title: t.title, description: parts.join('\n') || undefined, date: t.dueDate, time: t.dueTime })
    window.open(url, '_blank')
  }

  const isEmpty = tasks.length === 0

  const sharedProps = {
    contacts,
    properties,
    allProfiles,
    currentUserId: profile?.id,
    onToggle:   toggleDone,
    onEdit:     (t: Task) => { setEditing(t); setFormOpen(true) },
    onDelete:   setDeleteTarget,
    onCalendar: openCalendar,
  }

  // Blocos temporais a renderizar — o filtro de foco recorta quais aparecem.
  const FOCUS_BLOCKS: Record<string, string[]> = {
    overdue:  ['overdue'],
    today:    ['today'],
    upcoming: ['tomorrow', 'week', 'later', 'nodate'],
  }
  const allBlocks = [
    { key: 'overdue',  title: 'Atrasadas',    tasks: overdue,   icon: <AlertTriangle size={12} />, tom: 'risco'   as Tom, defaultOpen: true  },
    { key: 'today',    title: 'Hoje',         tasks: todayT,    icon: <Flame size={12} />,         tom: 'marca'   as Tom, defaultOpen: true  },
    { key: 'tomorrow', title: 'Amanhã',       tasks: tomorrowT, icon: <CalendarClock size={12} />, tom: 'atencao' as Tom, defaultOpen: true  },
    { key: 'week',     title: 'Esta semana',  tasks: thisWeek,  icon: <TrendingUp size={12} />,    tom: 'info'    as Tom, defaultOpen: true  },
    { key: 'later',    title: 'Próximos dias',tasks: later,     icon: <CheckCheck size={12} />,    tom: 'neutro'  as Tom, defaultOpen: false },
    { key: 'nodate',   title: 'Sem data',     tasks: noDate,    icon: <ListTodo size={12} />,      tom: 'neutro'  as Tom, defaultOpen: false },
  ]
  const timeBlocks = focus
    ? allBlocks.filter(b => FOCUS_BLOCKS[focus].includes(b.key))
    : allBlocks

  // O primeiro bloco que tem tarefa abre sempre. Com nada atrasado nem para
  // hoje, "Próximos dias" recolhido deixava 7 pendentes atrás de um chevron e
  // a tela vazia — parecia que não havia nada a fazer.
  const primeiroComTarefa = timeBlocks.find(b => b.tasks.length > 0)?.key

  // ── Trilho "seu dia" ─────────────────────────────────────────────────────
  const proximaDoDia = [...overdue, ...todayT, ...tomorrowT, ...thisWeek, ...later][0]
  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i))
    const chave = localDateStr(d)
    return {
      chave,
      hoje: i === 6,
      rotulo: d.toLocaleDateString('pt-BR', { weekday: 'narrow' }).toUpperCase(),
      n: doneList.filter(t => t.completedAt && localDateStr(new Date(t.completedAt)) === chave).length,
    }
  })
  const tetoSemana = Math.max(...semana.map(d => d.n), 1)
  const porTipo = Object.entries(
    pending.reduce<Record<string, number>>((acc, t) => {
      if (t.category) acc[t.category] = (acc[t.category] ?? 0) + 1
      return acc
    }, {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5) as Array<[TaskCategory, number]>
  const proxima = [...tomorrowT, ...thisWeek, ...later][0]
  const emDia = !isEmpty && overdueCount === 0 && todayCount === 0 && focus === null

  return (
    <PageLayout
      icon={CheckSquare}
      iconTom="info"
      title="Tarefas"
      subtitle={erro
        ? 'não foi possível ler as tarefas'
        : `${pendingCount} pendente${pendingCount !== 1 ? 's' : ''} · ${doneCount} concluída${doneCount !== 1 ? 's' : ''}`}
      ctaLabel="Nova Tarefa"
      onCta={() => { setEditing(undefined); setFormOpen(true) }}
      band={
        <Abas
          abas={[
            { value: 'tasks',    label: 'Tarefas',        icon: ListTodo,     badge: pendingCount || undefined },
            { value: 'calendar', label: 'Calendário',     icon: CalendarDays },
            { value: 'history',  label: 'Resumo por dia', icon: BarChart2    },
          ]}
          valor={activeTab}
          onChange={setActiveTab}
          rotulo="Seções de tarefas"
          variante="pilula"
        />
      }
    >

      {/* ── Aba Histórico ── */}
      {activeTab === 'history' && <Suspense fallback={<div className="h-64 rounded-[18px] shimmer" aria-hidden />}><TaskHistoryView tasks={tasks} /></Suspense>}

      {/* ── Aba Calendário ── */}
      {activeTab === 'calendar' && (
        <CalendarView
          tasks={tasks}
          onEdit={t => { setEditing(t); setFormOpen(true) }}
        />
      )}

      {/* ── Aba Tarefas ── v7: lista à esquerda, "seu dia" à direita (xl+).
          Os filtros viraram quatro blocos grandes no trilho — número e controle
          no mesmo lugar, alvo de clique maior. Abaixo de 1280px voltam a ser a
          fileira de pílulas em cima da lista. */}
      {activeTab === 'tasks' && <div className="grid xl:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
      <div className="min-w-0">

      {!isEmpty && (
        <div className="xl:hidden flex items-center gap-2 mb-6 flex-wrap" role="group" aria-label="Filtrar tarefas">
          {([
            { key: null,       label: 'Tudo',       value: pendingCount,  tone: 'text-t1'      },
            { key: 'overdue',  label: 'Em atraso',  value: overdueCount,  tone: 'text-error'   },
            { key: 'today',    label: 'Hoje',       value: todayCount,    tone: 'text-warning' },
            { key: 'upcoming', label: 'Próximas',   value: upcomingCount, tone: 'text-t2'      },
          ] as const).map(f => {
            const active = focus === f.key
            return (
              <button
                key={f.label}
                onClick={() => setFocus(f.key)}
                aria-pressed={active}
                disabled={f.value === 0 && f.key !== null}
                className={`flex items-baseline gap-2 px-3.5 py-2 rounded-full border transition-all duration-150 cursor-pointer
                  disabled:opacity-40 disabled:cursor-not-allowed
                  ${active
                    ? 'border-brand/40 bg-brand-tint shadow-card'
                    : 'border-line surface-premium hover:border-line-strong'}`}
              >
                <span className={`font-heading text-sm font-bold tabular-nums ${active ? 'text-brand-text' : f.tone}`}>
                  {f.value}
                </span>
                <span className={`text-xs ${active ? 'text-t1 font-semibold' : 'text-t3'}`}>{f.label}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Carregando, falhou e vazio pela mesma tríade — falha nunca vira
          "nenhuma tarefa". Ver EstadoTela. */}
      <EstadoTela
        carregando={loading && tasks.length === 0}
        erro={erro}
        vazio={isEmpty}
        onTentarDeNovo={() => { void load() }}
        esqueleto={<EsqueletoLinhas linhas={5} />}
        icone={ListTodo}
        titulo="Nenhuma *tarefa* ainda"
        descricao="Crie tarefas para organizar seu dia e não perder nenhum follow-up."
        acao={
          <Button onClick={() => { setEditing(undefined); setFormOpen(true) }} className="gap-2">
            <Plus size={14} /> Nova tarefa
          </Button>
        }
      >
        <>
          {/* O vazio de "nada para hoje" ganha direção: diz qual é a próxima. */}
          {emDia && (
            <div className="mb-5">
              <Dica icon={CheckCircle2} tom="sucesso">
                Nada atrasado e nada para hoje.
                {proxima
                  ? <> Próxima: <span className="font-semibold">{proxima.title}</span>
                      {proxima.dueDate && <> · {formatDateLabel(proxima.dueDate, proxima.dueTime).label}</>}</>
                  : ' Nenhuma tarefa agendada — crie a próxima.'}
              </Dica>
            </div>
          )}

          {/* Blocos por tempo */}
          {timeBlocks.map(block => (
            <Section
              // a chave inclui o bloco aberto: quando o primeiro com tarefa
              // muda (ex.: as de hoje foram concluídas), o próximo abre
              key={`${block.key}-${block.key === primeiroComTarefa}`}
              title={block.title}
              icon={block.icon}
              count={block.tasks.length}
              tom={block.tom}
              tasks={block.tasks}
              showCategory
              collapsible
              defaultOpen={block.defaultOpen || block.key === primeiroComTarefa}
              {...sharedProps}
            />
          ))}

          {/* Done section toggle */}
          {doneList.length > 0 && (
            <div className="mt-2">
              <button
                onClick={() => setShowDone(v => !v)}
                className="flex items-center gap-2 text-xs text-t4 hover:text-t3 transition-colors cursor-pointer mb-3"
              >
                {showDone ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                <CheckCircle2 size={12} className="text-green-500" />
                <span>{doneList.length} tarefa{doneList.length !== 1 ? 's' : ''} concluída{doneList.length !== 1 ? 's' : ''}</span>
              </button>
              {showDone && (
                <ListContainer className="opacity-70">
                  {doneList.map((t, i) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      contacts={contacts}
                      properties={properties}
                      allProfiles={allProfiles}
                      currentUserId={profile?.id}
                      isLast={i === doneList.length - 1}
                      onToggle={() => { toggleDone(t.id).catch(() => { /* a camada db já avisou; a tarefa fica como estava */ }) }}
                      onEdit={() => { setEditing(t); setFormOpen(true) }}
                      onDelete={() => setDeleteTarget(t)}
                      onCalendar={() => openCalendar(t)}
                    />
                  ))}
                </ListContainer>
              )}
            </div>
          )}
        </>
      </EstadoTela>

      </div>

      {!isEmpty && (
        // 24/11/2026: a coluna do dia é um bloco Marinho, como o painel do
        // topo da dashboard; cada parte vira um cartão de vidro por dentro.
        <aside className="hidden xl:flex flex-col gap-4 sticky top-[72px] marinho marinho-bloco p-4 self-start" aria-label="Resumo do seu dia">
          <div className="p-1">
            <p className="text-[17px] font-semibold text-t1 mb-3 px-1">Seu <Destaque>dia</Destaque></p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filtrar tarefas">
              {([
                { key: null,       label: 'Pendentes', value: pendingCount,  tone: 'text-t1',      icon: ListTodo },
                { key: 'overdue',  label: 'Em atraso', value: overdueCount,  tone: 'text-error',   icon: AlertTriangle },
                { key: 'today',    label: 'Hoje',      value: todayCount,    tone: 'text-warning', icon: Flame },
                { key: 'upcoming', label: 'Próximas',  value: upcomingCount, tone: 'text-t2',      icon: CalendarClock },
              ] as const).map(f => {
                const active = focus === f.key
                const vazio = f.value === 0 && f.key !== null
                return (
                  <button
                    key={f.label}
                    onClick={() => setFocus(f.key)}
                    aria-pressed={active}
                    disabled={vazio}
                    className={`flex flex-col items-start gap-2 rounded-[14px] border px-3.5 py-3 text-left transition-all cursor-pointer
                      disabled:opacity-45 disabled:cursor-not-allowed
                      focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40
                      ${active ? 'border-transparent bg-white' : 'border-line bg-s2 hover:bg-s3'}`}
                  >
                    <f.icon size={15} strokeWidth={1.9} className={active ? 'text-[#143275]' : f.tone} aria-hidden />
                    <span className="flex flex-col">
                      <span className={`font-display text-[26px] font-extrabold leading-none tabular-nums ${active ? 'text-[#143275]' : (f.value > 0 ? f.tone : 'text-t4')}`}>{f.value}</span>
                      <span className={`text-[12px] mt-1 ${active ? 'text-[#143275] font-semibold' : 'text-t3'}`}>{f.label}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {proximaDoDia && (() => {
            // Mesmo bloco "Agora" das fichas: o tom vem do prazo.
            const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
            const dias = proximaDoDia.dueDate
              ? Math.round((new Date(proximaDoDia.dueDate + 'T00:00:00').getTime() - hoje.getTime()) / 86_400_000)
              : null
            const tom = dias !== null && dias < 0 ? 'risco' : dias === 0 ? 'atencao' : 'neutro'
            return (
              <FichaAgora
                tom={tom}
                rotulo={proximaDoDia.category ? `Próxima · ${CATEGORY_CONFIG[proximaDoDia.category].label}` : 'Próxima'}
                prazo={proximaDoDia.dueDate ? formatDateLabel(proximaDoDia.dueDate, proximaDoDia.dueTime).label : undefined}
                texto={proximaDoDia.title}
              >
                <div className="grid grid-cols-[1.4fr_1fr] gap-2">
                  <button onClick={() => { toggleDone(proximaDoDia.id).catch(() => {}) }} className="ficha-acao !bg-brand-fill !text-brand-fill-text !border-transparent">
                    <CheckCircle2 size={15} aria-hidden /> Concluir
                  </button>
                  <button onClick={() => { setEditing(proximaDoDia); setFormOpen(true) }} className="ficha-acao">
                    <Pencil size={14} aria-hidden /> Abrir
                  </button>
                </div>
              </FichaAgora>
            )
          })()}

          <div className="dash-vidro p-4">
            <div className="flex items-baseline justify-between mb-3">
              <p className="text-[15px] font-semibold text-t1">Concluídas na <Destaque>semana</Destaque></p>
              <span className="font-display text-[18px] font-extrabold tabular-nums text-t1">{semana.reduce((a, d) => a + d.n, 0)}</span>
            </div>
            <div className="flex items-end gap-1.5 h-16" aria-label={semana.map(d => `${d.rotulo}: ${d.n}`).join(', ')} role="img">
              {semana.map(d => (
                <div key={d.chave} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full rounded-[5px] bg-s2 flex items-end overflow-hidden" style={{ height: '78%' }}>
                    <div className="w-full rounded-[5px] dash-trilho-cheio !relative transition-[height] duration-500" style={{ height: `${(d.n / tetoSemana) * 100}%` }} />
                  </div>
                  <span className={`text-[11px] ${d.hoje ? 'text-t1 font-semibold' : 'text-t4'}`}>{d.rotulo}</span>
                </div>
              ))}
            </div>
          </div>

          {porTipo.length > 0 && (
            <div className="dash-vidro p-4">
              <p className="text-[15px] font-semibold text-t1 mb-2.5">Pendentes por tipo</p>
              <ul className="flex flex-col gap-2">
                {porTipo.map(([cat, n]) => {
                  const cfg = CATEGORY_CONFIG[cat]
                  return (
                    <li key={cat} className="flex items-center gap-2.5 text-[13px]">
                      <cfg.icon size={14} className={cfg.color} aria-hidden />
                      <span className="flex-1 text-t2 truncate">{cfg.label}</span>
                      <span className="font-semibold tabular-nums text-t1">{n}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </aside>
      )}
      </div> /* fim aba tasks */}

      <TaskForm key={editing?.id ?? 'new'} isOpen={formOpen} onClose={() => setFormOpen(false)} task={editing} />

      <Modal isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(undefined)} title="Excluir tarefa" size="sm">
        <p className="text-sm text-t3 mb-6">
          Tem certeza que deseja excluir <span className="text-t1 font-medium">"{deleteTarget?.title}"</span>?
        </p>
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => setDeleteTarget(undefined)}>Cancelar</Button>
          <Button variant="danger"    className="flex-1" onClick={handleDelete} carregando={excluindo}>Excluir</Button>
        </div>
      </Modal>
    </PageLayout>
  )
}
