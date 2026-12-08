-- ─── 118: a fila de ligação mostra quem é o lead antes de ligar ──────────────
--
-- A fila é feita de CONTATOS. Quando o contato já passou pelo funil (a
-- campanha "Garden Park · renda 10k+ entrada 15k+" é toda assim), o corretor
-- ligava às cegas: não via o que a pessoa declarou no formulário nem por que
-- o lead tinha sido descartado — e muitas vezes o lead era de outro corretor,
-- que a RLS de `leads` não deixa ver.
--
-- Pedido do Rafael (08/12/2026): no quadro e na ligação, o perfil do cliente e
-- o motivo do descarte, ANTES de falar com a pessoa.
--
--   • call_lead_contexto(contact_id) — o lead do funil que corresponde ao
--     contato (mesma escolha da transferência na 117: em aberto primeiro,
--     depois o descarte mais recente, por último a venda) e o perfil declarado
--     (mesma leitura de `lead_declared` que a régua dos produtos usa).
--     Função interna: só as RPCs da fila a chamam, e elas já checam se quem
--     pede participa da campanha.
--   • call_lead_payload (discador) ganha `lead`.
--   • call_campaign_board (quadro) ganha `lead` em cada cartão — só para quem
--     participa da campanha; o resto do quadro não muda.

create index if not exists leads_contact_id_idx on public.leads (contact_id)
  where contact_id is not null;

-- ── 1. O contexto ───────────────────────────────────────────────────────────

create or replace function public.call_lead_contexto(p_contact_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
DECLARE
  v_norm   text;
  v_ids    text[];
  v_lead   leads%ROWTYPE;
  v_perfil jsonb;
  v_itens  jsonb;
BEGIN
  SELECT normalize_phone_br(phone) INTO v_norm FROM contacts WHERE id = p_contact_id;

  -- Os leads do contato: pelo vínculo OU pelo telefone. Duas buscas por índice
  -- em vez de um OR — o OR varria a tabela inteira a cada cartão do quadro.
  SELECT array_agg(x.id) INTO v_ids
    FROM (
      SELECT l.id FROM leads l WHERE l.contact_id = p_contact_id
      UNION
      SELECT l.id FROM leads l
       WHERE coalesce(v_norm, '') <> '' AND normalize_phone_br(l.phone) = v_norm
    ) x;

  IF v_ids IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT l.* INTO v_lead
    FROM leads l
   WHERE l.id = ANY (v_ids)
   ORDER BY (l.closed_at IS NULL AND l.sale_id IS NULL AND l.funnel_stage <> 'venda') DESC,
            (l.discarded_at IS NULL) DESC,
            coalesce(l.discarded_at, l.updated_at) DESC
   LIMIT 1;

  -- Perfil do lead escolhido; se ele não tem, o do lead mais recente que tenha.
  SELECT d.profile INTO v_perfil FROM lead_declared d WHERE d.lead_id = v_lead.id;
  IF v_perfil IS NULL OR v_perfil = '{}'::jsonb THEN
    -- O filtro vai direto em d.lead_id para entrar na visão (que é pesada).
    SELECT d.profile INTO v_perfil
      FROM lead_declared d
      JOIN leads l ON l.id = d.lead_id
     WHERE d.lead_id = ANY (v_ids) AND d.lead_id <> v_lead.id
       AND d.profile <> '{}'::jsonb
     ORDER BY l.created_at DESC
     LIMIT 1;
  END IF;

  -- Só o que serve antes de ligar, sempre na mesma ordem.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'campo', c.campo,
           'valor', v_perfil -> c.campo ->> 'label',
           'min',   (v_perfil -> c.campo ->> 'min')::numeric,
           'max',   (v_perfil -> c.campo ->> 'max')::numeric,
           'semPlano', coalesce((v_perfil -> c.campo ->> 'unplanned')::boolean, false)
         ) ORDER BY c.ordem), '[]'::jsonb)
    INTO v_itens
    FROM unnest(array['renda', 'entrada', 'objetivo', 'prazo', 'fgts', 'tipologia'])
         WITH ORDINALITY AS c(campo, ordem)
   WHERE v_perfil -> c.campo ->> 'label' IS NOT NULL;

  RETURN jsonb_build_object(
    'leadId',      v_lead.id,
    'situacao',    CASE
                     WHEN v_lead.closed_at IS NOT NULL OR v_lead.sale_id IS NOT NULL
                          OR v_lead.funnel_stage = 'venda' THEN 'ganho'
                     WHEN v_lead.discarded_at IS NOT NULL      THEN 'descartado'
                     ELSE 'aberto'
                   END,
    'etapa',       v_lead.funnel_stage,
    'motivo',      v_lead.discard_reason,
    'motivoLabel', CASE WHEN v_lead.discard_reason IS NOT NULL THEN coalesce(
                     (SELECT lc.label FROM lead_config lc
                       WHERE lc.type = 'discard_reason' AND lc.slug = v_lead.discard_reason LIMIT 1),
                     initcap(replace(v_lead.discard_reason, '_', ' '))) END,
    'descartadoEm',  v_lead.discarded_at,
    'corretorId',    v_lead.broker_id,
    'corretor',      (SELECT p.name FROM profiles p WHERE p.id = v_lead.broker_id),
    'produto',       v_lead.property_name,
    'entrouEm',      v_lead.created_at,
    'ultimoContato', v_lead.last_contact_at,
    'leads',         cardinality(v_ids),
    'perfil',        v_itens
  );
