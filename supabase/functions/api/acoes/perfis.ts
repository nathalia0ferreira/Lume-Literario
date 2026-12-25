// Perfis de acesso e dados do usuário logado.
import type { Contexto } from '../comum.ts';
import { mensagemSegura, PAPEIS, q, reply } from '../comum.ts';

// shortcut: lê até 1000 contas de uma vez; paginar se a equipe passar disso.
async function listarContas(sb: Contexto['sb']) {
  const { data, error } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  return data.users;
}

// shortcut: limite global e aproximado, que um abuso pode esgotar; pôr limite por IP ou captcha ao hospedar o site.
const MAX_AGUARDANDO = 20;

// Única ação sem login: a pessoa cria usuário e senha, mas a conta nasce sem acesso.
// Quem libera é o administrador, em perfilDefinir.
export async function contaCriar(sb: Contexto['sb'], p: any): Promise<Response> {
  const usuario = String(p.usuario ?? '')
    .trim()
    .toLowerCase();
  const senha = String(p.senha ?? '');
  if (usuario.length < 3 || usuario.length > 30 || !/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(usuario))
    return reply({
      ok: false,
      message: 'O usuário deve ter de 3 a 30 caracteres: letras sem acento, números, ponto, hífen ou sublinhado.',
    });
  // O Auth usa bcrypt, que ignora o que passa de 72 bytes.
  if (senha.length < 8 || new TextEncoder().encode(senha).length > 72)
    return reply({ ok: false, message: 'A senha deve ter de 8 a 72 caracteres.' });

  // A ação é pública: o limite impede que alguém encha o sistema de contas.
  const { data: liberados, error: el } = await sb.from('app_perfil').select('user_id').not('user_id', 'is', null);
  if (el) return reply({ ok: false, message: 'Não foi possível criar a conta. Tente novamente.' });
  const ids = new Set(liberados.map((l: any) => l.user_id));
  if ((await listarContas(sb)).filter((c) => !ids.has(c.id)).length >= MAX_AGUARDANDO)
    return reply({ ok: false, message: 'Há muitos pedidos aguardando. Fale com o administrador.' });

  // Mesmo domínio que a tela de login completa (AUTH_DOMINIO em public/js/auth.js).
  const email = usuario + '@lume.local';
  const { error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) {
    const motivos: Record<string, string> = {
      email_exists: 'Este usuário já existe. Escolha outro.',
      weak_password: 'Senha fraca. Use uma senha mais longa, com letras, números e símbolos.',
    };
    return reply({
      ok: false,
      message: motivos[error.code ?? ''] ?? 'Não foi possível criar a conta. Tente novamente.',
    });
  }
  const { error: ea } = await sb
    .from('log_auditoria')
    .insert({ usuario_email: email, acao: 'conta.criar', entidade: 'app_perfil', detalhe: { email } });
  if (ea) console.error('falha ao gravar auditoria: conta.criar', ea.message);
  return reply({ ok: true, message: 'Conta criada. Aguarde o administrador liberar seu acesso.' });
}

