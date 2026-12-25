-- Corrige a ordem da fila de reservas, o valor da multa e a lista de atrasos do Painel.
-- Fila: reservas do mesmo dia eram desempatadas pelo UUID (aleatório); agora por created_at.
-- Multa: Painel, Multas, detalhes e devolução passam a usar a mesma conta.
-- Atrasos do Painel: só empréstimos ainda não devolvidos (antes incluía os devolvidos com atraso).
-- Depende de 20261224190000 (registrar_devolucao como FUNCTION).

-- Regra única da multa: enquanto o livro não volta e a multa não foi paga, vale dias de atraso
-- até hoje x valor por dia; depois disso, vale o que está gravado. Espelhada em
-- supabase/functions/api/comum.ts:valorMultaAtual.
CREATE OR REPLACE FUNCTION public.valor_multa_atual(
  p_data_prevista date, p_data_devolucao date, p_pago boolean, p_valor_dia numeric, p_valor_total numeric
)
RETURNS numeric LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN p_data_devolucao IS NULL AND p_pago IS NOT TRUE
    THEN GREATEST(0, CURRENT_DATE - p_data_prevista)
         * COALESCE(p_valor_dia, (SELECT valor_numerico FROM configuracao WHERE chave = 'valor_dia_multa'), 2.00)
    ELSE COALESCE(p_valor_total, 0) END;
