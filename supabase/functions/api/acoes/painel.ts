// Painel geral, auditoria e verificação de saúde.
import type { Contexto } from '../comum.ts';
import { buscarPagina, mensagemSegura, q, reply } from '../comum.ts';

// Devolve a resposta da ação, ou null se a ação não pertence a esta área.
export async function acoesPainel(ctx: Contexto): Promise<Response | null> {
  const { sb, user, papel, action, p, logar } = ctx;
  switch (action) {
    // Auditoria — histórico completo de ações (log_auditoria), separado do
    // Painel Geral (16/07/2026). Reaproveita buscar_pagina() e a view
    // vw_log_auditoria_lista (ver migration 20260716000000). Restrita a
    // admin/bibliotecario — ver ACOES_STAFF_APENAS.
    case 'auditoriaPagina': {
      const filtroEq: Record<string, any> = {};
      const filtroGte: Record<string, any> = {};
      const filtroLte: Record<string, any> = {};
      if (p.usuario) filtroEq.usuario_email = p.usuario;
      if (p.acao) filtroEq.acao = p.acao;
      if (p.entidade) filtroEq.entidade = p.entidade;
      // Período: o front já resolve "Hoje/Esta semana/Este mês/Personalizado"
      // em datas de/até (strings ISO) — aqui só repassamos como gte/lte.
      if (p.de) filtroGte.criado_em = p.de;
      if (p.ate) filtroLte.criado_em = p.ate;
      return await buscarPagina(
        sb,
        'vw_log_auditoria_lista',
        p,
        { col: 'id', asc: false },
        { eq: filtroEq, gte: filtroGte, lte: filtroLte },
      );
    }
    // Lista de usuários (e-mails) distintos com ao menos um registro de
    // auditoria — alimenta o filtro "Usuário" da página de Auditoria.
    case 'auditoriaUsuarios': {
      const { data, error } = await sb
        .from('log_auditoria')
        .select('usuario_email')
        .not('usuario_email', 'is', null)
        .order('usuario_email');
      if (error) return reply({ data: null, error: { message: mensagemSegura(error) } });
      const emails = Array.from(new Set((data || []).map((r: any) => r.usuario_email))).sort();
      return reply({ data: emails, error: null });
    }

    case 'dashboardStats':
      return q(await sb.rpc('dashboard_stats'));
    case 'dashboardAtrasos':
      return q(
        await sb
          .from('vw_emprestimos_em_atraso')
          .select('emprestimo_id, nome, titulo, data_retirada, data_prevista, dias_atraso, valor_multa')
          .order('dias_atraso', { ascending: false }),
      );
    case 'dashboardCategorias':
      return q(await sb.rpc('categorias_com_livros'));
    // dashboardAtividade removido em 16/07/2026 — "Atividade Recente" saiu
    // do Painel Geral. O histórico completo de ações agora vive na página
    // Auditoria (ver auditoriaPagina/auditoriaUsuarios, abaixo).

    case 'healthPing':
      return q(await sb.from('editora').select('editora_id').limit(1));

    default:
      return null;
  }
}
