// ============================================================
//  Lume Literário — API (Supabase Edge Function)
//  Camada de back-end: o navegador NUNCA fala direto com o banco.
//  - Valida a sessão do usuário (Supabase Auth) em toda chamada (exceto contaCriar).
//  - Usa a chave de SERVIÇO no servidor (nunca exposta ao cliente).
//  - Centraliza TODAS as regras de negócio (fonte única).
//  - RBAC: admin / bibliotecario / consulta (consulta é somente leitura).
//  - Registra auditoria das escritas (log_auditoria) e erros (log_erro).
//  Banco em produção: schema snake_case + PKs UUID (padrão oficial após migration 20260613020000).
//  As views vw_*_lista expõem as colunas diretamente, sem aliases de compatibilidade.
//  Protocolo: POST { action, payload } -> { data?, error?, count?, ok?, message? }
// ============================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import {
  ACOES_ADMIN,
  ACOES_ESCRITA,
  ACOES_STAFF_APENAS,
  Contexto,
  CORS,
  CORS_ORIGIN,
  papelDoUsuario,
  reply,
} from './comum.ts';
import { fetchComRegistro } from './erros.mjs';
import { acoesLeitores } from './acoes/leitores.ts';
import { acoesAcervo } from './acoes/acervo.ts';
import { acoesCirculacao } from './acoes/circulacao.ts';
import { acoesPainel } from './acoes/painel.ts';
import { acoesPerfis, contaCriar } from './acoes/perfis.ts';

const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: { message: 'Método não suportado.' } }, 405);

  let action = '',
    p: any = {},
    email: string | null = null;

  // Registrar o erro nunca derruba a operação; se falhar, aparece no log da função.
  const registrarErro = async (mensagem: string, detalhe: Record<string, unknown>) => {
    console.error('api error:', action, mensagem);
    try {
      const { error } = await sb.from('log_erro').insert({ acao: action, usuario_email: email, mensagem, detalhe });
      if (error) console.error('falha ao gravar log_erro:', error.message);
    } catch (e) {
      console.error('falha ao gravar log_erro:', e);
    }
  };
  const sb: any = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
    global: { fetch: fetchComRegistro(registrarErro) },
  });

  try {
    const body = await req.json();
    action = body.action;
    p = body.payload || {};
  } catch {
    return reply({ error: { message: 'Requisição inválida.' } }, 400);
  }

  // Única ação pública: cria a conta, que fica sem acesso até um admin liberar.
  if (action === 'contaCriar') {
    try {
      return await contaCriar(sb, p);
    } catch (e) {
      await registrarErro(String((e as Error)?.message || e), {});
      return reply({ ok: false, message: 'Não foi possível criar a conta. Tente novamente.' }, 500);
    }
  }

  // ---- Autenticação: exige um usuário logado de verdade ----
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const {
    data: { user },
  } = await sb.auth.getUser(token);
  if (!user) return reply({ error: { message: 'Sessão inválida ou expirada. Faça login novamente.' } }, 401);
  email = user.email ?? null;

  // ---- RBAC: papel do usuário (admin / bibliotecario / consulta) ----
  let papel: string | null;
  try {
    papel = await papelDoUsuario(sb, user);
  } catch {
    // Já registrado no log_erro pelo fetchComRegistro.
    return reply({ error: { message: 'Não foi possível verificar seu acesso. Tente novamente.' } }, 503);
  }
  if (!papel)
    return reply({ ok: false, semPerfil: true, message: 'Seu acesso ainda não foi liberado pelo administrador.' }, 403);

  // ---- Auditoria: registra operações de escrita ----
  const logar = async (acao: string, entidade: string, registro_id: any = null, detalhe: any = null) => {
    // Auditoria nunca quebra a operação, mas a falha precisa aparecer no log.
    try {
      const { error } = await sb.from('log_auditoria').insert({
        usuario_email: user.email,
        acao,
        entidade,
        registro_id: registro_id != null ? String(registro_id) : null,
        detalhe: detalhe ?? null,
      });
      if (error) console.error('falha ao gravar auditoria:', acao, error.message);
    } catch (auditErr) {
      console.error('falha ao gravar auditoria:', acao, auditErr);
    }
  };

  try {
    // ---- RBAC enforcement: consulta é somente leitura; ações admin exigem admin ----
    if (ACOES_ESCRITA.has(action) && papel === 'consulta')
      return reply({ ok: false, message: 'Seu perfil (consulta) é somente leitura. Operação não permitida.' }, 403);
    if (ACOES_ADMIN.has(action) && papel !== 'admin')
      return reply({ ok: false, message: 'Apenas administradores podem executar esta operação.' }, 403);
    if (ACOES_STAFF_APENAS.has(action) && papel === 'consulta')
      return reply({ ok: false, message: 'Apenas administradores e bibliotecários podem acessar a auditoria.' }, 403);

    const ctx: Contexto = { sb, user, papel, action, p, logar };
    for (const executar of [acoesLeitores, acoesAcervo, acoesCirculacao, acoesPainel, acoesPerfis]) {
      const resposta = await executar(ctx);
      if (resposta) return resposta;
    }
    return reply({ error: { message: 'Ação desconhecida: ' + action } }, 400);
  } catch (e) {
    await registrarErro(String((e as Error)?.message || e), { stack: (e as Error)?.stack ?? null });
    return reply({ error: { message: 'Erro inesperado no servidor. Tente novamente.' } }, 500);
  }
};

// CORS_ORIGIN aceita uma ou mais origens separadas por vírgula (ex.: o site publicado).
// Endereços locais (localhost / 127.0.0.1) são sempre aceitos para desenvolvimento;
// isso não abre acesso aos dados, porque toda chamada continua exigindo sessão válida
// e passando pelo RBAC. A resposta devolve a origem que fez o pedido, se permitida.
const ORIGENS = (CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const ORIGEM_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const origemPermitida = (origem: string | null): string => {
  if (ORIGENS.length === 0) return '*';
  if (origem && (ORIGENS.includes(origem) || ORIGEM_LOCAL.test(origem))) return origem;
  return ORIGENS[0];
};

Deno.serve(async (req) => {
  const res = await handler(req);
  res.headers.set('Access-Control-Allow-Origin', origemPermitida(req.headers.get('Origin')));
  res.headers.append('Vary', 'Origin');
  return res;
});
