// Perfis de acesso e dados do usuário logado.
import type { Contexto } from '../comum.ts';
import { mensagemSegura, PAPEIS, q, reply } from '../comum.ts';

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

      // "Último acesso": vem de auth.users (last_sign_in_at), não de
      // app_perfil — só a Admin API expõe isso, e só a chave de serviço
      // (já usada nesta função) tem permissão para chamá-la. Falha de
      // forma silenciosa (perfis sem essa info, não a listagem inteira)
      // caso a chamada admin não esteja disponível no ambiente.
      let ultimoAcessoPorUserId: Record<string, string | null> = {};
      try {
        const { data: usersPage } = await sb.auth.admin.listUsers({ perPage: 1000 });
        for (const u of usersPage?.users || []) ultimoAcessoPorUserId[u.id] = u.last_sign_in_at ?? null;
      } catch (_) {
        /* segue sem "último acesso" se a Admin API falhar */
      }

      const out = (perfis || []).map((pf: any) => ({
        ...pf,
        criado_por: criadoPorPorEmail[pf.email] ?? null,
        ultimo_acesso: pf.user_id ? (ultimoAcessoPorUserId[pf.user_id] ?? null) : null,
      }));
      return reply({ data: out, error: null });
    }
    case 'perfilDefinir': {
      const { papel: novo } = p;
      const senha = String(p.senha ?? '');
      // O Auth guarda o e-mail em minúsculas; com maiúsculas o perfil nunca seria vinculado à conta.
      let email = String(p.email ?? '')
        .trim()
        .toLowerCase();
      // Mesmo domínio que a tela de login completa (AUTH_DOMINIO em public/js/auth.js).
      if (email && !email.includes('@')) email += '@lume.local';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !PAPEIS.includes(novo))
        return reply({
          ok: false,
          message: 'Informe um usuário ou e-mail e um papel válido (admin/bibliotecario/consulta).',
        });
      // O Auth usa bcrypt, que ignora o que passa de 72 bytes.
      if (senha && (senha.length < 8 || new TextEncoder().encode(senha).length > 72))
        return reply({ ok: false, message: 'A senha deve ter de 8 a 72 caracteres.' });
      if (novo !== 'admin') {
        const { count: outrosAdmins, error: ec } = await sb
          .from('app_perfil')
          .select('id', { count: 'exact', head: true })
          .eq('papel', 'admin')
          .neq('email', email);
        if (ec) return reply({ ok: false, message: 'Erro ao verificar administradores: ' + mensagemSegura(ec) });
        if (!outrosAdmins)
          return reply({ ok: false, message: 'Não é possível alterar: é o único administrador do sistema.' });
      }
      const { data: atual, error: ea } = await sb.from('app_perfil').select('user_id').eq('email', email).maybeSingle();
      if (ea) return reply({ ok: false, message: 'Erro ao verificar perfil: ' + mensagemSegura(ea) });
      let contaId: string | null = null;
      if (senha) {
        if (atual?.user_id)
          return reply({
            ok: false,
            message: 'Este usuário já tem login. Para mudar só o papel, deixe a senha em branco.',
          });
        const { data: conta, error: eu } = await sb.auth.admin.createUser({
          email,
          password: senha,
          email_confirm: true,
        });
        if (eu) {
          const motivos: Record<string, string> = {
            email_exists: 'Já existe uma conta com este login. Conceda o acesso com a senha em branco.',
            weak_password: 'Senha fraca. Use uma senha mais longa, com letras, números e símbolos.',
          };
          return reply({
            ok: false,
            message: motivos[eu.code ?? ''] ?? 'Não foi possível criar o login. Tente novamente.',
          });
        }
        contaId = conta.user.id;
      }
      const { error } = await sb
        .from('app_perfil')
        .upsert({ email, papel: novo, ...(contaId && { user_id: contaId }) }, { onConflict: 'email' });
      if (error) {
        // Sem desfazer, a conta ficaria sem perfil e uma nova tentativa diria que o login já existe.
        if (contaId) await sb.auth.admin.deleteUser(contaId);
        return reply({ ok: false, message: mensagemSegura(error) });
      }
      await logar('perfil.definir', 'app_perfil', null, { email, papel: novo, ...(contaId && { login_criado: true }) });
      if (contaId) return reply({ ok: true, message: `Login de ${email} criado com o papel ${novo}.` });
      const falta = atual?.user_id ? '' : ' Se a pessoa ainda não tem login, informe uma senha para criar.';
      return reply({ ok: true, message: `Papel de ${email} definido como ${novo}.${falta}` });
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
      if (!alvo) return reply({ ok: false, message: 'Perfil não encontrado.' });
      if (alvo.papel === 'admin') {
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
      await logar('perfil.remover', 'app_perfil', null, { email, papel: alvo.papel });
      return reply({ ok: true, message: `Perfil de ${email} removido.` });
    }
    // Reenvia o convite de acesso (magic link) via Admin API — só faz
    // sentido para perfis ainda pendentes (user_id nulo). Depende de SMTP
    // configurado no projeto Supabase; se não estiver, retorna erro
    // amigável em vez de estourar 500.
    case 'perfilReenviarConvite': {
      const { email } = p;
      if (!email) return reply({ ok: false, message: 'E-mail não informado.' });
      const { data: alvo, error: eb } = await sb.from('app_perfil').select('user_id').eq('email', email).maybeSingle();
      if (eb) return reply({ ok: false, message: 'Erro ao verificar perfil: ' + mensagemSegura(eb) });
      if (!alvo) return reply({ ok: false, message: 'Perfil não encontrado.' });
      if (alvo.user_id)
        return reply({
          ok: false,
          message: 'Este perfil já está vinculado a uma conta — não é um convite pendente.',
        });
      try {
        const { error } = await sb.auth.admin.inviteUserByEmail(email);
        if (error) return reply({ ok: false, message: 'Erro ao reenviar convite: ' + mensagemSegura(error) });
      } catch (e) {
        return reply({
          ok: false,
          message: 'Não foi possível reenviar o convite. Verifique se o envio de e-mail está configurado no projeto.',
        });
      }
      await logar('perfil.reenviar_convite', 'app_perfil', null, { email });
      return reply({ ok: true, message: `Convite reenviado para ${email}.` });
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
