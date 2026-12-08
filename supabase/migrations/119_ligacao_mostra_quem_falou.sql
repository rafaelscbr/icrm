-- ─── 119: na ligação, com quem o lead já falou e quem o descartou ───────────
--
-- Pedido do Rafael (08/12/2026), em cima da 118: além do motivo do descarte,
-- o corretor quer ver POR QUEM o lead foi descartado e COM QUEM da equipe ele
-- já conversou — para saber de onde a conversa parou antes de ligar.
--
--   • descartadoPor / descartadoPorId — o corretor da última interação
--     'discard' do lead (quem clicou em descartar; nem sempre é o dono).
--   • falaram — por corretor: quantos toques e quando foi o último, somando
--     todas as passagens do contato pelo funil e as ligações atendidas da
--     Prospecção Ativa.
--
-- Só muda call_lead_contexto; o discador e o quadro já a chamam (118).
-- Continua interna: só as RPCs da fila, que checam a campanha, chamam.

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
  v_falaram jsonb;
  v_descartou uuid;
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

  -- Quem descartou: quem clicou em descartar (a interação 'discard'), que
  -- pode não ser o dono do lead.
  IF v_lead.discarded_at IS NOT NULL THEN
    SELECT i.broker_id INTO v_descartou
      FROM lead_interactions i
     WHERE i.lead_id = v_lead.id AND i.type = 'discard'
     ORDER BY coalesce(i.interacted_at, i.created_at) DESC
     LIMIT 1;
  END IF;

  -- Com quem já falou: os toques de contato do funil (WhatsApp, ligação,
  -- tarefa) em TODAS as passagens do contato, mais as ligações da Prospecção
  -- Ativa em que a pessoa atendeu. A ligação copiada para o funil na
  -- transferência (prefixo 'Prospecção ativa · ') sai para não contar duas vezes.
  WITH toques AS (
    SELECT i.broker_id, coalesce(i.interacted_at, i.created_at) AS quando
      FROM lead_interactions i
     WHERE i.lead_id = ANY (v_ids)
       AND i.type IN ('whatsapp', 'ligacao', 'tarefa')
       AND i.broker_id IS NOT NULL
       AND coalesce(i.description, '') NOT LIKE 'Prospecção ativa · %'
    UNION ALL
    SELECT cl.broker_id, cl.called_at
      FROM call_logs cl
     WHERE cl.contact_id = p_contact_id
       AND cl.broker_id IS NOT NULL
       AND cl.outcome IN ('interessado', 'pediu_retorno', 'sem_interesse', 'nao_perturbe')
  ), por_corretor AS (
    SELECT t.broker_id, count(*)::int AS toques, max(t.quando) AS ultimo
      FROM toques t GROUP BY t.broker_id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id',     pc.broker_id,
           'nome',   p.name,
           'toques', pc.toques,
           'ultimo', pc.ultimo
         ) ORDER BY pc.ultimo DESC), '[]'::jsonb)
    INTO v_falaram
    FROM por_corretor pc
    JOIN profiles p ON p.id = pc.broker_id;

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
    'descartadoPorId', v_descartou,
    'descartadoPor', (SELECT p.name FROM profiles p WHERE p.id = v_descartou),
    'falaram',       v_falaram,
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