$$;
REVOKE EXECUTE ON FUNCTION public.valor_multa_atual(date, date, boolean, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.valor_multa_atual(date, date, boolean, numeric, numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.set_multa_pagamento()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.pago IS TRUE AND (OLD.pago IS DISTINCT FROM TRUE) THEN
    NEW.data_pagamento = now();
    -- Pagou antes de devolver: grava os dias de atraso até hoje, que é o valor mostrado na tela.
    NEW.dias_atraso = COALESCE(
      (SELECT GREATEST(0, CURRENT_DATE - data_prevista) FROM emprestimo
       WHERE emprestimo_id = NEW.emprestimo_id AND data_devolucao IS NULL),
      NEW.dias_atraso);
  END IF;
  IF NEW.pago IS NOT TRUE THEN NEW.data_pagamento = NULL; END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.registrar_devolucao(p_emprestimo_id uuid)
RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE
  v_data_prevista DATE;
  v_dias_atraso   INT;
  v_valor_dia     NUMERIC(10,2);
  v_livro_id      uuid;
  v_reserva_id    uuid;
BEGIN
  SELECT COALESCE((SELECT valor_numerico FROM configuracao WHERE chave = 'valor_dia_multa'), 2.00)
  INTO v_valor_dia;

  SELECT data_prevista INTO v_data_prevista
  FROM emprestimo WHERE emprestimo_id = p_emprestimo_id AND data_devolucao IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empréstimo % não encontrado ou já devolvido.', p_emprestimo_id;
  END IF;

  UPDATE emprestimo SET data_devolucao = CURRENT_DATE WHERE emprestimo_id = p_emprestimo_id;

  v_dias_atraso := GREATEST(0, CURRENT_DATE - v_data_prevista);
  IF v_dias_atraso > 0 THEN
    -- Multa já existente e não paga é atualizada para os dias reais de atraso.
    INSERT INTO multa(emprestimo_id, dias_atraso, valor_dia, pago)
    VALUES (p_emprestimo_id, v_dias_atraso, v_valor_dia, FALSE)
    ON CONFLICT (emprestimo_id) DO UPDATE SET dias_atraso = EXCLUDED.dias_atraso
    WHERE NOT multa.pago;
  END IF;

  SELECT ex.livro_id INTO v_livro_id
  FROM emprestimo em JOIN exemplar ex ON ex.exemplar_id = em.exemplar_id
  WHERE em.emprestimo_id = p_emprestimo_id;

  SELECT reserva_id INTO v_reserva_id
  FROM reserva WHERE livro_id = v_livro_id AND status = 'Ativa'
  ORDER BY data_reserva, created_at, reserva_id LIMIT 1
  FOR UPDATE SKIP LOCKED; -- duas devoluções ao mesmo tempo atendem reservas diferentes

  IF FOUND THEN
    UPDATE reserva SET status = 'Atendida' WHERE reserva_id = v_reserva_id;
  END IF;
END; $$;

CREATE OR REPLACE VIEW vw_emprestimos_em_atraso WITH (security_invoker = true) AS
SELECT em.emprestimo_id, u.nome, u.email, l.titulo, em.data_retirada, em.data_prevista,
    CURRENT_DATE - em.data_prevista AS dias_atraso,
    valor_multa_atual(em.data_prevista, em.data_devolucao, mt.pago, mt.valor_dia, mt.valor_total) AS valor_multa
FROM emprestimo em
INNER JOIN usuario  u  ON u.usuario_id   = em.usuario_id
INNER JOIN exemplar ex ON ex.exemplar_id = em.exemplar_id
INNER JOIN livro    l  ON l.livro_id     = ex.livro_id
LEFT  JOIN multa    mt ON mt.emprestimo_id = em.emprestimo_id
WHERE em.data_devolucao IS NULL AND em.data_prevista < CURRENT_DATE
ORDER BY dias_atraso DESC;

CREATE OR REPLACE VIEW vw_historico_emprestimos WITH (security_invoker = true) AS
SELECT u.nome, l.titulo, ex.codigo_patrimonial, em.data_retirada, em.data_prevista,
    COALESCE(em.data_devolucao::text, 'Em aberto') AS devolucao,
    valor_multa_atual(em.data_prevista, em.data_devolucao, mt.pago, mt.valor_dia, mt.valor_total) AS multa
FROM emprestimo em
INNER JOIN usuario  u  ON u.usuario_id   = em.usuario_id
INNER JOIN exemplar ex ON ex.exemplar_id = em.exemplar_id
INNER JOIN livro    l  ON l.livro_id     = ex.livro_id
LEFT  JOIN multa    mt ON mt.emprestimo_id = em.emprestimo_id
ORDER BY u.nome, em.data_retirada DESC;

CREATE OR REPLACE VIEW vw_reservas_ativas WITH (security_invoker = true) AS
SELECT l.titulo, u.nome AS usuarioreserva, r.data_reserva, r.status,
    ROW_NUMBER() OVER (PARTITION BY r.livro_id ORDER BY r.data_reserva, r.created_at, r.reserva_id) AS posicaofila
FROM reserva r
INNER JOIN usuario u ON u.usuario_id = r.usuario_id
INNER JOIN livro   l ON l.livro_id   = r.livro_id
WHERE r.status = 'Ativa'
ORDER BY l.titulo, posicaofila;

CREATE OR REPLACE VIEW vw_reservas_lista WITH (security_invoker = true) AS
SELECT r.reserva_id, u.nome AS usuario_nome, l.titulo AS livro_titulo, r.livro_id, r.data_reserva, r.status,
  CASE WHEN r.status = 'Ativa' THEN (
    SELECT count(*) FROM reserva r2
    WHERE r2.livro_id = r.livro_id AND r2.status = 'Ativa'
      AND (r2.data_reserva, r2.created_at, r2.reserva_id) <= (r.data_reserva, r.created_at, r.reserva_id)
  ) END AS fila,
  lower(coalesce(u.nome,'')||' '||coalesce(l.titulo,'')||' '||coalesce(r.status,'')||' '||coalesce(r.data_reserva::text,'')) AS busca,
  -- Ordem de chegada em uma coluna só: buscar_pagina ordena por no máximo duas.
  row_number() OVER (ORDER BY r.data_reserva, r.created_at, r.reserva_id) AS ordem_chegada
FROM reserva r
INNER JOIN usuario u ON u.usuario_id = r.usuario_id
INNER JOIN livro   l ON l.livro_id   = r.livro_id;

CREATE OR REPLACE VIEW vw_multas_lista WITH (security_invoker = true) AS
SELECT m.multa_id, u.nome AS usuario_nome, l.titulo AS livro_titulo, m.valor_dia, m.pago,
  (em.data_devolucao IS NULL AND NOT m.pago) AS aberto,
  CASE WHEN em.data_devolucao IS NULL AND NOT m.pago THEN GREATEST(0, CURRENT_DATE - em.data_prevista) ELSE m.dias_atraso END AS dias,
  valor_multa_atual(em.data_prevista, em.data_devolucao, m.pago, m.valor_dia, m.valor_total) AS total,
  lower(coalesce(u.nome,'')||' '||coalesce(l.titulo,'')||' '||CASE WHEN m.pago THEN 'pago' ELSE 'pendente' END) AS busca
FROM multa m
INNER JOIN emprestimo em ON em.emprestimo_id = m.emprestimo_id
INNER JOIN usuario    u  ON u.usuario_id     = em.usuario_id
INNER JOIN exemplar   ex ON ex.exemplar_id   = em.exemplar_id
INNER JOIN livro      l  ON l.livro_id       = ex.livro_id;
