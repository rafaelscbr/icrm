-- ─── 117: a transferência da ligação reaproveita o lead que já existe ─────────
--
-- Até aqui `transfer_call_lead_to_funnel` criava SEMPRE um lead novo. Numa fila
-- montada com gente que já passou pelo funil (descartados que a Prospecção
-- religa, leads em aberto que ganham mais uma ligação), isso abria um segundo
-- cartão para a mesma pessoa e partia o histórico em dois.
--
-- Regra do Rafael (08/12/2026): não abre outro. O lead que já existe muda de
-- situação e leva todo o histórico junto.
--
--   Lead em aberto com o telefone  → é ele. Em Lead/Follow-up sobe para
--                                     Atendimento; em Atendimento, Visita ou
--                                     Proposta fica onde está (não volta atrás).
--   Só lead descartado             → o mais recente é restaurado e vai para
--                                     Atendimento, com o motivo do descarte
--                                     anotado no histórico.
--   Só lead ganho (já comprou)     → NASCE um lead novo, como na 071: venda
--                                     fechada é histórico e não se reabre. O
--                                     novo aponta o antigo em
--                                     returning_from_lead_id.
--   Nenhum lead                    → lead novo, como sempre foi.
--
-- No lead reaproveitado:
--   • o dono passa a ser quem transferiu (com lead_assignments e nota, como a
--     transfer_lead faz) — quem ligou e convenceu é quem atende;
--   • a tipologia da campanha (ou a escolhida na hora) vira o produto, se o
--     lead não estiver em Proposta/Venda. O produto de ENTRADA não muda (a 113
--     o congela), então a venda cruzada continua medida certa;
--   • sla_due_at é zerado: o dono é predeterminado, a recaptura do SLA não
--     pode tirar o lead de quem acabou de falar com ele;
--   • as ligações da fila entram como interações, como no lead novo;
--   • a observação da transferência vira nota no histórico (as notas antigas
--     do lead ficam intactas).
--
-- Retorno: { leadId, reaproveitado, etapaAnterior, descartado }. A tela usa
-- para dizer "voltou ao funil" em vez de "entrou no funil".