// Devolve a resposta da ação, ou null se a ação não pertence a esta área.
export async function acoesPerfis(ctx: Contexto): Promise<Response | null> {
  const { sb, user, papel, action, p, logar } = ctx;
  switch (action) {
    // ───────── PERFIS (RBAC) ─────────
    case 'perfilMeu':
      return reply({ data: { papel, email: user.email }, error: null });
    case 'perfisListar': {
      // Enriquecido em 18/07/2026 (feedback de design) com created_at,
      // criado_por e ultimo_acesso — a tabela em si continua enxuta
      // (Email/Papel/Status/Último acesso); Criado em/Criado por só
      // aparecem no modal de detalhe, mesma filosofia lista-mínima/
      // detalhe-completo já aplicada em Exemplares.
      const { data: perfis, error } = await sb
        .from('app_perfil')
        .select('id,user_id,email,papel,created_at')
        .order('email');
      if (error) return reply({ data: null, error: { message: mensagemSegura(error) } });

      // "Criado por": primeiro log de perfil.definir cujo detalhe.email
      // bate com o perfil (perfilDefinir não grava registro_id, só o
      // e-mail dentro do detalhe — casamos em memória em vez de tentar
      // um filtro JSONB sem precedente no projeto).
      const { data: logsDefinir } = await sb
        .from('log_auditoria')
        .select('usuario_email, criado_em, detalhe')
        .eq('acao', 'perfil.definir')
        .order('criado_em');
      const criadoPorPorEmail: Record<string, string | null> = {};
      for (const l of (logsDefinir || []) as any[]) {
        const em = l.detalhe?.email;
        if (em && !(em in criadoPorPorEmail)) criadoPorPorEmail[em] = l.usuario_email ?? null;
      }

      // Só há acesso quando o perfil aponta para a conta (user_id). Conta sem esse vínculo aguarda liberação.
      const contas = await listarContas(sb);
      const linha = (pf: any, conta: any) => ({
        email: pf?.email ?? conta.email,
        papel: pf?.papel ?? null,
        status: !conta ? 'sem_conta' : pf?.user_id === conta.id ? 'liberado' : 'aguardando',
        created_at: pf?.created_at ?? conta?.created_at ?? null,
        criado_por: criadoPorPorEmail[pf?.email] ?? null,
        // O Auth também conta a tentativa de quem ainda não foi liberado.
        ultimo_acesso: pf?.user_id && pf.user_id === conta?.id ? (conta.last_sign_in_at ?? null) : null,
      });
      const comPerfil = new Set((perfis || []).map((pf: any) => pf.email));
      const out = [
        ...contas.filter((c) => !comPerfil.has(c.email)).map((c) => linha(null, c)),
        ...(perfis || []).map((pf: any) =>
          linha(
            pf,
            contas.find((c) => c.email === pf.email),
          ),
        ),
      ];
      return reply({ data: out, error: null });
    }
    case 'perfilDefinir': {
      const { papel: novo } = p;
      const email = String(p.email ?? '');
      if (!email || !PAPEIS.includes(novo))
        return reply({ ok: false, message: 'Informe o usuário e um papel válido (admin/bibliotecario/consulta).' });
      if (novo !== 'admin') {
        const { count: outrosAdmins, error: ec } = await sb
          .from('app_perfil')
          .select('id', { count: 'exact', head: true })
          .eq('papel', 'admin')
          .not('user_id', 'is', null)
          .neq('email', email);
        if (ec) return reply({ ok: false, message: 'Erro ao verificar administradores: ' + mensagemSegura(ec) });
        if (!outrosAdmins)
          return reply({ ok: false, message: 'Não é possível alterar: é o único administrador do sistema.' });
      }
      const conta = (await listarContas(sb)).find((c) => c.email === email);
      if (!conta) return reply({ ok: false, message: 'Esta pessoa ainda não criou a conta na tela de login.' });
      const { error } = await sb
        .from('app_perfil')
        .upsert({ email, papel: novo, user_id: conta.id }, { onConflict: 'email' });
      if (error) return reply({ ok: false, message: mensagemSegura(error) });
      await logar('perfil.definir', 'app_perfil', null, { email, papel: novo });
      return reply({ ok: true, message: `Acesso de ${email} liberado como ${novo}.` });
    }
    // Novo em 18/07/2026 (feedback de design, "outra melhoria" — menu de
    // ações do perfil). Guarda-corpos: não permite remover a própria
    // conta (evita se autoexcluir do sistema por engano) nem remover o
    // último administrador (evitaria um estado sem ninguém capaz de
    // gerenciar perfis).
    case 'perfilRemover': {
      const { email } = p;
      if (!email) return reply({ ok: false, message: 'E-mail não informado.' });
      if (email === user.email) return reply({ ok: false, message: 'Você não pode remover o próprio perfil.' });
      const { data: alvo, error: eb } = await sb
        .from('app_perfil')
        .select('id, papel')
        .eq('email', email)
        .maybeSingle();
      if (eb) return reply({ ok: false, message: 'Erro ao verificar perfil: ' + mensagemSegura(eb) });
      const conta = (await listarContas(sb)).find((c) => c.email === email);
      if (!alvo && !conta) return reply({ ok: false, message: 'Perfil não encontrado.' });
      if (alvo?.papel === 'admin') {
        const { count: totalAdmins, error: ec } = await sb
          .from('app_perfil')
          .select('id', { count: 'exact', head: true })
          .eq('papel', 'admin');
        if (ec) return reply({ ok: false, message: 'Erro ao verificar administradores: ' + mensagemSegura(ec) });
        if ((totalAdmins || 0) <= 1)
          return reply({ ok: false, message: 'Não é possível remover: é o único administrador do sistema.' });
      }
      const { error } = await sb.from('app_perfil').delete().eq('email', email);
      if (error) return reply({ ok: false, message: 'Erro ao remover perfil: ' + mensagemSegura(error) });
      // O perfil sai primeiro: mesmo se apagar a conta falhar, o acesso já foi cortado.
      if (conta) {
        const { error: ec } = await sb.auth.admin.deleteUser(conta.id);
        if (ec)
          return reply({ ok: false, message: 'O acesso foi cortado, mas a conta não foi apagada. Tente de novo.' });
      }
      await logar('perfil.remover', 'app_perfil', null, { email, papel: alvo?.papel ?? null });
      return reply({ ok: true, message: `${email} removido.` });
    }
    // Dados do próprio usuário logado (acessível a qualquer papel)
    case 'meusDados': {
      const { data, error } = await sb
        .from('usuario')
        .select('usuario_id, nome, email, cpf, telefone, ativo, data_cadastro')
        .eq('email', user.email)
        .maybeSingle();
      return q({ data, error });
    }

    // Atualiza o próprio perfil (nome + telefone); qualquer papel pode usar
    case 'perfilAtualizar': {
      const { nome, telefone } = p;
      if (!nome?.trim()) return reply({ ok: false, message: 'Nome é obrigatório.' });
      const { data: u } = await sb.from('usuario').select('usuario_id').eq('email', user.email).maybeSingle();
      if (!u) return reply({ ok: false, message: 'Usuário não encontrado no sistema. Contate o administrador.' });
      const upd: Record<string, unknown> = { nome: nome.trim(), telefone: telefone?.trim() || null };
      const { error } = await sb.from('usuario').update(upd).eq('usuario_id', u.usuario_id);
      if (error) return reply({ ok: false, message: 'Erro ao salvar: ' + mensagemSegura(error) });
      await logar('perfil.atualizar', 'usuario', u.usuario_id, { nome: nome.trim() });
      return reply({ ok: true, message: 'Perfil atualizado com sucesso.' });
    }

    default:
      return null;
  }
}
