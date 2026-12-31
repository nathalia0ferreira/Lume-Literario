// Leitores: listagem, detalhe, cadastro e situação.
import type { Contexto } from '../comum.ts';
import {
  buscarPagina,
  diffDias,
  mensagemSegura,
  multaDe,
  q,
  reply,
  todayStr,
  validarCPF,
  valorDiaMulta,
  valorMultaAtual,
} from '../comum.ts';

// Devolve a resposta da ação, ou null se a ação não pertence a esta área.
export async function acoesLeitores(ctx: Contexto): Promise<Response | null> {
  const { sb, user, papel, action, p, logar } = ctx;
  switch (action) {
    // ───────── LEITURAS ─────────
    // Listas: paginadas + busca no servidor via views com alias snake_case
    case 'usuariosPagina': {
      const orderCol = p.sort === 'recentes' ? 'usuario_id' : 'nome';
      const orderAsc = p.sort !== 'recentes';
      const filtroEq: Record<string, any> = {};
      if (p.status === 'ativo') filtroEq.ativo = true;
      if (p.status === 'inativo') filtroEq.ativo = false;
      return await buscarPagina(sb, 'vw_usuarios_lista', p, { col: orderCol, asc: orderAsc }, { eq: filtroEq });
    }
    case 'usuariosStats': {
      const [all, ativos, inativos, emprestimosAbertos, multasAbertas] = await Promise.all([
        sb.from('usuario').select('*', { count: 'exact', head: true }),
        sb.from('usuario').select('*', { count: 'exact', head: true }).eq('ativo', true),
        sb.from('usuario').select('*', { count: 'exact', head: true }).eq('ativo', false),
        sb.from('emprestimo').select('usuario_id').is('data_devolucao', null),
        sb.from('multa').select('emprestimo:emprestimo_id(usuario_id)').eq('pago', false),
      ]);
      // count(distinct usuario_id) não tem atalho no client do PostgREST —
      // dedupe em memória (volume pequeno: no máximo o total de leitores).
      const comEmprestimosAtivos = new Set((emprestimosAbertos.data || []).map((r: any) => r.usuario_id)).size;
      const comMultasPendentes = new Set(
        (multasAbertas.data || []).map((r: any) => r.emprestimo?.usuario_id).filter(Boolean),
      ).size;
      return reply({
        data: {
          total: all.count ?? 0,
          ativos: ativos.count ?? 0,
          inativos: inativos.count ?? 0,
          comEmprestimosAtivos,
          comMultasPendentes,
        },
        error: null,
      });
    }

    // Selects diretos nas tabelas — usam nomes reais do banco (snake_case + UUID)
    case 'usuariosAtivosBasico':
      return q(await sb.from('usuario').select('usuario_id, nome').eq('ativo', true).order('nome'));
    case 'usuarioObter':
      return q(
        await sb
          .from('usuario')
          .select('usuario_id, nome, email, cpf, telefone, ativo')
          .eq('usuario_id', p.id)
          .single(),
      );
    case 'usuarioDetalhe': {
      // "Central do Leitor": dados cadastrais + resumo rápido + linha do
      // tempo unificada (empréstimos, devoluções, reservas, multas e
      // alterações de cadastro), mais recente primeiro. Pedido do
      // responsável pelo projeto em 14/07/2026.
      const [
        { data: leitor, error: eu },
        { data: emprestimosRaw, error: ee },
        { data: reservasRaw, error: er },
        valorDia,
      ] = await Promise.all([
        sb
          .from('usuario')
          .select('usuario_id, nome, email, cpf, telefone, ativo, data_cadastro')
          .eq('usuario_id', p.id)
          .maybeSingle(),
        sb
          .from('emprestimo')
          .select(
            'emprestimo_id, data_retirada, data_prevista, data_devolucao, ' +
              'exemplar:exemplar_id(codigo_patrimonial, livro:livro_id(livro_id, titulo)), ' +
              'multa(multa_id, valor_dia, dias_atraso, valor_total, pago, data_pagamento, created_at)',
          )
          .eq('usuario_id', p.id)
          .order('data_retirada', { ascending: false }),
        sb
          .from('reserva')
          .select('reserva_id, data_reserva, status, livro:livro_id(livro_id, titulo)')
          .eq('usuario_id', p.id)
          .order('data_reserva', { ascending: false }),
        valorDiaMulta(sb),
      ]);
      if (eu) return reply({ ok: false, message: 'Erro ao carregar leitor: ' + mensagemSegura(eu) });
      if (!leitor) return reply({ ok: false, message: 'Leitor não encontrado.' });
      if (ee) return reply({ ok: false, message: 'Erro ao carregar empréstimos: ' + mensagemSegura(ee) });
      if (er) return reply({ ok: false, message: 'Erro ao carregar reservas: ' + mensagemSegura(er) });

      const emprestimos = (emprestimosRaw || []) as any[];
      const reservas = (reservasRaw || []) as any[];

      // Posição na fila das reservas ainda ativas (mesma regra de vw_reservas_lista:
      // ordem de chegada entre as reservas ativas do mesmo livro).
      const livrosComFila = [
        ...new Set(reservas.filter((r) => r.status === 'Ativa' && r.livro?.livro_id).map((r) => r.livro.livro_id)),
      ] as string[];
      const filaPorReserva: Record<string, number> = {};
      if (livrosComFila.length) {
        const { data: filaRows } = await sb
          .from('reserva')
          .select('reserva_id, livro_id, data_reserva')
          .eq('status', 'Ativa')
          .in('livro_id', livrosComFila)
          .order('data_reserva')
          .order('created_at')
          .order('reserva_id');
        for (const lid of livrosComFila) {
          (filaRows || [])
            .filter((r: any) => r.livro_id === lid)
            .forEach((r: any, idx: number) => {
              filaPorReserva[r.reserva_id] = idx + 1;
            });
        }
      }

      // Auditoria em lote: "funcionário responsável" e diffs de cadastro
      // para cada evento, buscados de uma vez (evita 1 consulta por evento).
      const idsMulta = emprestimos.flatMap((e) => multaDe(e)?.multa_id ?? []);
      const todosIds = [
        leitor.usuario_id,
        ...emprestimos.map((e) => e.emprestimo_id),
        ...reservas.map((r) => r.reserva_id),
        ...idsMulta,
      ].map(String);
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
      const ultimoLog = (ent: string, id: any, acao: string) => {
        const arr = logsPorChave[`${ent}:${id}:${acao}`];
        return arr && arr.length ? arr[arr.length - 1] : null;
      };

      const eventos: any[] = [];
      const hoje = todayStr();

      for (const e of emprestimos) {
        const livro = e.exemplar?.livro?.titulo ?? null;
        const codigo = e.exemplar?.codigo_patrimonial ?? null;
        const multa = multaDe(e);
        const diasAtraso = e.data_devolucao
          ? Math.max(0, diffDias(e.data_prevista, e.data_devolucao))
          : hoje > e.data_prevista
            ? diffDias(e.data_prevista, hoje)
            : 0;
        const valorMulta = valorMultaAtual(multa, !!e.data_devolucao, diasAtraso, valorDia);
        const logCriar = primeiroLog('emprestimo', e.emprestimo_id, 'emprestimo.criar');
        const logDevolver = e.data_devolucao ? ultimoLog('emprestimo', e.emprestimo_id, 'emprestimo.devolver') : null;

        eventos.push({
          tipo: 'emprestimo',
          quando: logCriar?.criado_em || `${e.data_retirada}T00:00:00Z`,
          livro,
          exemplar: codigo,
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
            livro,
            exemplar: codigo,
            data_devolucao: e.data_devolucao,
            dias_atraso: diasAtraso,
            multa_valor: valorMulta,
            responsavel: logDevolver?.usuario_email || null,
          });
        }

        if (multa) {
          const criadoEm =
            multa.created_at || logDevolver?.criado_em || `${e.data_devolucao || e.data_prevista}T00:00:00Z`;
          eventos.push({
            tipo: 'multa',
            quando: criadoEm,
            livro,
            motivo: 'Atraso na devolução do exemplar',
            valor: valorMulta ?? 0,
            data_geracao: criadoEm,
            data_pagamento: multa.data_pagamento,
            status: multa.pago ? 'Pago' : 'Pendente',
            responsavel: logDevolver?.usuario_email || null,
          });
          if (multa.pago) {
            const logPagar = ultimoLog('multa', multa.multa_id, 'multa.pagar');
            eventos.push({
              tipo: 'multa_paga',
              quando: logPagar?.criado_em || multa.data_pagamento || criadoEm,
              livro,
              valor: Number(multa.valor_total),
              data_pagamento: multa.data_pagamento,
              responsavel: logPagar?.usuario_email || null,
            });
          }
        }
      }

      for (const r of reservas) {
        const livro = r.livro?.titulo ?? null;
        const logCriar = primeiroLog('reserva', r.reserva_id, 'reserva.criar');
        eventos.push({
          tipo: 'reserva',
          quando: logCriar?.criado_em || `${r.data_reserva}T00:00:00Z`,
          livro,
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
            livro,
            data_reserva: r.data_reserva,
            status: r.status,
            responsavel: logStatus?.usuario_email || null,
          });
        }
      }

      const ACAO_CADASTRO: Record<string, string> = {
        'usuario.criar': 'Cadastro criado',
        'usuario.atualizar': 'Cadastro atualizado',
        'usuario.inativar': 'Leitor inativado',
        'usuario.reativar': 'Leitor reativado',
      };
      for (const l of logs || []) {
        if (l.entidade !== 'usuario' || l.registro_id !== leitor.usuario_id) continue;
        eventos.push({
          tipo: 'cadastro',
          subtipo: l.acao,
          quando: l.criado_em,
          titulo: ACAO_CADASTRO[l.acao] || l.acao,
          alteracoes: l.detalhe?.alteracoes || null,
          responsavel: l.usuario_email || null,
        });
      }

      eventos.sort((a, b) => new Date(b.quando).getTime() - new Date(a.quando).getTime());

      return reply({
        data: {
          ...leitor,
          resumo: {
            emprestimosAtivos: emprestimos.filter((e) => !e.data_devolucao).length,
            reservasAtivas: reservas.filter((r) => r.status === 'Ativa').length,
            multasPendentes: emprestimos.filter((e) => multaDe(e) && !multaDe(e).pago).length,
          },
          eventos,
        },
        error: null,
      });
    }

    // ───────── ESCRITAS — usam colunas reais do banco (snake_case + UUID) ─────────
    case 'usuarioCriar': {
      const { nome, email, cpf, telefone } = p;
      if (!nome || !email || !cpf) return reply({ ok: false, message: 'Preencha os campos obrigatórios.' });
      if (!/^\d{11}$/.test(cpf))
        return reply({ ok: false, message: 'CPF deve conter exatamente 11 dígitos numéricos.' });
      if (!validarCPF(cpf)) return reply({ ok: false, message: 'CPF inválido. Verifique os dígitos verificadores.' });
      const { data: novoLeitor, error } = await sb
        .from('usuario')
        .insert({ nome, email, cpf, telefone: telefone || null, ativo: true })
        .select('usuario_id')
        .single();
      if (error) {
        const m = error.message.includes('email')
          ? 'E-mail já cadastrado.'
          : error.message.includes('cpf')
            ? 'CPF já cadastrado.'
            : mensagemSegura(error);
        return reply({ ok: false, message: m });
      }
      await logar('usuario.criar', 'usuario', novoLeitor?.usuario_id ?? null, { nome });
      return reply({ ok: true, message: 'Leitor cadastrado com sucesso.' });
    }
    case 'usuarioAtualizar': {
      const { id, nome, email, telefone } = p;
      if (!nome || !email) return reply({ ok: false, message: 'Preencha nome e e-mail.' });
      // Captura o "antes" para registrar o diff na linha do tempo do leitor
      // (Central do Leitor).
      const { data: antes } = await sb
        .from('usuario')
        .select('nome, email, telefone')
        .eq('usuario_id', id)
        .maybeSingle();
      const { error } = await sb
        .from('usuario')
        .update({ nome, email, telefone: telefone || null })
        .eq('usuario_id', id);
      if (error) return reply({ ok: false, message: 'Erro ao atualizar: ' + mensagemSegura(error) });
      const alteracoes: { campo: string; de: string | null; para: string | null }[] = [];
      if (antes) {
        if ((antes.nome || '') !== nome) alteracoes.push({ campo: 'Nome', de: antes.nome ?? null, para: nome });
        if ((antes.email || '') !== email) alteracoes.push({ campo: 'Email', de: antes.email ?? null, para: email });
        if ((antes.telefone || null) !== (telefone || null))
          alteracoes.push({ campo: 'Telefone', de: antes.telefone ?? null, para: telefone || null });
      }
      await logar('usuario.atualizar', 'usuario', id, alteracoes.length ? { alteracoes } : null);
      return reply({ ok: true, message: 'Leitor atualizado com sucesso.' });
    }
    case 'usuarioInativar': {
      const { error } = await sb.from('usuario').update({ ativo: false }).eq('usuario_id', p.id);
      if (error) return reply({ ok: false, message: 'Erro ao inativar: ' + mensagemSegura(error) });
      await logar('usuario.inativar', 'usuario', p.id);
      return reply({ ok: true, message: 'Leitor inativado.' });
    }
    case 'usuarioReativar': {
      const { error } = await sb.from('usuario').update({ ativo: true }).eq('usuario_id', p.id);
      if (error) return reply({ ok: false, message: 'Erro ao reativar: ' + mensagemSegura(error) });
      await logar('usuario.reativar', 'usuario', p.id);
      return reply({ ok: true, message: 'Leitor reativado.' });
    }

    default:
      return null;
  }
}
