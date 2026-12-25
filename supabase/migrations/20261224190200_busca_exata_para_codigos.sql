-- Buscar EX0015 trazia também EX0011, EX0002 etc.: a tolerância a erro de digitação
-- tratava códigos parecidos como iguais. Só os "ELSIF" mudam.
CREATE OR REPLACE FUNCTION busca_relevancia(p_texto_normalizado text, p_termo text)
RETURNS smallint
LANGUAGE plpgsql STABLE PARALLEL SAFE SET search_path TO 'public', 'extensions' AS $$
DECLARE
  v_texto text := coalesce(p_texto_normalizado, '');
  v_termo text := normalizar_busca(p_termo);
  v_palavras text[];
  v_palavra text;
  v_todas_ok boolean := true;
  v_alguma_fuzzy boolean := false;
BEGIN
  IF v_termo = '' THEN RETURN NULL; END IF;
  IF v_texto = v_termo THEN RETURN 1; END IF;
  IF v_texto LIKE (v_termo || '%') THEN RETURN 2; END IF;
  IF (' ' || v_texto || ' ') LIKE ('% ' || v_termo || ' %') THEN RETURN 3; END IF;
  IF v_texto LIKE ('%' || v_termo || '%') THEN RETURN 4; END IF;

  v_palavras := regexp_split_to_array(v_termo, '\s+');
  FOREACH v_palavra IN ARRAY v_palavras LOOP
    IF v_palavra = '' THEN CONTINUE; END IF;
    IF v_texto LIKE ('%' || v_palavra || '%') THEN
      CONTINUE;
    -- Código, ISBN, CPF e data não têm "parecido": palavra com número só vale se constar no texto,
    -- com ou sem a pontuação (o banco guarda CPF, telefone e ISBN sem máscara).
    ELSIF v_palavra ~ '[0-9]' AND v_texto LIKE '%' || regexp_replace(v_palavra, '[^a-z0-9]', '', 'g') || '%' THEN
      CONTINUE;
    ELSIF v_palavra !~ '[0-9]' AND v_palavra <% v_texto THEN
      v_alguma_fuzzy := true;
      CONTINUE;
    ELSE
      v_todas_ok := false;
      EXIT;
    END IF;
  END LOOP;

  IF NOT v_todas_ok THEN RETURN NULL; END IF;
  IF v_alguma_fuzzy THEN RETURN 5; ELSE RETURN 4; END IF;
END; $$;
