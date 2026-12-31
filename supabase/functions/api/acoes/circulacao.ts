// Circulação: empréstimos, reservas e multas.
import type { Contexto, LinhaDetalhe } from '../comum.ts';
import {
  buscarPagina,
  diffDias,
  mensagemSegura,
  multaDe,
  reply,
  todayStr,
  valorDiaMulta,
  valorMultaAtual,
} from '../comum.ts';

// Devolve a resposta da ação, ou null se a ação não pertence a esta área.
export async function acoesCirculacao(ctx: Contexto): Promise<Response | null> {
  const { sb, user, papel, action, p, logar } = ctx;
  switch (action) {
    // Resumo rápido da tela de Reservas (17/07/2026, feedback de design):
    // reservas ativas, atendidas e o livro com mais reservas ativas agora
    // (indicador de demanda represada). Sem view/RPC nova — segue o mesmo
    // padrão leve de usuariosStats (contagens diretas + agregação em
    // memória, volume pequeno o suficiente numa biblioteca).
    case 'reservasStats': {
      const [{ count: ativas, error: e1 }, { count: atendidas, error: e2 }, { data: ativasRows, error: e3 }] =
        await Promise.all([
          sb.from('reserva').select('reserva_id', { count: 'exact', head: true }).eq('status', 'Ativa'),
          sb.from('reserva').select('reserva_id', { count: 'exact', head: true }).eq('status', 'Atendida'),
          sb.from('reserva').select('livro:livro_id(titulo)').eq('status', 'Ativa'),
        ]);
      if (e1 || e2 || e3) return reply({ ok: false, message: 'Erro ao calcular estatísticas de reservas.' });
      const contagem: Record<string, number> = {};
      for (const r of (ativasRows || []) as any[]) {
        const titulo = r.livro?.titulo;
        if (titulo) contagem[titulo] = (contagem[titulo] || 0) + 1;
      }
      let livroMaisReservado: { titulo: string; total: number } | null = null;
      for (const [titulo, total] of Object.entries(contagem)) {
        if (!livroMaisReservado || total > livroMaisReservado.total) livroMaisReservado = { titulo, total };
      }
      return reply({
        data: { ativas: ativas ?? 0, atendidas: atendidas ?? 0, livroMaisReservado },
        error: null,
      });
    }
    case 'emprestimosPagina': {
      // Redesenho da tela de Empréstimos (14/07/2026): além de busca livre,
      // aceita filtros server-side por status/leitor/livro/vencimento — mais
      // correto que filtrar em memória só a página já trazida do servidor.
      // Busca livre via buscar_pagina() (tolerante a acento e erro de digitação).
      const filtroEq: Record<string, any> = {};
      const filtroLte: Record<string, any> = {};
      if (p.status === 'Ativo' || p.status === 'Atrasado' || p.status === 'Devolvido') filtroEq.situacao = p.status;
      if (p.usuario_id) filtroEq.usuario_id = p.usuario_id;
      if (p.livro_id) filtroEq.livro_id = p.livro_id;
      // Filtro Vencimento reformulado (19/07/2026, feedback de design): antes
      // só tinha "vence em até 3 dias"/"atrasados" — passou a espelhar o
      // vocabulário operacional do bibliotecário (Hoje/Esta semana/Atrasados).
      if (p.vencimento === 'hoje') {
        filtroEq.situacao = 'Ativo';
        filtroEq.dias_restantes = 0;
      }
      if (p.vencimento === 'semana') {
        filtroEq.situacao = 'Ativo';
        filtroLte.dias_restantes = 7;
      }
      if (p.vencimento === 'atrasados') filtroEq.situacao = 'Atrasado';
      return await buscarPagina(
        sb,
        'vw_emprestimos_lista',
        p,
        { col: 'emprestimo_id', asc: false },
        { eq: filtroEq, lte: filtroLte },
      );
    }
    case 'reservasPagina': {
      // Filtro por status (18/07/2026, feedback de design) — permite que os
      // cartões de KPI da tela ("Reservas ativas"/"Atendidas") sejam
      // clicáveis e filtrem a tabela, mesmo padrão de emprestimosPagina.
      const filtroEq: Record<string, any> = {};
      if (p.status === 'Ativa' || p.status === 'Atendida' || p.status === 'Cancelada') filtroEq.status = p.status;
      return await buscarPagina(sb, 'vw_reservas_lista', p, { col: 'ordem_chegada', asc: true }, { eq: filtroEq });
    }
    case 'multasPagina':
      return await buscarPagina(sb, 'vw_multas_lista', p, { col: 'multa_id', asc: false });

    case 'emprestimoDetalhe': {
      // Painel de detalhes do empréstimo (redesenho da tela de Empréstimos,
      // 14/07/2026): dados completos + linha do tempo curta (registro →
      // prazo/devolução → multa), nos mesmos moldes de usuarioDetalhe.
      const { data: emp, error: ee } = await sb
        .from('emprestimo')
        .select(
          'emprestimo_id, usuario_id, exemplar_id, data_retirada, data_prevista, data_devolucao, ' +
            'usuario:usuario_id(usuario_id, nome), ' +
            'exemplar:exemplar_id(exemplar_id, codigo_patrimonial, livro:livro_id(livro_id, titulo, livro_autor(autor:autor_id(nome_autor)))), ' +
            'multa(multa_id, valor_dia, dias_atraso, valor_total, pago, data_pagamento, created_at)',
        )
        .eq('emprestimo_id', p.id)
        .maybeSingle<LinhaDetalhe>();
      if (ee) return reply({ ok: false, message: 'Erro ao carregar empréstimo: ' + mensagemSegura(ee) });
      if (!emp) return reply({ ok: false, message: 'Empréstimo não encontrado.' });

      const hoje = todayStr();
      const multa = multaDe(emp);
      const diasAtraso = emp.data_devolucao
        ? Math.max(0, diffDias(emp.data_prevista, emp.data_devolucao))
        : hoje > emp.data_prevista
          ? diffDias(emp.data_prevista, hoje)
          : 0;
      const situacao = emp.data_devolucao
        ? diasAtraso > 0
          ? 'Devolvido com atraso'
          : 'Devolvido no prazo'
        : hoje > emp.data_prevista
          ? 'Atrasado'
          : 'Ativo';

      // Multa prevista (empréstimo ainda aberto e já atrasado): mesma conta
      // que o procedimento registrar_devolucao() vai cobrar de fato — usada
      // só como prévia no modal de devolução, nunca como valor gravado.
      const multaFechada = !!emp.data_devolucao || !!multa?.pago;
      const idsBusca = [emp.emprestimo_id, ...(multa ? [multa.multa_id] : [])].map(String);
      const [{ data: logs }, valorDia] = await Promise.all([
        sb
          .from('log_auditoria')
          .select('acao, entidade, registro_id, usuario_email, criado_em')
          .in('registro_id', idsBusca)
          .order('criado_em'),
        multaFechada ? 0 : valorDiaMulta(sb),
      ]);
      const multaPrevista = multaFechada ? null : valorMultaAtual(multa, false, diasAtraso, valorDia);
      const acharLog = (ent: string, id: any, acao: string) =>
        (logs || []).find((l: any) => l.entidade === ent && String(l.registro_id) === String(id) && l.acao === acao) ??
        null;
      const logCriar = acharLog('emprestimo', emp.emprestimo_id, 'emprestimo.criar');
      const logDevolver = acharLog('emprestimo', emp.emprestimo_id, 'emprestimo.devolver');
      const logPagar = multa ? acharLog('multa', multa.multa_id, 'multa.pagar') : null;

      // Timeline enxuta (19/07/2026, quarta rodada de feedback — "isso é
      // pouco"): antes havia um marco "Ainda não devolvido" sempre que o
      // empréstimo seguia aberto (mesmo dentro do prazo, sem nada de novo
      // pra contar) e um evento "Multa gerada" separado logo depois de
      // "Livro devolvido" — na prática o mesmo instante contado duas
      // vezes. Agora: só existe marco de "prazo estourou" quando o
      // empréstimo está mesmo atrasado e ainda aberto; o valor da multa
      // (quando existe) vai embutido no próprio evento "Livro devolvido",
      // e só "Multa paga" continua como evento à parte — é o único desses
      // três que pode acontecer bem depois, em outro momento de verdade.
      const eventos: any[] = [
        {
          tipo: 'emprestimo',
          quando: logCriar?.criado_em || `${emp.data_retirada}T00:00:00Z`,
          titulo: 'Empréstimo registrado',
          responsavel: logCriar?.usuario_email ?? null,
        },
      ];
      // Corrigido em 19/07/2026 (sétima rodada de feedback — "eu incluiria
      // um evento intermediário quando houver atraso... isso mostra
      // exatamente quando o empréstimo deixou de estar regular"): antes só
      // aparecia enquanto o empréstimo seguia aberto (!emp.data_devolucao),
      // então um empréstimo devolvido com atraso perdia esse marco por
      // completo assim que era devolvido — a timeline pulava direto de
      // "Empréstimo registrado" para "Livro devolvido", sem mostrar quando
      // o atraso começou. Agora depende só de ter havido atraso de fato
      // (diasAtraso > 0), aberto ou já devolvido.
      if (diasAtraso > 0) {
        // Marco sintético (não vem de log_auditoria — é um cálculo, não um
        // evento gravado): sinaliza quando o prazo estourou.
        eventos.push({
          tipo: 'prazo_expirado',
          quando: `${emp.data_prevista}T00:00:00Z`,
          titulo: 'Prazo de devolução atingido',
          sintetico: true,
        });
      }
      if (emp.data_devolucao) {
        eventos.push({
          tipo: 'devolucao',
          quando: logDevolver?.criado_em || `${emp.data_devolucao}T00:00:00Z`,
          titulo: 'Livro devolvido',
          responsavel: logDevolver?.usuario_email ?? null,
        });
      }
      if (multa && multa.pago) {
        eventos.push({
          tipo: 'multa_paga',
          quando: logPagar?.criado_em || multa.data_pagamento || multa.created_at,
          titulo: 'Multa paga',
          valor: Number(multa.valor_total),
          responsavel: logPagar?.usuario_email ?? null,
        });
      }
      eventos.sort((a, b) => new Date(a.quando).getTime() - new Date(b.quando).getTime());

      return reply({
        data: {
          emprestimo_id: emp.emprestimo_id,
          usuario_id: emp.usuario_id,
          usuario_nome: emp.usuario?.nome ?? null,
          livro_id: emp.exemplar?.livro?.livro_id ?? null,
          livro_titulo: emp.exemplar?.livro?.titulo ?? null,
          autores: (emp.exemplar?.livro?.livro_autor || [])
            .map((la: any) => la.autor?.nome_autor)
            .filter(Boolean)
            .join(', '),
          // exemplar_id (19/07/2026, feedback de design): permite tornar o
          // código do exemplar clicável no modal, levando ao seu próprio
          // Detalhe do Exemplar (mesmo padrão já usado em outras telas).
          exemplar_id: emp.exemplar?.exemplar_id ?? null,
          exemplar_codigo: emp.exemplar?.codigo_patrimonial ?? null,
          data_retirada: emp.data_retirada,
          data_prevista: emp.data_prevista,
          data_devolucao: emp.data_devolucao,
          situacao,
          dias_atraso: diasAtraso,
          // Em aberto, o valor gravado está defasado: a tela mostra só multa_prevista.
          multa_valor: multa && multaFechada ? Number(multa.valor_total) : null,
          multa_pago: multa ? multa.pago : null,
          multa_prevista: multaPrevista,
          // responsavel (19/07/2026, feedback de design — bloco "Resumo" no
          // modal): quem processou a ação mais recente que define o estado
          // atual — quem devolveu, se já devolvido; senão quem registrou o
          // empréstimo. Antes essa informação só existia por evento dentro
          // de `eventos`, sem um campo único pronto pro resumo.
          responsavel: (emp.data_devolucao ? logDevolver?.usuario_email : logCriar?.usuario_email) ?? null,
          eventos,
        },
        error: null,
      });
    }

    case 'emprestimoCriar': {
      const { usuario_id, exemplar_id, data_retirada, data_prevista } = p;
      if (!usuario_id || !exemplar_id || !data_retirada || !data_prevista)
        return reply({ ok: false, message: 'Preencha todos os campos.' });
      if (data_prevista < data_retirada)
        return reply({ ok: false, message: 'Data prevista deve ser igual ou posterior à data de retirada.' });
      const { data: novoEmprestimo, error } = await sb
        .from('emprestimo')
        .insert({ usuario_id, exemplar_id, data_retirada, data_prevista, data_devolucao: null })
        .select('emprestimo_id')
        .single();
      if (error) return reply({ ok: false, message: mensagemSegura(error) });
      await logar('emprestimo.criar', 'emprestimo', novoEmprestimo?.emprestimo_id ?? null, {
        usuario_id,
        exemplar_id,
      });
      return reply({ ok: true, message: 'Empréstimo registrado com sucesso.' });
    }
    case 'emprestimoDevolver': {
      const { error } = await sb.rpc('registrar_devolucao', { p_emprestimo_id: p.id });
      if (error) return reply({ ok: false, message: 'Erro ao registrar devolução: ' + mensagemSegura(error) });
      await logar('emprestimo.devolver', 'emprestimo', p.id);
      return reply({ ok: true, message: 'Devolução registrada com sucesso.' });
    }

    case 'reservaCriar': {
      const { usuario_id, livro_id } = p;
      if (!usuario_id || !livro_id) return reply({ ok: false, message: 'Selecione leitor e livro.' });
      const { data: leitor, error: eu } = await sb
        .from('usuario')
        .select('ativo')
        .eq('usuario_id', usuario_id)
        .maybeSingle();
      if (eu) return reply({ ok: false, message: 'Erro ao verificar leitor: ' + mensagemSegura(eu) });
      if (!leitor?.ativo) return reply({ ok: false, message: 'Leitor inativo ou não encontrado.' });
      const { count, error: ce } = await sb
        .from('exemplar')
        .select('exemplar_id', { count: 'exact', head: true })
        .eq('livro_id', livro_id)
        .eq('status', 'Disponivel');
      if (ce) return reply({ ok: false, message: 'Erro ao verificar disponibilidade: ' + mensagemSegura(ce) });
      if ((count || 0) > 0)
        return reply({
          ok: false,
          message: `Há ${count} exemplar(es) disponível(is). Realize um empréstimo diretamente.`,
        });
      const { data: dup } = await sb
        .from('reserva')
        .select('reserva_id')
        .eq('usuario_id', usuario_id)
        .eq('livro_id', livro_id)
        .eq('status', 'Ativa')
        .maybeSingle();
      if (dup) return reply({ ok: false, message: 'Este leitor já tem uma reserva ativa para este livro.' });
      const { count: comLeitor, error: el } = await sb
        .from('emprestimo')
        .select('emprestimo_id, exemplar!inner(livro_id)', { count: 'exact', head: true })
        .eq('usuario_id', usuario_id)
        .eq('exemplar.livro_id', livro_id)
        .is('data_devolucao', null);
      if (el) return reply({ ok: false, message: 'Erro ao verificar empréstimos: ' + mensagemSegura(el) });
      if (comLeitor) return reply({ ok: false, message: 'Este leitor já está com um exemplar deste livro.' });
      const { data: novaReserva, error } = await sb
        .from('reserva')
        .insert({ usuario_id, livro_id, data_reserva: todayStr(), status: 'Ativa' })
        .select('reserva_id')
        .single();
      if (error) return reply({ ok: false, message: mensagemSegura(error) });
      await logar('reserva.criar', 'reserva', novaReserva?.reserva_id ?? null, { usuario_id, livro_id });
      return reply({ ok: true, message: 'Reserva criada com sucesso.' });
    }
    case 'reservaAtualizarStatus': {
      const { id, status } = p;
      // Captura o "antes" para a página de Auditoria (mesmo padrão de
      // exemplarAtualizarStatus/usuarioAtualizar — 16/07/2026).
      const { data: antesRes } = await sb.from('reserva').select('status').eq('reserva_id', id).maybeSingle();
      const { error } = await sb.from('reserva').update({ status }).eq('reserva_id', id);
      if (error) return reply({ ok: false, message: 'Erro ao atualizar reserva: ' + mensagemSegura(error) });
      await logar('reserva.status', 'reserva', id, {
        alteracoes: [{ campo: 'Status', de: antesRes?.status ?? null, para: status }],
      });
      return reply({ ok: true, message: `Reserva ${String(status).toLowerCase()}.` });
    }

    case 'multaPagar': {
      const { error } = await sb.from('multa').update({ pago: true }).eq('multa_id', p.id);
      if (error) return reply({ ok: false, message: 'Erro ao registrar pagamento: ' + mensagemSegura(error) });
      await logar('multa.pagar', 'multa', p.id);
      return reply({ ok: true, message: 'Pagamento registrado com sucesso.' });
    }

    default:
      return null;
  }
}