END;
$function$;

-- Interna: só as RPCs da fila (SECURITY DEFINER, com checagem de campanha)
-- chamam. Sem isto, qualquer sessão leria perfil e descarte de qualquer contato.
revoke execute on function public.call_lead_contexto(text) from public, anon, authenticated;

-- ── 2. O discador ───────────────────────────────────────────────────────────

create or replace function public.call_lead_payload(p_queue_id text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  SELECT jsonb_build_object(
    'id',             q.id,
    'campaignId',     q.campaign_id,
    'contactId',      q.contact_id,
    'listId',         q.list_id,
    'name',           c.name,
    'phone',          c.phone,
    'status',         q.status,
    'attemptCount',   q.attempt_count,
    'nextAttemptAt',  q.next_attempt_at,
    'lastCallAt',     q.last_call_at,
    'lastOutcome',    q.last_outcome,
    'notes',          q.notes,
    'claimedUntil',   q.claimed_until,
    'lastTouchAt',    c.last_touch_at,
    'perfil',         c.base_lead_profile,
    'lead',           public.call_lead_contexto(q.contact_id),
    'historico', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id',         cl.id,
               'calledAt',   cl.called_at,
               'outcome',    cl.outcome,
               'attempt',    cl.attempt_number,
               'notes',      cl.notes,
               'brokerId',   cl.broker_id,
               'brokerName', pr.name
             ) ORDER BY cl.called_at DESC)
        FROM public.call_logs cl
        LEFT JOIN public.profiles pr ON pr.id = cl.broker_id
       WHERE cl.contact_id = q.contact_id
    ), '[]'::jsonb)
  )
  FROM public.call_queue q
  JOIN public.contacts c ON c.id = q.contact_id
  WHERE q.id = p_queue_id;
$function$;

-- Até aqui qualquer sessão logada chamava o payload de qualquer item da fila.
-- A tela nunca o chama direto (só next_call_lead e claim_call_lead, que checam
-- a campanha), e agora ele carrega renda e motivo de descarte: fica interno.
revoke execute on function public.call_lead_payload(text) from public, anon, authenticated;

-- ── 3. O quadro ─────────────────────────────────────────────────────────────

create or replace function public.call_campaign_board(p_campaign_id text, p_limite integer DEFAULT 25)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  WITH membro AS (
    SELECT public.is_call_campaign_member(p_campaign_id) AS ok
  ),
  base AS (
    SELECT q.*, c.name, c.phone, c.last_touch_at
      FROM public.call_queue q
      JOIN public.contacts c ON c.id = q.contact_id
     WHERE q.campaign_id = p_campaign_id
       AND auth.uid() IS NOT NULL
  ),
  contagem AS (
    SELECT status, count(*)::int AS total FROM base GROUP BY status
  ),
  ranqueado AS (
    SELECT b.*, row_number() OVER (
             PARTITION BY b.status
             ORDER BY b.next_attempt_at NULLS FIRST, b.last_call_at DESC NULLS LAST, b.queue_seed
           ) AS rn
      FROM base b
  )
  SELECT jsonb_build_object(
    'contagem', coalesce((SELECT jsonb_object_agg(status, total) FROM contagem), '{}'::jsonb),
    'total',    (SELECT count(*)::int FROM base),
    'cartoes',  coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',             r.id,
        'contactId',      r.contact_id,
        'name',           r.name,
        'phone',          r.phone,
        'status',         r.status,
        'attemptCount',   r.attempt_count,
        'nextAttemptAt',  r.next_attempt_at,
        'lastCallAt',     r.last_call_at,
        'lastOutcome',    r.last_outcome,
        'closeReason',    r.close_reason,
        'notes',          r.notes,
        'claimedBy',      r.claimed_by,
        'claimedUntil',   r.claimed_until,
        'transferredToLeadId', r.transferred_to_lead_id,
        'lead',           CASE WHEN m.ok THEN public.call_lead_contexto(r.contact_id) END
      ) ORDER BY r.status, r.rn)
      FROM ranqueado r CROSS JOIN membro m
     WHERE r.rn <= p_limite
    ), '[]'::jsonb)
  );
$function$;
