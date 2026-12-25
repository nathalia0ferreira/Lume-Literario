import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
// Resultado das consultas de detalhe com relacionamentos aninhados. Sem os tipos
// gerados do banco, o supabase-js não infere a forma desses selects, então o
// tipo é declarado explicitamente (relações N:1 chegam como objeto, 1:N como lista).
// deno-lint-ignore no-explicit-any
export type LinhaDetalhe = Record<string, any>;

// CORS_ORIGIN é um secret do projeto Supabase (Edge Functions → Secrets), não algo
// que o código consiga aplicar sozinho. Sem ele, o fallback "*" mantém a função
// funcionando (a sessão/RBAC ainda protegem o acesso), mas loga um aviso visível
// em Edge Functions → Logs para não passar despercebido (configuração descrita
// em OPERATIONS.md, item SEG-3).
export const CORS_ORIGIN = Deno.env.get('CORS_ORIGIN');
if (!CORS_ORIGIN) {
  console.warn('CORS_ORIGIN não definido — liberando qualquer origem (*). Ver OPERATIONS.md, SEG-3.');
}
export const CORS = {
  'Access-Control-Allow-Origin': CORS_ORIGIN || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
// Erros do Postgres/PostgREST revelam tabelas, colunas e constraints: só as mensagens de regra de
// negócio (RAISE EXCEPTION, SQLSTATE P0001) chegam ao usuário.
// O detalhe técnico vai para o log_erro (ver erros.mjs). Erros do Auth já são pensados para o usuário.
export const mensagemSegura = (error: { message: string; code?: string; __isAuthError?: boolean }) => {
  const code = error.code ?? '';
  if (error.__isAuthError || code === 'P0001') return error.message;
  if (code === '23505') return 'Já existe um registro com esses dados.';
  if (code === '23503') return 'Operação não permitida: o registro está vinculado a outros dados.';
  return 'Erro interno ao acessar o banco. Tente novamente.';
};
export const q = (r: any) =>
  reply({ data: r.data ?? null, error: r.error ? { message: mensagemSegura(r.error) } : null, count: r.count ?? null });

// ---- Paginação no servidor via RPC buscar_pagina (busca fuzzy, tolerante a
// acento/maiúsculas/erro de digitação, ordenada por relevância).
// Substitui o antigo ILIKE('busca', `%termo%`): toda a inteligência de
// comparação (normalização, multi-palavra, fuzzy via pg_trgm, ranking) vive
// na função do banco (normalizar_busca/busca_relevancia/buscar_pagina — ver
// supabase/migrations/20260714220000_busca_fuzzy_unaccent.sql). Aqui só
// repassamos o termo digitado e os filtros que cada tela já tinha. ----
// intArg/limparBusca: cópia da Edge Function (Deno). Algoritmo canônico e
// testado: shared/regras.mjs (ver tests/paginacao.test.mjs).
export const intArg = (v: any, def: number, max = Number.MAX_SAFE_INTEGER) => {
  const n = parseInt(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : def;
};
// remove curingas do LIKE para evitar busca imprevisível/injeção de padrão
export const limparBusca = (s: any) =>
  String(s ?? '')
    .trim()
    .replace(/[%_\\]/g, ' ');

type OrdemCol = { col: string; asc: boolean };
export async function buscarPagina(
  sb: any,
  view: string,
  p: any,
  ordem: OrdemCol | [OrdemCol, OrdemCol],
  filtros: { eq?: Record<string, any>; lte?: Record<string, any>; gte?: Record<string, any> } = {},
) {
  const pageSize = intArg(p.pageSize, 20, 100);
  const page = intArg(p.page, 1);
  const termo = limparBusca(p.q);
  const [ordem1, ordem2] = Array.isArray(ordem) ? ordem : [ordem, undefined];
  const { data, error } = await sb.rpc('buscar_pagina', {
    p_view: view,
    p_termo: termo,
    p_page: page,
    p_page_size: pageSize,
    p_order_col: ordem1?.col ?? null,
    p_order_asc: ordem1?.asc ?? true,
    p_order_col2: ordem2?.col ?? null,
    p_order2_asc: ordem2?.asc ?? true,
    p_filtro_eq: filtros.eq ?? {},
    p_filtro_lte: filtros.lte ?? {},
    p_filtro_gte: filtros.gte ?? {},
  });
  if (error) return reply({ data: null, error: { message: mensagemSegura(error) }, count: null });
  const linhas = (data || []).map((r: any) => r.linha);
  const total = data && data.length ? Number(data[0].total) : 0;
  return reply({ data: linhas, error: null, count: total });
}

// ---- RBAC: papéis e quais ações cada um pode executar ----
// multa.emprestimo_id é único, então o PostgREST devolve a multa embutida como objeto, não lista.
export const multaDe = (e: any) => (Array.isArray(e.multa) ? e.multa[0] : e.multa) ?? null;

export const valorDiaMulta = async (sb: any): Promise<number> => {
  const { data } = await sb.from('configuracao').select('valor_numerico').eq('chave', 'valor_dia_multa').maybeSingle();
  return Number(data?.valor_numerico ?? 2);
};
// Valor da multa hoje: em aberto e não paga, corre por dia; depois, vale o gravado (null = sem multa).
// Cópia de shared/regras.mjs; mesma regra de valor_multa_atual() no banco.
export const valorMultaAtual = (
  multa: any,
  devolvido: boolean,
  diasAtraso: number,
  valorDia: number,
): number | null => {
  if (devolvido || multa?.pago) return multa ? Number(multa.valor_total) : null;
  if (diasAtraso <= 0) return null;
  return Math.round(diasAtraso * Number(multa?.valor_dia ?? valorDia) * 100) / 100;
};

export const PAPEIS = ['admin', 'bibliotecario', 'consulta'];
export const ACOES_ESCRITA = new Set([
  'usuarioCriar',
  'usuarioAtualizar',
  'usuarioInativar',
  'usuarioReativar',
  'livroCriar',
  'livroAtualizar',
  'livroExcluir',
  'categoriaCriar',
  'editoraCriar',
  'autorCriar',
  'exemplarCriar',
  'exemplarAtualizarStatus',
  'exemplarExcluir',
  'emprestimoCriar',
  'emprestimoDevolver',
  'reservaCriar',
  'reservaAtualizarStatus',
  'multaPagar',
]);
export const ACOES_ADMIN = new Set(['perfisListar', 'perfilDefinir', 'perfilRemover', 'perfilReenviarConvite']);
// Auditoria expõe e-mails de equipe e histórico detalhado de alterações —
// disponível para admin/bibliotecario, oculta para o papel 'consulta'
// (mesmo espírito de ACOES_ADMIN, mas sem restringir a admin apenas).
export const ACOES_STAFF_APENAS = new Set(['auditoriaPagina', 'auditoriaUsuarios']);

// Resolve o papel do usuário logado; vincula o bootstrap por e-mail no 1º login.
// Quem não tem perfil cadastrado por um admin em app_perfil NÃO recebe papel
// nenhum (retorna null → 403). Antes, qualquer conta nova era auto-provisionada
// como 'consulta' — com o cadastro público do Supabase Auth aberto, isso dava
// leitura de todos os dados (CPF etc.) a qualquer pessoa, e remover um perfil
// não tirava o acesso (a pessoa era recriada como 'consulta' na chamada seguinte).
export async function papelDoUsuario(sb: any, user: any): Promise<string | null> {
  const porId = await sb.from('app_perfil').select('papel').eq('user_id', user.id).maybeSingle();
  if (porId.error) throw porId.error; // falha do banco não é o mesmo que "sem perfil"
  if (porId.data?.papel) return porId.data.papel;
  if (user.email) {
    const porEmail = await sb
      .from('app_perfil')
      .select('id,papel')
      .eq('email', user.email)
      .is('user_id', null)
      .maybeSingle();
    if (porEmail.error) throw porEmail.error;
    if (porEmail.data) {
      await sb.from('app_perfil').update({ user_id: user.id }).eq('id', porEmail.data.id);
      return porEmail.data.papel;
    }
  }
  return null;
}

// Cópia da Edge Function (Deno; import relativo para fora de
// supabase/functions/ não é garantido no bundle do deploy).
// Algoritmo canônico e testado: shared/regras.mjs. Replicada também
// em js/util.js (browser).
export function validarCPF(cpf: string): boolean {
  cpf = (cpf || '').replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += parseInt(cpf[i]) * (10 - i);
  let r = (s * 10) % 11;
  if (r >= 10) r = 0;
  if (r !== parseInt(cpf[9])) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += parseInt(cpf[i]) * (11 - i);
  r = (s * 10) % 11;
  if (r >= 10) r = 0;
  return r === parseInt(cpf[10]);
}

// ISBN-10 ou 13 sem hífens e espaços, ou null se inválido. Cópia de shared/regras.mjs.
export function normalizarISBN(isbn: unknown): string | null {
  const s = String(isbn ?? '')
    .replace(/[\s-]/g, '')
    .toUpperCase();
  let soma = 0;
  if (/^97[89]\d{10}$/.test(s)) {
    for (let i = 0; i < 13; i++) soma += Number(s[i]) * (i % 2 ? 3 : 1);
    return soma % 10 === 0 ? s : null;
  }
  if (/^\d{9}[\dX]$/.test(s)) {
    for (let i = 0; i < 10; i++) soma += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
    return soma % 11 === 0 ? s : null;
  }
  return null;
}
export const todayStr = () => new Date().toISOString().split('T')[0];
// Diferença em dias entre duas datas "YYYY-MM-DD" (usada na timeline do leitor).
export const diffDias = (menor: string, maior: string): number =>
  Math.round((new Date(maior + 'T00:00:00Z').getTime() - new Date(menor + 'T00:00:00Z').getTime()) / 86400000);

// Contexto de uma requisição autenticada, repassado aos módulos de ações.
export interface Contexto {
  sb: SupabaseClient;
  user: any;
  papel: string;
  action: string;
  p: any;
  logar: (acao: string, entidade: string, registro_id?: any, detalhe?: any) => Promise<void>;
}
