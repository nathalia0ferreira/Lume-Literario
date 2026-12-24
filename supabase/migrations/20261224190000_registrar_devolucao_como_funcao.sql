-- registrar_devolucao era PROCEDURE, e o PostgREST (sb.rpc na Edge Function) só chama FUNCTION:
-- toda devolução falhava com PGRST202. O corpo é o mesmo; só muda o tipo da rotina.
-- DROP + CREATE porque o Postgres não troca PROCEDURE por FUNCTION com CREATE OR REPLACE.
DROP PROCEDURE IF EXISTS public.registrar_devolucao(uuid);

CREATE FUNCTION public.registrar_devolucao(p_emprestimo_id uuid)
RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE
  v_data_prevista DATE;
  v_dias_atraso   INT;
  v_multa_existe  BOOLEAN;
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
    SELECT EXISTS(SELECT 1 FROM multa WHERE emprestimo_id = p_emprestimo_id) INTO v_multa_existe;
    IF NOT v_multa_existe THEN
      INSERT INTO multa(emprestimo_id, dias_atraso, valor_dia, pago)
      VALUES (p_emprestimo_id, v_dias_atraso, v_valor_dia, FALSE);
    END IF;
  END IF;

  SELECT ex.livro_id INTO v_livro_id
  FROM emprestimo em JOIN exemplar ex ON ex.exemplar_id = em.exemplar_id
  WHERE em.emprestimo_id = p_emprestimo_id;

  SELECT reserva_id INTO v_reserva_id
  FROM reserva WHERE livro_id = v_livro_id AND status = 'Ativa'
  ORDER BY data_reserva ASC LIMIT 1;

  IF FOUND THEN
    UPDATE reserva SET status = 'Atendida' WHERE reserva_id = v_reserva_id;
  END IF;
END; $$;

-- Só a Edge Function (service_role) registra devolução.
REVOKE EXECUTE ON FUNCTION public.registrar_devolucao(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_devolucao(uuid) TO service_role;

-- Faz a API enxergar a função nova sem esperar a recarga automática do cache.
NOTIFY pgrst, 'reload schema';