create or replace function public.transfer_call_lead_to_funnel(
  p_queue_id      text,
  p_ticket        numeric DEFAULT NULL,
  p_notes         text    DEFAULT NULL,
  p_property_name text    DEFAULT NULL,
  p_unit_id       text    DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid       uuid := auth.uid();
  v_q         public.call_queue%ROWTYPE;
  v_c         public.contacts%ROWTYPE;
  v_camp      public.call_campaigns%ROWTYPE;
  v_lead      public.leads%ROWTYPE;
  v_ganho_id  text;
  v_unit      text;
  v_lead_id   text;
  v_etapa     text;
  v_now       timestamptz := now();
  v_norm      text;
  v_eu        text;
  v_de        text;
  v_origem    text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão expirada — faça login novamente';
  END IF;

  SELECT * INTO v_q FROM public.call_queue WHERE id = p_queue_id FOR UPDATE;
  IF v_q.id IS NULL THEN
    RAISE EXCEPTION 'Lead não encontrado na fila';
  END IF;
  IF NOT public.is_call_campaign_member(v_q.campaign_id) THEN
    RAISE EXCEPTION 'Você não participa desta campanha de ligação';
  END IF;
  IF v_q.transferred_to_lead_id IS NOT NULL THEN
    RAISE EXCEPTION 'Este lead já foi transferido para o funil';
  END IF;

  SELECT * INTO v_c    FROM public.contacts       WHERE id = v_q.contact_id;
  SELECT * INTO v_camp FROM public.call_campaigns WHERE id = v_q.campaign_id;

  v_unit := coalesce(p_unit_id, v_camp.development_unit_id);
  IF p_unit_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.development_units WHERE id = p_unit_id) THEN
    RAISE EXCEPTION 'Tipologia não encontrada na carteira';
  END IF;

  v_origem := format('prospecção ativa · ligação — campanha "%s" (%s tentativa%s)',
                     v_camp.name, v_q.attempt_count,
                     CASE WHEN v_q.attempt_count = 1 THEN '' ELSE 's' END);

  -- ── O lead que já existe: pelo contato ou pelo telefone ──────────────────
  v_norm := normalize_phone_br(v_c.phone);

  SELECT l.* INTO v_lead
    FROM public.leads l
   WHERE (l.contact_id = v_c.id
          OR (v_norm <> '' AND normalize_phone_br(l.phone) = v_norm))
     AND l.closed_at IS NULL AND l.sale_id IS NULL AND l.funnel_stage <> 'venda'
   ORDER BY (l.discarded_at IS NULL) DESC,
            coalesce(l.discarded_at, l.updated_at) DESC
   LIMIT 1
   FOR UPDATE;

  IF v_lead.id IS NULL THEN
    SELECT l.id INTO v_ganho_id
      FROM public.leads l
     WHERE (l.contact_id = v_c.id
            OR (v_norm <> '' AND normalize_phone_br(l.phone) = v_norm))
       AND (l.closed_at IS NOT NULL OR l.sale_id IS NOT NULL OR l.funnel_stage = 'venda')
     ORDER BY coalesce(l.closed_at, l.updated_at) DESC
     LIMIT 1;
  END IF;

  SELECT name INTO v_eu FROM public.profiles WHERE id = v_uid;

  IF v_lead.id IS NOT NULL THEN
    -- ── Reaproveita ─────────────────────────────────────────────────────────
    v_lead_id := v_lead.id;
    v_etapa := CASE
      WHEN v_lead.discarded_at IS NOT NULL                 THEN 'atendimento'
      WHEN v_lead.funnel_stage IN ('lead', 'followup')     THEN 'atendimento'
      ELSE v_lead.funnel_stage
    END;

    UPDATE public.leads
       SET discard_reason      = NULL,
           discarded_at        = NULL,
           funnel_stage        = v_etapa,
           stage_changed_at    = CASE WHEN v_etapa <> v_lead.funnel_stage OR v_lead.discarded_at IS NOT NULL
                                      THEN v_now ELSE stage_changed_at END,
           kanban_order        = extract(epoch FROM v_now) * 1000,
           broker_id           = v_uid,
           contact_id          = coalesce(contact_id, v_c.id),
           sla_due_at          = NULL,
           development_unit_id = CASE WHEN v_unit IS NOT NULL AND v_etapa NOT IN ('proposta', 'venda')
                                      THEN v_unit ELSE development_unit_id END,
           property_name       = CASE WHEN v_unit IS NULL AND development_unit_id IS NULL
                                       AND v_etapa NOT IN ('proposta', 'venda')
                                       AND coalesce(p_property_name, v_camp.product_name) IS NOT NULL
                                      THEN coalesce(p_property_name, v_camp.product_name) ELSE property_name END,
           average_ticket      = CASE WHEN v_unit IS NULL AND development_unit_id IS NULL
                                       AND v_etapa NOT IN ('proposta', 'venda')
                                       AND coalesce(p_ticket, v_camp.average_ticket) IS NOT NULL
                                      THEN coalesce(p_ticket, v_camp.average_ticket) ELSE average_ticket END,
           updated_at          = v_now
     WHERE id = v_lead_id;

    -- Mudou de etapa (ou saiu do descarte): o registro que o Kanban faria.
    IF v_lead.discarded_at IS NOT NULL OR v_etapa <> v_lead.funnel_stage THEN
      INSERT INTO public.lead_interactions
        (id, lead_id, type, description, interacted_at, created_at, broker_id, from_stage, to_stage)
      VALUES (
        gen_random_uuid()::text, v_lead_id, 'stage_change',
        CASE WHEN v_lead.discarded_at IS NOT NULL
             THEN format('Restaurado do descarte (%s) e levado a Atendimento pela %s',
                         replace(coalesce(v_lead.discard_reason, 'sem motivo'), '_', ' '), v_origem)
             ELSE format('Levado a Atendimento pela %s', v_origem)
        END,
        v_now, v_now, v_uid, v_lead.funnel_stage, v_etapa
      );
    END IF;

    -- Trocou de dono: a mesma trilha da transfer_lead.
    IF v_lead.broker_id IS DISTINCT FROM v_uid THEN
      SELECT name INTO v_de FROM public.profiles WHERE id = v_lead.broker_id;

      INSERT INTO public.lead_assignments (lead_id, from_broker_id, to_broker_id, reason, sla_due_at)
      VALUES (v_lead_id, v_lead.broker_id, v_uid, 'manual', NULL);

      INSERT INTO public.lead_interactions
        (id, lead_id, type, description, interacted_at, created_at, broker_id)
      VALUES (
        gen_random_uuid()::text, v_lead_id, 'nota',
        format('Assumido por %s pela %s: %s → %s',
               coalesce(v_eu, 'corretor'), v_origem, coalesce(v_de, '—'), coalesce(v_eu, '—')),
        v_now, v_now, v_uid
      );

      UPDATE public.contacts SET broker_id = v_uid, updated_at = v_now WHERE id = v_c.id;
    END IF;

    IF nullif(trim(coalesce(p_notes, v_q.notes, '')), '') IS NOT NULL THEN
      INSERT INTO public.lead_interactions
        (id, lead_id, type, description, interacted_at, created_at, broker_id)
      VALUES (
        gen_random_uuid()::text, v_lead_id, 'nota',
        format('Na transferência da ligação: %s', trim(coalesce(p_notes, v_q.notes))),
        v_now, v_now, v_uid
      );
    END IF;
  ELSE
    -- ── Lead novo (ninguém no funil, ou só uma venda já fechada) ────────────
    v_lead_id := gen_random_uuid()::text;
    v_etapa   := 'atendimento';

    INSERT INTO public.leads (
      id, name, phone, origin, funnel_stage, followup_step,
      property_name, average_ticket, development_unit_id, contact_id, notes,
      stage_changed_at, broker_id, returning_from_lead_id, created_at, updated_at
    ) VALUES (
      v_lead_id, v_c.name, v_c.phone, 'prospeccao_ligacao', 'atendimento', 0,
      coalesce(p_property_name, v_camp.product_name),
      coalesce(p_ticket, v_camp.average_ticket),
      v_unit,
      v_c.id,
      nullif(concat_ws(E'\n',
        nullif(trim(coalesce(p_notes, v_q.notes, '')), ''),
        'Origem: ' || v_origem
      ), ''),
      v_now, v_uid, v_ganho_id, v_now, v_now
    );

    IF v_ganho_id IS NOT NULL THEN
      INSERT INTO public.lead_interactions
        (id, lead_id, type, description, interacted_at, created_at, broker_id)
      VALUES (
        gen_random_uuid()::text, v_ganho_id, 'nota',
        format('Cliente voltou ao funil pela %s — novo atendimento aberto com %s',
               v_origem, coalesce(v_eu, 'o corretor')),
        v_now, v_now, v_uid
      );
    END IF;
  END IF;

  -- As ligações da fila vão para o histórico do lead (novo ou reaproveitado).
  INSERT INTO public.lead_interactions (
    id, lead_id, type, description, interacted_at, broker_id, created_at
  )
  SELECT
    gen_random_uuid()::text, v_lead_id, 'ligacao',
    format('Prospecção ativa · tentativa %s — %s%s',
           cl.attempt_number,
           CASE cl.outcome
             WHEN 'discou'          THEN 'ligação feita'
             WHEN 'nao_atendeu'     THEN 'não atendeu'
             WHEN 'caixa_postal'    THEN 'caixa postal'
             WHEN 'pediu_retorno'   THEN 'pediu retorno'
             WHEN 'interessado'     THEN 'demonstrou interesse'
             WHEN 'sem_interesse'   THEN 'sem interesse'
             WHEN 'nao_perturbe'    THEN 'pediu para não receber'
             WHEN 'numero_invalido' THEN 'número inválido'
             ELSE cl.outcome
           END,
           coalesce(': ' || nullif(trim(cl.notes), ''), '')),
    cl.called_at, cl.broker_id, cl.called_at
  FROM public.call_logs cl
  WHERE cl.queue_id = v_q.id
  ORDER BY cl.called_at;

  UPDATE public.call_queue
     SET status                 = 'transferido',
         transferred_at         = v_now,
         transferred_to_lead_id = v_lead_id,
         claimed_by             = NULL,
         claimed_until          = NULL,
         next_attempt_at        = NULL,
         updated_at             = v_now
   WHERE id = v_q.id;

  INSERT INTO public.contact_events (id, contact_id, event_type, title, metadata, broker_id, created_at)
  VALUES (gen_random_uuid()::text, v_c.id, 'entered_funnel',
          CASE WHEN v_lead.id IS NOT NULL
               THEN format('Voltou ao funil pela ligação — campanha "%s"', v_camp.name)
               ELSE format('Entrou no funil pela ligação — campanha "%s"', v_camp.name) END,
          jsonb_build_object('leadId', v_lead_id, 'callCampaignId', v_camp.id,
                             'reaproveitado', v_lead.id IS NOT NULL),
          v_uid, v_now);

  RETURN jsonb_build_object(
    'leadId',        v_lead_id,
    'reaproveitado', v_lead.id IS NOT NULL,
    'etapaAnterior', CASE WHEN v_lead.id IS NOT NULL THEN v_lead.funnel_stage END,
    'descartado',    v_lead.discarded_at IS NOT NULL,
    'etapa',         v_etapa
  );
END $function$;

revoke execute on function public.transfer_call_lead_to_funnel(text, numeric, text, text, text) from public, anon;
grant  execute on function public.transfer_call_lead_to_funnel(text, numeric, text, text, text) to authenticated;
