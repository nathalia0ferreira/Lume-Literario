// Acervo: livros, exemplares e catálogos (categorias, editoras, autores).
import type { Contexto, LinhaDetalhe } from '../comum.ts';
import {
  buscarPagina,
  diffDias,
  mensagemSegura,
  multaDe,
  normalizarISBN,
  q,
  reply,
  todayStr,
  valorDiaMulta,
  valorMultaAtual,
} from '../comum.ts';

// Devolve a resposta da ação, ou null se a ação não pertence a esta área.
export async function acoesAcervo(ctx: Contexto): Promise<Response | null> {
  const { sb, user, papel, action, p, logar } = ctx;
  switch (action) {
    case 'livrosPagina':
      return await buscarPagina(sb, 'vw_livros_lista', p, { col: 'titulo', asc: true });
    case 'exemplaresPagina': {
      // Filtros por status/livro adicionados em 16/07/2026 (reforma da tela
      // de Exemplares) — mesmo padrão de emprestimosPagina. Filtro por
      // leitor adicionado em 17/07/2026 (feedback: "quais livros a Carla
      // está com") — usuario_id vem de vw_exemplares_lista (o leitor com o
      // exemplar emprestado no momento; null quando não está emprestado).
      const filtroEq: Record<string, any> = {};
      if (p.status) filtroEq.status = p.status;
      if (p.livro_id) filtroEq.livro_id = p.livro_id;
      if (p.usuario_id) filtroEq.usuario_id = p.usuario_id;
      return await buscarPagina(
        sb,
        'vw_exemplares_lista',
        p,
        { col: 'codigo_patrimonial', asc: true },
        { eq: filtroEq },
      );
    }

    case 'livroResumoDisponibilidade': {
      // Painel informativo do modal "Novo Empréstimo" (item 13 do pedido de
      // 14/07/2026): quantos exemplares do livro escolhido estão
      // disponíveis/emprestados e quantas reservas ativas existem para ele.
      // 18/07/2026, feedback de design ("minha maior sugestão" da rodada):
      // passou a trazer também proximaDevolucao (data prevista mais próxima
      // entre os empréstimos abertos do livro — só faz sentido mostrar
      // quando não há exemplar disponível agora) e fila (lista ordenada das
      // reservas ativas) — usado tanto no formulário "Nova Reserva" ("Fila
      // atual" ao escolher o livro, evita reserva duplicada) quanto no novo
      // modal de Detalhes da Reserva ("Fila completa").
      const livroId = p.livro_id;
      if (!livroId) return reply({ ok: false, message: 'Livro não informado.' });
      const [
        { count: disponiveis, error: e1 },
        { data: exemplaresEmprestadosRows, error: e2 },
        { data: filaRows, error: e3 },
      ] = await Promise.all([
        sb
          .from('exemplar')
          .select('exemplar_id', { count: 'exact', head: true })
          .eq('livro_id', livroId)
          .eq('status', 'Disponivel'),
        sb.from('exemplar').select('exemplar_id').eq('livro_id', livroId).eq('status', 'Emprestado'),
        sb
          .from('reserva')
          .select('reserva_id, usuario:usuario_id(nome), data_reserva')
          .eq('livro_id', livroId)
          .eq('status', 'Ativa')
          .order('data_reserva')
          .order('created_at')
          .order('reserva_id'),
      ]);
      if (e1 || e2 || e3) return reply({ ok: false, message: 'Erro ao consultar disponibilidade.' });
      const exemplaresEmprestadosIds = (exemplaresEmprestadosRows || []).map((e: any) => e.exemplar_id);
      // Próxima devolução prevista (18/07/2026, feedback de design) — só
      // relevante quando não há exemplar disponível agora, mesmo padrão de
      // duas etapas já usado em livroDetalhe (busca os exemplares do livro,
      // depois os empréstimos abertos desses exemplares).
      let proximaDevolucao: string | null = null;
      if (exemplaresEmprestadosIds.length) {
        const { data: abertos, error: e4 } = await sb
          .from('emprestimo')
          .select('data_prevista')
          .in('exemplar_id', exemplaresEmprestadosIds)
          .is('data_devolucao', null)
          .order('data_prevista')
          .limit(1);
        if (e4) return reply({ ok: false, message: 'Erro ao consultar previsão de devolução.' });
        proximaDevolucao = abertos?.[0]?.data_prevista ?? null;
      }
      const fila = (filaRows || []).map((r: any) => ({
        reserva_id: r.reserva_id,
        usuario_nome: r.usuario?.nome ?? null,
        data_reserva: r.data_reserva,
      }));
      return reply({
        data: {
          disponiveis: disponiveis ?? 0,
          emprestados: exemplaresEmprestadosIds.length,
          reservas: fila.length,
          proximaDevolucao,
          fila,
        },
        error: null,
      });
    }

    case 'livrosBasico':
      return q(await sb.from('livro').select('livro_id, titulo').order('titulo'));
    case 'livroParaEdicao':
      return q(
        await sb
          .from('livro')
          .select('livro_id, titulo, isbn, ano_publicacao, categoria_id, editora_id, livro_autor(autor_id)')
          .eq('livro_id', p.id)
          .single(),
      );

    case 'livroDetalhe': {
      // "Perfil do Livro" (redesenho da tela de Livros, 14/07/2026): dados
      // bibliográficos + estatísticas + lista de exemplares (com leitor e
      // previsão de devolução quando emprestado) + reservas ativas (com
      // posição na fila) + linha do tempo unificada (livro cadastrado,
      // exemplar cadastrado, empréstimo/devolução, reserva criada/atendida/
      // cancelada), nos mesmos moldes de usuarioDetalhe/emprestimoDetalhe.
      // Também serve o modal "Gerenciar Exemplares" (reaproveita `exemplares`).
      // Nenhuma destas depende da outra: saem juntas para não somar a espera de cada uma.
      const [
        { data: livro, error: el },
        { data: exemplaresRaw, error: eex },
        { data: reservasRaw, error: er },
        valorDia,
      ] = await Promise.all([
        sb
          .from('livro')
          .select(
            'livro_id, titulo, isbn, ano_publicacao, created_at, ' +
              'categoria:categoria_id(nome_categoria), editora:editora_id(nome_editora), ' +
              'livro_autor(autor:autor_id(nome_autor))',
          )
          .eq('livro_id', p.id)
          .maybeSingle<LinhaDetalhe>(),
        sb
          .from('exemplar')
          .select('exemplar_id, codigo_patrimonial, status, motivo_baixa, created_at, updated_at')
          .eq('livro_id', p.id)
          .order('codigo_patrimonial'),
        sb
          .from('reserva')
          .select('reserva_id, usuario:usuario_id(nome), data_reserva, status')
          .eq('livro_id', p.id)
          .order('data_reserva')
          .order('created_at')
          .order('reserva_id'),
        valorDiaMulta(sb),
      ]);
      if (el) return reply({ ok: false, message: 'Erro ao carregar livro: ' + mensagemSegura(el) });
      if (!livro) return reply({ ok: false, message: 'Livro não encontrado.' });

      if (eex) return reply({ ok: false, message: 'Erro ao carregar exemplares: ' + mensagemSegura(eex) });
      const exemplares = (exemplaresRaw || []) as any[];
      const exemplarIds = exemplares.map((e) => e.exemplar_id);

      const { data: emprestimosRaw, error: ee } = exemplarIds.length
        ? await sb
            .from('emprestimo')
            .select(
              'emprestimo_id, exemplar_id, data_retirada, data_prevista, data_devolucao, usuario:usuario_id(nome), multa(valor_dia, valor_total, pago)',
            )
            .in('exemplar_id', exemplarIds)
            .order('data_retirada', { ascending: false })
        : { data: [] as any[], error: null };
      if (ee) return reply({ ok: false, message: 'Erro ao carregar empréstimos: ' + mensagemSegura(ee) });
      const emprestimos = (emprestimosRaw || []) as any[];

      if (er) return reply({ ok: false, message: 'Erro ao carregar reservas: ' + mensagemSegura(er) });
      const reservas = (reservasRaw || []) as any[];

      // Posição na fila só entre as reservas ainda ativas (mesmo critério de vw_reservas_lista),
      // mas aqui já filtrado a um único livro, então basta um índice sequencial.
      let filaSeq = 0;
      const filaPorReserva: Record<string, number> = {};
      for (const r of reservas) {
        if (r.status === 'Ativa') filaPorReserva[r.reserva_id] = ++filaSeq;
      }

      // Auditoria em lote (mesmo padrão de usuarioDetalhe/emprestimoDetalhe).
      const todosIds = [
        livro.livro_id,
        ...exemplarIds,
        ...emprestimos.map((e) => e.emprestimo_id),
        ...reservas.map((r) => r.reserva_id),
      ].map(String);
      const { data: logs } = await sb
        .from('log_auditoria')
        .select('acao, entidade, registro_id, usuario_email, criado_em')
        .in('registro_id', todosIds)
        .order('criado_em');
      const logsPorChave: Record<string, any[]> = {};
      for (const l of logs || []) {
        const chave = `${l.entidade}:${l.registro_id}:${l.acao}`;
        (logsPorChave[chave] ||= []).push(l);
      }
      const primeiroLog = (ent: string, id: any, acao: string) => logsPorChave[`${ent}:${id}:${acao}`]?.[0] ?? null;
      const ultimoLog = (ent: string, id: any, acao: string) => {
        const arr = logsPorChave[`${ent}:${id}:${acao}`];
        return arr && arr.length ? arr[arr.length - 1] : null;
      };

      const hoje = todayStr();
      const eventos: any[] = [];

      const logLivroCriar = primeiroLog('livro', livro.livro_id, 'livro.criar');
      eventos.push({
        tipo: 'livro_cadastro',
        quando: logLivroCriar?.criado_em || livro.created_at,
        isbn: livro.isbn,
        responsavel: logLivroCriar?.usuario_email || null,
      });

      for (const ex2 of exemplares) {
        const logExCriar = primeiroLog('exemplar', ex2.exemplar_id, 'exemplar.criar');
        eventos.push({
          tipo: 'exemplar_cadastro',
          quando: logExCriar?.criado_em || ex2.created_at,
          exemplar: ex2.codigo_patrimonial,
          responsavel: logExCriar?.usuario_email || null,
        });
      }

      for (const e of emprestimos) {
        const exCod = exemplares.find((x) => x.exemplar_id === e.exemplar_id)?.codigo_patrimonial ?? null;
        const diasAtraso = e.data_devolucao
          ? Math.max(0, diffDias(e.data_prevista, e.data_devolucao))
          : hoje > e.data_prevista
            ? diffDias(e.data_prevista, hoje)
            : 0;
        const valorMulta = valorMultaAtual(multaDe(e), !!e.data_devolucao, diasAtraso, valorDia);
        const logCriar = primeiroLog('emprestimo', e.emprestimo_id, 'emprestimo.criar');
        const logDevolver = e.data_devolucao ? ultimoLog('emprestimo', e.emprestimo_id, 'emprestimo.devolver') : null;
        eventos.push({
          tipo: 'emprestimo',
          quando: logCriar?.criado_em || `${e.data_retirada}T00:00:00Z`,
          livro: livro.titulo,
          usuario_nome: e.usuario?.nome ?? null,
          exemplar: exCod,
          data_retirada: e.data_retirada,
          data_prevista: e.data_prevista,
          data_devolucao: e.data_devolucao,
          situacao: e.data_devolucao
            ? diasAtraso > 0
              ? 'Devolvido com atraso'
              : 'Devolvido no prazo'
            : hoje > e.data_prevista
              ? 'Atrasado'
              : 'Ativo',
          dias_atraso: diasAtraso,
          multa_valor: valorMulta,
          responsavel: logCriar?.usuario_email || null,
        });
        if (e.data_devolucao) {
          eventos.push({
            tipo: 'devolucao',
            quando: logDevolver?.criado_em || `${e.data_devolucao}T00:00:00Z`,
            livro: livro.titulo,
            usuario_nome: e.usuario?.nome ?? null,
            exemplar: exCod,
            data_devolucao: e.data_devolucao,
            dias_atraso: diasAtraso,
            multa_valor: valorMulta,
            responsavel: logDevolver?.usuario_email || null,
          });
        }
      }

      for (const r of reservas) {
        const logCriar = primeiroLog('reserva', r.reserva_id, 'reserva.criar');
        eventos.push({
          tipo: 'reserva',
          quando: logCriar?.criado_em || `${r.data_reserva}T00:00:00Z`,
          livro: livro.titulo,
          usuario_nome: r.usuario?.nome ?? null,
          data_reserva: r.data_reserva,
          status: r.status,
          fila: r.status === 'Ativa' ? (filaPorReserva[r.reserva_id] ?? null) : null,
          responsavel: logCriar?.usuario_email || null,
        });
        if (r.status !== 'Ativa') {
          const logStatus = ultimoLog('reserva', r.reserva_id, 'reserva.status');
          eventos.push({
            tipo: r.status === 'Atendida' ? 'reserva_atendida' : 'reserva_cancelada',
            quando: logStatus?.criado_em || `${r.data_reserva}T00:00:00Z`,
            livro: livro.titulo,
            usuario_nome: r.usuario?.nome ?? null,
            status: r.status,
            responsavel: logStatus?.usuario_email || null,
          });
        }
      }

      eventos.sort((a, b) => new Date(b.quando).getTime() - new Date(a.quando).getTime());

      const reservasAtivas = reservas
        .filter((r) => r.status === 'Ativa')
        .map((r) => ({
          reserva_id: r.reserva_id,
          usuario_nome: r.usuario?.nome ?? null,
          data_reserva: r.data_reserva,
          fila: filaPorReserva[r.reserva_id],
        }));

      // motivo_baixa/atrasado/dias_atraso/reservas_ativas (17/07/2026,
      // feedback de design) — mesmos campos que vw_exemplares_lista já
      // calcula para a tela de Exemplares, replicados aqui para que os
      // cards de exemplar do Detalhe do Livro (renderExemplaresCards) e do
      // modal Controle de Exemplares (renderExemplaresGerenciarCards)
      // tenham a mesma informação disponível.
      // updated_at (19/07/2026, oitava rodada de feedback — cards do modal
      // Gerenciar/Controle de Exemplares): mesmo campo que exemplarDetalhe
      // já expõe como "última alteração de status" — faltava aqui para os
      // cards mostrarem "Baixado em {data}"/"Em manutenção desde {data}".
      const exemplaresOut = exemplares.map((ex2) => {
        const ativo = emprestimos.find((e) => e.exemplar_id === ex2.exemplar_id && !e.data_devolucao);
        const atrasado = !!ativo && hoje > ativo.data_prevista;
        return {
          exemplar_id: ex2.exemplar_id,
          codigo_patrimonial: ex2.codigo_patrimonial,
          status: ex2.status,
          motivo_baixa: ex2.motivo_baixa ?? null,
          updated_at: ex2.updated_at ?? null,
          usuario_nome: ativo?.usuario?.nome ?? null,
          data_prevista: ativo?.data_prevista ?? null,
          atrasado,
          dias_atraso: atrasado ? diffDias(ativo.data_prevista, hoje) : null,
          reservas_ativas: reservasAtivas.length,
        };
      });

      return reply({
        data: {
          livro_id: livro.livro_id,
          titulo: livro.titulo,
          isbn: livro.isbn,
          ano_publicacao: livro.ano_publicacao,
          categoria_nome: livro.categoria?.nome_categoria ?? null,
          editora_nome: livro.editora?.nome_editora ?? null,
          autores: (livro.livro_autor || [])
            .map((la: any) => la.autor?.nome_autor)
            .filter(Boolean)
            .join(', '),
          estatisticas: {
            totalExemplares: exemplares.length,
            disponiveis: exemplares.filter((e) => e.status === 'Disponivel').length,
            emprestados: exemplares.filter((e) => e.status === 'Emprestado').length,
            reservasAtivas: reservasAtivas.length,
          },
          exemplares: exemplaresOut,
          reservas: reservasAtivas,
          eventos,
        },
        error: null,
      });
    }

    case 'exemplarDetalhe': {
      // Tela de Detalhe do Exemplar (16/07/2026, reforma da tela de
      // Exemplares): dados do exemplar + histórico completo (cadastro,
      // empréstimos/devoluções desta cópia específica, mudanças de status/
      // motivo de baixa) + reservas ativas do livro (reserva é por livro,
      // não por exemplar — mesmo padrão de livroDetalhe, aqui só para dar
      // contexto de "alguém está esperando este título"). Leitura livre
      // (disponível a qualquer papel, como livroDetalhe/usuarioDetalhe).
      const { data: ex, error: eex } = await sb
        .from('exemplar')
        .select(
          'exemplar_id, codigo_patrimonial, status, motivo_baixa, livro_id, created_at, updated_at, ' +
            'livro:livro_id(titulo, isbn, ano_publicacao, categoria:categoria_id(nome_categoria), editora:editora_id(nome_editora))',
        )
        .eq('exemplar_id', p.id)
        .maybeSingle<LinhaDetalhe>();
      if (eex) return reply({ ok: false, message: 'Erro ao carregar exemplar: ' + mensagemSegura(eex) });
      if (!ex) return reply({ ok: false, message: 'Exemplar não encontrado.' });

      const [{ data: emprestimosRaw, error: ee }, { data: reservasRaw, error: er }, valorDia] = await Promise.all([
        sb
          .from('emprestimo')
          .select(
            'emprestimo_id, data_retirada, data_prevista, data_devolucao, usuario:usuario_id(nome), multa(valor_dia, valor_total, pago)',
          )
          .eq('exemplar_id', p.id)
          .order('data_retirada', { ascending: false }),
        sb
          .from('reserva')
          .select('reserva_id, usuario:usuario_id(nome), data_reserva, status')
          .eq('livro_id', ex.livro_id)
          .eq('status', 'Ativa')
          .order('data_reserva')
          .order('created_at')
          .order('reserva_id'),
        valorDiaMulta(sb),
      ]);
      if (ee) return reply({ ok: false, message: 'Erro ao carregar empréstimos: ' + mensagemSegura(ee) });
      if (er) return reply({ ok: false, message: 'Erro ao carregar reservas: ' + mensagemSegura(er) });
      const emprestimos = (emprestimosRaw || []) as any[];
      const reservasAtivas = (reservasRaw || []) as any[];

      const todosIds = [ex.exemplar_id, ...emprestimos.map((e) => e.emprestimo_id)].map(String);
      const { data: logs } = await sb
        .from('log_auditoria')
        .select('acao, entidade, registro_id, usuario_email, criado_em, detalhe')
        .in('registro_id', todosIds)
        .order('criado_em');
      const logsPorChave: Record<string, any[]> = {};
      for (const l of logs || []) {
        const chave = `${l.entidade}:${l.registro_id}:${l.acao}`;
        (logsPorChave[chave] ||= []).push(l);
      }
      const primeiroLog = (ent: string, id: any, acao: string) => logsPorChave[`${ent}:${id}:${acao}`]?.[0] ?? null;
      const todosLogs = (ent: string, id: any, acao: string) => logsPorChave[`${ent}:${id}:${acao}`] || [];

      const hoje = todayStr();
      const eventos: any[] = [];

      const logCadastro = primeiroLog('exemplar', ex.exemplar_id, 'exemplar.criar');
      eventos.push({
        tipo: 'exemplar_cadastro',
        quando: logCadastro?.criado_em || ex.created_at,
        exemplar: ex.codigo_patrimonial,
        responsavel: logCadastro?.usuario_email || null,
      });

      for (const logStatus of todosLogs('exemplar', ex.exemplar_id, 'exemplar.status')) {
        const alt = (logStatus.detalhe?.alteracoes || []).find((a: any) => a.campo === 'Status');
        const altMotivo = (logStatus.detalhe?.alteracoes || []).find((a: any) => a.campo === 'Motivo da baixa');
        // Fallback para registros antigos de auditoria (19/07/2026, feedback
        // de design: "Status alterado — → —" na timeline): antes do formato
        // {alteracoes:[{campo,de,para}]} existir, exemplar.status gravava só
        // {status: 'X'}, sem o valor anterior. Nesses casos não temos como
        // saber o "de" (não fica gravado em lugar nenhum), mas ainda dá pra
        // mostrar o "para" em vez de deixar os dois lados em branco.
        const paraLegado = !alt ? (logStatus.detalhe?.status ?? null) : null;
        eventos.push({
          tipo: 'status_alterado',
          quando: logStatus.criado_em,
          exemplar: ex.codigo_patrimonial,
          de: alt?.de ?? null,
          para: alt?.para ?? paraLegado,
          motivo: altMotivo?.para ?? null,
          responsavel: logStatus.usuario_email || null,
        });
      }

      for (const e of emprestimos) {
        const diasAtraso = e.data_devolucao
          ? Math.max(0, diffDias(e.data_prevista, e.data_devolucao))
          : hoje > e.data_prevista
            ? diffDias(e.data_prevista, hoje)
            : 0;
        const valorMulta = valorMultaAtual(multaDe(e), !!e.data_devolucao, diasAtraso, valorDia);
        const logCriar = primeiroLog('emprestimo', e.emprestimo_id, 'emprestimo.criar');
        const logsDevolver = todosLogs('emprestimo', e.emprestimo_id, 'emprestimo.devolver');
        const logDevolver = e.data_devolucao ? (logsDevolver[logsDevolver.length - 1] ?? null) : null;
        eventos.push({
          tipo: 'emprestimo',
          quando: logCriar?.criado_em || `${e.data_retirada}T00:00:00Z`,
          livro: ex.livro?.titulo ?? null,
          usuario_nome: e.usuario?.nome ?? null,
          exemplar: ex.codigo_patrimonial,
          data_retirada: e.data_retirada,
          data_prevista: e.data_prevista,
          data_devolucao: e.data_devolucao,
          situacao: e.data_devolucao
            ? diasAtraso > 0
              ? 'Devolvido com atraso'
              : 'Devolvido no prazo'
            : hoje > e.data_prevista
              ? 'Atrasado'
              : 'Ativo',
          dias_atraso: diasAtraso,
          multa_valor: valorMulta,
          responsavel: logCriar?.usuario_email || null,
        });
        if (e.data_devolucao) {
          eventos.push({
            tipo: 'devolucao',
            quando: logDevolver?.criado_em || `${e.data_devolucao}T00:00:00Z`,
            livro: ex.livro?.titulo ?? null,
            usuario_nome: e.usuario?.nome ?? null,
            exemplar: ex.codigo_patrimonial,
            data_devolucao: e.data_devolucao,
            dias_atraso: diasAtraso,
            multa_valor: valorMulta,
            responsavel: logDevolver?.usuario_email || null,
          });
        }
      }

      eventos.sort((a, b) => new Date(b.quando).getTime() - new Date(a.quando).getTime());

      const emprestimoAtivo = emprestimos.find((e) => !e.data_devolucao) || null;
      // atrasado/dias_atraso (17/07/2026, feedback de design) — mesmo
      // cálculo de vw_exemplares_lista/livroDetalhe, replicado aqui para
      // que o badge do modal de Detalhe do Exemplar também diferencie
      // "Emprestado" (no prazo) de "Atrasado" (prazo vencido).
      const atrasado = !!emprestimoAtivo && hoje > emprestimoAtivo.data_prevista;

      return reply({
        data: {
          exemplar_id: ex.exemplar_id,
          codigo_patrimonial: ex.codigo_patrimonial,
          status: ex.status,
          motivo_baixa: ex.motivo_baixa,
          livro_id: ex.livro_id,
          livro_titulo: ex.livro?.titulo ?? null,
          livro_isbn: ex.livro?.isbn ?? null,
          livro_ano: ex.livro?.ano_publicacao ?? null,
          livro_categoria: ex.livro?.categoria?.nome_categoria ?? null,
          livro_editora: ex.livro?.editora?.nome_editora ?? null,
          created_at: ex.created_at,
          // updated_at (19/07/2026, feedback de design): único UPDATE que a
          // aplicação faz em `exemplar` é a troca de status
          // (exemplarAtualizarStatus), então esse campo funciona como uma
          // data de "última alteração de status" sem precisar de coluna
          // dedicada — usado para "Baixado em {data}"/"Em manutenção desde
          // {data}" na tabela e no modal de detalhe.
          updated_at: ex.updated_at,
          usuario_nome: emprestimoAtivo?.usuario?.nome ?? null,
          // data_retirada (18/07/2026, feedback de design): o modal de
          // detalhe passou a mostrar Retirada + Prazo + Atraso como campos
          // separados (em vez de um rótulo que alternava entre Prazo e
          // Atraso) — precisa da data de retirada do empréstimo ativo, que
          // já vinha no select de emprestimos mas não saía na resposta.
          data_retirada: emprestimoAtivo?.data_retirada ?? null,
          data_prevista: emprestimoAtivo?.data_prevista ?? null,
          atrasado,
          dias_atraso: atrasado ? diffDias(emprestimoAtivo.data_prevista, hoje) : null,
          totalEmprestimos: emprestimos.length,
          // emprestimo_atual_id/ultimo_emprestimo_id: navegação
          // Exemplar→Empréstimo. O modal de Empréstimo já expõe "Ver livro"/
          // "Ver leitor"; aqui é o mesmo padrão na direção contrária, para o
          // bloco "Empréstimo atual" e o "Último uso" das Estatísticas
          // virarem links para abrirDetalhesEmprestimo. `emprestimos` já
          // vem ordenado por data_retirada desc, então o primeiro é sempre
          // o mais recente.
          emprestimo_atual_id: emprestimoAtivo?.emprestimo_id ?? null,
          ultimo_emprestimo_id: emprestimos[0]?.emprestimo_id ?? null,
          reservasAtivasLivro: reservasAtivas.map((r) => ({
            reserva_id: r.reserva_id,
            usuario_nome: r.usuario?.nome ?? null,
            data_reserva: r.data_reserva,
          })),
          reservas_ativas: reservasAtivas.length,
          eventos,
        },
        error: null,
      });
    }

    case 'exemplaresDisponiveis':
      return q(
        await sb
          .from('exemplar')
          .select('exemplar_id, codigo_patrimonial, livro_id, livro(titulo)')
          .eq('status', 'Disponivel')
          .order('codigo_patrimonial'),
      );

    // Preview do próximo código patrimonial (17/07/2026, feedback sobre a
    // tela de Exemplares) — só leitura, não avança a sequence. Usado pelo
    // modal "Novo Exemplar" para mostrar o código previsto antes de
    // confirmar o cadastro, em vez do texto genérico "gerado
    // automaticamente".
    case 'exemplarProximoCodigo': {
      const { data: proximo, error: eprox } = await sb.rpc('proximo_codigo_patrimonial');
      if (eprox) return reply({ data: null, error: { message: mensagemSegura(eprox) } });
      return reply({ data: proximo, error: null });
    }

    // Leitores com pelo menos um empréstimo em aberto agora (17/07/2026,
    // feedback de design) — popula o filtro "Leitor" da tela de Exemplares.
    // Lista deliberadamente pequena/escopada (só quem está com algo
    // emprestado), não todos os leitores ativos — mais útil como filtro e
    // evita um <select> gigante numa biblioteca com muitos leitores.
    case 'exemplarLeitoresComEmprestimo': {
      const { data, error } = await sb
        .from('emprestimo')
        .select('usuario:usuario_id(usuario_id, nome)')
        .is('data_devolucao', null);
      if (error) return reply({ data: null, error: { message: mensagemSegura(error) } });
      const vistos = new Set<string>();
      const leitores: { usuario_id: string; nome: string }[] = [];
      for (const row of (data || []) as any[]) {
        const u = row.usuario;
        if (u && !vistos.has(u.usuario_id)) {
          vistos.add(u.usuario_id);
          leitores.push({ usuario_id: u.usuario_id, nome: u.nome });
        }
      }
      leitores.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return reply({ data: leitores, error: null });
    }

    case 'catalogoCategorias':
      return q(await sb.from('categoria').select('categoria_id, nome_categoria').order('nome_categoria'));
    case 'catalogoEditoras':
      return q(await sb.from('editora').select('editora_id, nome_editora').order('nome_editora'));
    case 'catalogoAutores':
      return q(await sb.from('autor').select('autor_id, nome_autor').order('nome_autor'));

    case 'livroCriar': {
      const { titulo, isbn, ano, categoria_id, editora_id, autoresIds } = p;
      if (!titulo || !isbn || !categoria_id || !editora_id || !(autoresIds || []).length)
        return reply({ ok: false, message: 'Preencha todos os campos obrigatórios, incluindo pelo menos um autor.' });
      const isbnLimpo = normalizarISBN(isbn);
      if (!isbnLimpo) return reply({ ok: false, message: 'ISBN inválido. Verifique os dígitos.' });
      const { data: livro, error: e1 } = await sb
        .from('livro')
        .insert({ titulo, isbn: isbnLimpo, ano_publicacao: ano, categoria_id, editora_id })
        .select('livro_id')
        .single();
      if (e1) return reply({ ok: false, message: e1.code === '23505' ? 'ISBN já cadastrado.' : mensagemSegura(e1) });
      const { error: e2 } = await sb
        .from('livro_autor')
        .insert((autoresIds as any[]).map((aid) => ({ livro_id: livro.livro_id, autor_id: aid })));
      if (e2)
        return reply({
          ok: false,
          livro_id: livro.livro_id,
          message: `Livro salvo, mas erro ao vincular autores: ${mensagemSegura(e2)}`,
        });
      await logar('livro.criar', 'livro', livro.livro_id, { titulo });
      return reply({ ok: true, livro_id: livro.livro_id, message: 'Livro cadastrado com sucesso!' });
    }
    case 'livroAtualizar': {
      const { id, titulo, isbn, ano, categoria_id, editora_id, autoresIds } = p;
      if (!titulo || !isbn || !categoria_id || !editora_id || !(autoresIds || []).length)
        return reply({ ok: false, message: 'Preencha todos os campos obrigatórios.' });
      const isbnLimpo = normalizarISBN(isbn);
      if (!isbnLimpo) return reply({ ok: false, message: 'ISBN inválido. Verifique os dígitos.' });
      const { error: e1 } = await sb
        .from('livro')
        .update({ titulo, isbn: isbnLimpo, ano_publicacao: ano, categoria_id, editora_id })
        .eq('livro_id', id);
      if (e1) return reply({ ok: false, message: e1.code === '23505' ? 'ISBN já cadastrado.' : mensagemSegura(e1) });
      await logar('livro.atualizar', 'livro', id);
      // Grava os novos antes de tirar os antigos: se falhar no meio, o livro não fica sem autor.
      const { error: e2 } = await sb.from('livro_autor').upsert(
        (autoresIds as any[]).map((aid) => ({ livro_id: id, autor_id: aid })),
        { onConflict: 'livro_id,autor_id', ignoreDuplicates: true },
      );
      const { error: e3 } = e2
        ? { error: e2 }
        : await sb
            .from('livro_autor')
            .delete()
            .eq('livro_id', id)
            .not('autor_id', 'in', `(${(autoresIds as any[]).join(',')})`);
      if (e3)
        return reply({ ok: false, message: 'Livro atualizado, mas erro ao salvar autores: ' + mensagemSegura(e3) });
      return reply({ ok: true, message: 'Livro atualizado com sucesso.' });
    }
    case 'livroExcluir': {
      const { id } = p;
      if (!id) return reply({ ok: false, message: 'Livro não informado.' });
      // livro_autor e reserva têm ON DELETE CASCADE; exemplar tem ON DELETE
      // RESTRICT. Checamos os dois antes de tentar apagar para dar uma
      // mensagem clara em vez de deixar o Postgres estourar um erro de FK
      // (exemplares) ou apagar reservas em silêncio (histórico perdido).
      const [{ count: countEx, error: ce }, { count: countRes, error: re }] = await Promise.all([
        sb.from('exemplar').select('exemplar_id', { count: 'exact', head: true }).eq('livro_id', id),
        sb.from('reserva').select('reserva_id', { count: 'exact', head: true }).eq('livro_id', id),
      ]);
      if (ce) return reply({ ok: false, message: 'Erro ao verificar exemplares: ' + mensagemSegura(ce) });
      if (re) return reply({ ok: false, message: 'Erro ao verificar reservas: ' + mensagemSegura(re) });
      if ((countEx || 0) > 0)
        return reply({
          ok: false,
          message: `Não é possível excluir: há ${countEx} exemplar(es) cadastrado(s) para este livro. Remova os exemplares primeiro.`,
        });
      if ((countRes || 0) > 0)
        return reply({
          ok: false,
          message: `Não é possível excluir: há ${countRes} reserva(s) associada(s) a este livro.`,
        });
      const { error } = await sb.from('livro').delete().eq('livro_id', id);
      if (error) return reply({ ok: false, message: 'Erro ao excluir: ' + mensagemSegura(error) });
      await logar('livro.excluir', 'livro', id);
      return reply({ ok: true, message: 'Livro excluído com sucesso.' });
    }

    // Criação rápida de Categoria/Editora/Autor (17/07/2026) — usada pelo
    // seletor pesquisável ("combo-select"/chip-select com "+ Criar") dentro
    // do próprio modal de cadastro/edição de Livro, para o bibliotecário
    // nunca precisar sair do cadastro do livro para criar um dado auxiliar
    // que ainda não existe. Cada ação faz uma checagem de duplicidade por
    // nome (case-insensitive, ignorando espaços nas pontas) antes de
    // inserir — evita "Categoria"/"categoria "/" categoria" como registros
    // distintos quando o usuário só queria selecionar o já existente.
    case 'categoriaCriar': {
      const nome = String(p.nome || '').trim();
      const descricao = p.descricao ? String(p.descricao).trim() : null;
      if (!nome) return reply({ ok: false, message: 'Informe o nome da categoria.' });
      const { data: existente } = await sb
        .from('categoria')
        .select('categoria_id, nome_categoria')
        .ilike('nome_categoria', nome)
        .maybeSingle();
      if (existente)
        return reply({
          ok: false,
          message: `A categoria "${existente.nome_categoria}" já existe.`,
        });
      const { data: nova, error } = await sb
        .from('categoria')
        .insert({ nome_categoria: nome, descricao })
        .select('categoria_id, nome_categoria')
        .single();
      if (error) return reply({ ok: false, message: 'Erro ao criar categoria: ' + mensagemSegura(error) });
      await logar('categoria.criar', 'categoria', nova?.categoria_id ?? null, { nome });
      return reply({
        ok: true,
        message: `Categoria "${nova?.nome_categoria}" criada com sucesso.`,
        data: { categoria_id: nova?.categoria_id, nome_categoria: nova?.nome_categoria },
      });
    }
    case 'editoraCriar': {
      const nome = String(p.nome || '').trim();
      const site = p.site ? String(p.site).trim() : null;
      const cidade = p.cidade ? String(p.cidade).trim() : null;
      if (!nome) return reply({ ok: false, message: 'Informe o nome da editora.' });
      const { data: existente } = await sb
        .from('editora')
        .select('editora_id, nome_editora')
        .ilike('nome_editora', nome)
        .maybeSingle();
      if (existente)
        return reply({
          ok: false,
          message: `A editora "${existente.nome_editora}" já existe.`,
        });
      const { data: nova, error } = await sb
        .from('editora')
        .insert({ nome_editora: nome, site, cidade })
        .select('editora_id, nome_editora')
        .single();
      if (error) return reply({ ok: false, message: 'Erro ao criar editora: ' + mensagemSegura(error) });
      await logar('editora.criar', 'editora', nova?.editora_id ?? null, { nome });
      return reply({
        ok: true,
        message: `Editora "${nova?.nome_editora}" criada com sucesso.`,
        data: { editora_id: nova?.editora_id, nome_editora: nova?.nome_editora },
      });
    }
    case 'autorCriar': {
      const nome = String(p.nome || '').trim();
      if (!nome) return reply({ ok: false, message: 'Informe o nome do autor.' });
      const { data: existente } = await sb
        .from('autor')
        .select('autor_id, nome_autor')
        .ilike('nome_autor', nome)
        .maybeSingle();
      if (existente)
        return reply({
          ok: false,
          message: `O autor "${existente.nome_autor}" já existe.`,
        });
      const { data: novo, error } = await sb
        .from('autor')
        .insert({ nome_autor: nome })
        .select('autor_id, nome_autor')
        .single();
      if (error) return reply({ ok: false, message: 'Erro ao criar autor: ' + mensagemSegura(error) });
      await logar('autor.criar', 'autor', novo?.autor_id ?? null, { nome });
      return reply({
        ok: true,
        message: `Autor "${novo?.nome_autor}" criado com sucesso.`,
        data: { autor_id: novo?.autor_id, nome_autor: novo?.nome_autor },
      });
    }

    case 'exemplarCriar': {
      // Reforma da tela de Exemplares (16/07/2026): o código patrimonial não
      // é mais digitado — o banco gera automaticamente (DEFAULT
      // gerar_codigo_patrimonial(), ver migration 20260716020000). Status
      // inicial restrito a Disponível/Manutenção/Baixado: "Emprestado" só
      // pode surgir através de um empréstimo de verdade (emprestimoCriar).
      const MOTIVOS_BAIXA = ['Perda', 'Extravio', 'Danificado', 'Descartado', 'Outro'];
      const { livro_id, status, motivo } = p;
      const statusInicial = status || 'Disponivel';
      if (!livro_id) return reply({ ok: false, message: 'Selecione o livro.' });
      if (!['Disponivel', 'Manutencao', 'Baixado'].includes(statusInicial))
        return reply({
          ok: false,
          message:
            'Status inicial inválido. Um exemplar só pode ser cadastrado como Disponível, Manutenção ou Baixado.',
        });
      if (statusInicial === 'Baixado' && !motivo) return reply({ ok: false, message: 'Informe o motivo da baixa.' });
      if (motivo && !MOTIVOS_BAIXA.includes(motivo)) return reply({ ok: false, message: 'Motivo de baixa inválido.' });
      const { data: novoExemplar, error } = await sb
        .from('exemplar')
        .insert({ livro_id, status: statusInicial, motivo_baixa: statusInicial === 'Baixado' ? motivo : null })
        .select('exemplar_id, codigo_patrimonial')
        .single();
      if (error) return reply({ ok: false, message: mensagemSegura(error) });
      await logar('exemplar.criar', 'exemplar', novoExemplar?.exemplar_id ?? null, {
        codigo: novoExemplar?.codigo_patrimonial,
      });
      return reply({
        ok: true,
        message: `Exemplar ${novoExemplar?.codigo_patrimonial} cadastrado com sucesso.`,
        data: { exemplar_id: novoExemplar?.exemplar_id, codigo_patrimonial: novoExemplar?.codigo_patrimonial },
      });
    }
    case 'exemplarAtualizarStatus': {
      // Reforma da tela de Exemplares (16/07/2026): passa a exigir motivo ao
      // baixar (limpo quando o status sai de Baixado), bloqueia setar
      // "Emprestado" manualmente (só via empréstimo) e bloqueia alterar o
      // status de um exemplar que está emprestado no momento (evita deixar o
      // exemplar com um status manual enquanto ainda há um empréstimo aberto
      // apontando para ele — primeiro é preciso devolver).
      const MOTIVOS_BAIXA = ['Perda', 'Extravio', 'Danificado', 'Descartado', 'Outro'];
      const { id, status, motivo } = p;
      if (!id || !status) return reply({ ok: false, message: 'Dados incompletos.' });
      if (status === 'Emprestado')
        return reply({ ok: false, message: 'O status Emprestado só pode ser definido através de um empréstimo.' });
      if (status === 'Baixado' && !motivo) return reply({ ok: false, message: 'Informe o motivo da baixa.' });
      if (motivo && !MOTIVOS_BAIXA.includes(motivo)) return reply({ ok: false, message: 'Motivo de baixa inválido.' });

      // Captura o "antes" para a página de Auditoria mostrar
      // Campo alterado / Valor anterior / Novo valor (16/07/2026).
      const { data: antesEx } = await sb
        .from('exemplar')
        .select('status, motivo_baixa')
        .eq('exemplar_id', id)
        .maybeSingle();
      if (antesEx?.status === 'Emprestado')
        return reply({
          ok: false,
          message: 'Este exemplar está emprestado — registre a devolução antes de alterar o status.',
        });

      const motivoNovo = status === 'Baixado' ? motivo : null;
      const { error } = await sb.from('exemplar').update({ status, motivo_baixa: motivoNovo }).eq('exemplar_id', id);
      if (error) return reply({ ok: false, message: 'Erro ao atualizar status: ' + mensagemSegura(error) });

      // Corrigido em 19/07/2026 (sexta rodada de feedback): antes essa linha
      // sempre registrava "Status alterado" mesmo quando o valor não mudava
      // de fato (ex.: reabrir o modal e salvar de novo, ou editar só o
      // motivo mantendo o mesmo status) — o histórico do exemplar acabava
      // mostrando um "Baixado → Baixado" sem sentido. Cada linha agora só
      // entra em `alteracoes` se o valor realmente mudou, e nada é
      // registrado (nem chamado logar) quando não houve alteração nenhuma.
      const alteracoes: any[] = [];
      if ((antesEx?.status ?? null) !== status) {
        alteracoes.push({ campo: 'Status', de: antesEx?.status ?? null, para: status });
      }
      if ((antesEx?.motivo_baixa ?? null) !== motivoNovo) {
        alteracoes.push({ campo: 'Motivo da baixa', de: antesEx?.motivo_baixa ?? null, para: motivoNovo });
      }
      if (alteracoes.length) {
        await logar('exemplar.status', 'exemplar', id, { alteracoes });
      }
      return reply({ ok: true, message: 'Status atualizado.' });
    }
    case 'exemplarExcluir': {
      // Guarda: nunca excluir um exemplar emprestado ou com histórico de
      // empréstimos (perderia o rastro de circulação/multas associadas) —
      // nesses casos a recomendação é marcar como Baixado, não excluir.
      const { id } = p;
      if (!id) return reply({ ok: false, message: 'Exemplar não informado.' });
      const { data: exAlvo, error: eex } = await sb
        .from('exemplar')
        .select('status, codigo_patrimonial')
        .eq('exemplar_id', id)
        .maybeSingle();
      if (eex) return reply({ ok: false, message: 'Erro ao verificar exemplar: ' + mensagemSegura(eex) });
      if (!exAlvo) return reply({ ok: false, message: 'Exemplar não encontrado.' });
      if (exAlvo.status === 'Emprestado')
        return reply({ ok: false, message: 'Não é possível excluir: este exemplar está emprestado.' });
      const { count: countEmp, error: ce } = await sb
        .from('emprestimo')
        .select('emprestimo_id', { count: 'exact', head: true })
        .eq('exemplar_id', id);
      if (ce) return reply({ ok: false, message: 'Erro ao verificar histórico: ' + mensagemSegura(ce) });
      if ((countEmp || 0) > 0)
        return reply({
          ok: false,
          message: `Não é possível excluir: este exemplar tem ${countEmp} empréstimo(s) no histórico. Marque como Baixado em vez de excluir.`,
        });
      const { error } = await sb.from('exemplar').delete().eq('exemplar_id', id);
      if (error) return reply({ ok: false, message: 'Erro ao excluir: ' + mensagemSegura(error) });
      await logar('exemplar.excluir', 'exemplar', id, { codigo: exAlvo.codigo_patrimonial });
      return reply({ ok: true, message: 'Exemplar excluído com sucesso.' });
    }

    default:
      return null;
  }
}
