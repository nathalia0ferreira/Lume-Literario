/* ============================================================
   APP — inicialização, gate de autenticação e eventos globais.
   ============================================================ */

// Sidebar: abre/fecha no mobile; no computador, recolhe para uma barra só de ícones
function toggleSidebar() {
  const recolhida = document.getElementById('sidebar').classList.toggle('collapsed');
  // Sem o texto na tela, o nome aparece ao passar o mouse.
  document.querySelectorAll('.nav-item').forEach((b) => (b.title = recolhida ? b.textContent.trim() : ''));
  document.querySelector('.user-menu-btn').title = recolhida ? 'Minha conta' : '';
}

// User menu dropdown
function toggleUserMenu() {
  const btn = document.querySelector('.user-menu-btn');
  const dd = document.getElementById('userDropdown');
  const open = dd.classList.toggle('open');
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
document.addEventListener('click', (e) => {
  if (!document.getElementById('userMenu')?.contains(e.target)) {
    document.getElementById('userDropdown')?.classList.remove('open');
    document.querySelector('.user-menu-btn')?.setAttribute('aria-expanded', 'false');
  }
});

function mostrarApp() {
  document.getElementById('loginOverlay').classList.remove('active');
  document.getElementById('appRoot').style.display = '';
}

// Inicializa a aplicação após autenticação confirmada.
// aoAtualizar: já havia sessão, então abre na hora com o último papel confirmado e confere depois.
async function iniciarApp(aoAtualizar) {
  let user = null;
  try {
    user = (await AuthService.sessao())?.user;
    if (user?.email) {
      usuarioEmail = user.email;
      const nome = user.email.split('@')[0];
      const inicial = nome[0].toUpperCase();
      document.getElementById('userAvatar').textContent = inicial;
      document.getElementById('userDisplayName').textContent = nome;
    }
  } catch (err) {
    console.warn('Não foi possível carregar os dados do usuário no cabeçalho.', err);
  }

  // Guardado junto com o id: o papel de uma conta nunca vale para outra.
  const [idSalvo, papelSalvo] = (localStorage.getItem('lume:papel') || '').split(':');
  const abriuAntes = Boolean(aoAtualizar && papelSalvo && idSalvo === user?.id);
  if (abriuAntes) {
    papelAtual = papelSalvo;
    abrirApp();
  } else if (aoAtualizar) {
    // Primeira vez neste navegador: mostra ao menos a estrutura, em vez de uma página em branco.
    mostrarApp();
  }

  // RBAC: descobre o papel e ajusta a UI
  try {
    const res = await apiQuery('perfilMeu');
    if (res?.data?.papel) {
      papelAtual = res.data.papel;
      if (user) localStorage.setItem('lume:papel', `${user.id}:${papelAtual}`);
    }
    // Conta autenticada, mas sem perfil em app_perfil: a API nega tudo (403).
    // Encerra a sessão e volta ao login com o aviso, em vez de abrir a UI vazia.
    if (res?.semPerfil) {
      localStorage.removeItem('lume:papel');
      await AuthService.sair();
      document.getElementById('appRoot').style.display = 'none';
      document.getElementById('loginOverlay').classList.add('active');
      showAlert('loginAlert', res.message, 'error');
      return;
    }
  } catch (err) {
    // Sem saber o papel, a UI assume o menor privilégio; a API valida tudo no servidor de qualquer forma.
    console.error('Não foi possível carregar o papel do usuário.', err);
    papelAtual = 'consulta';
  }
  // Só agora: quem ainda não foi liberado continua no login, sem ver o sistema abrir e fechar.
  if (!abriuAntes || papelAtual !== papelSalvo) abrirApp();
}

// Mostra o sistema conforme o papelAtual e abre a página em que a pessoa estava.
function abrirApp() {
  mostrarApp();
  document.body.classList.toggle('somente-leitura', papelAtual === 'consulta');

  // Atualiza a exibição do papel no header
  const PAPEL_PT = { admin: 'Administrador', bibliotecario: 'Bibliotecário', consulta: 'Consulta' };
  document.getElementById('userDisplayRole').textContent = PAPEL_PT[papelAtual] || papelAtual;

  // RBAC: só admin vê "Perfis e Permissões" na sidebar (16/07/2026 — saiu do
  // menu do usuário e virou item de navegação; ver #nav-perfis no index.html).
  const navPerfis = document.getElementById('nav-perfis');
  if (navPerfis) navPerfis.style.display = papelAtual === 'admin' ? '' : 'none';

  // Só o admin troca a senha pela tela; quem esquece a sua é removido e cria outra conta.
  document.getElementById('menuSenha').style.display = papelAtual === 'admin' ? '' : 'none';

  // RBAC: 'consulta' não vê "Auditoria" na sidebar (expõe e-mails de equipe
  // e histórico detalhado de alterações — ver ACOES_STAFF_APENAS na Edge
  // Function). A API também bloqueia a ação caso o link seja forçado.
  const navAuditoria = document.getElementById('nav-auditoria');
  if (navAuditoria) navAuditoria.style.display = papelAtual === 'consulta' ? 'none' : '';

  // O menu nasce oculto no index.html para os itens aparecerem todos juntos, já conforme o papel.
  document.getElementById('navPrincipal').style.visibility = '';

  // Ao atualizar, volta à página em que a pessoa estava, se o papel dela ainda a permite.
  const pagina = sessionStorage.getItem('lume:pagina');
  const nav = document.getElementById('nav-' + pagina);
  if (pagina === 'meuPerfil') showMeuPerfil();
  else if (nav && nav.style.display !== 'none') showSection(pagina, nav);
  else showSection('dashboard', document.getElementById('nav-dashboard'));
}

function showMeuPerfil(focusSection) {
  document.getElementById('userDropdown')?.classList.remove('open');
  document.querySelector('.user-menu-btn')?.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((t) => {
    t.classList.remove('active');
    t.removeAttribute('aria-current');
  });
  document.getElementById('meuPerfil')?.classList.add('active');
  sessionStorage.setItem('lume:pagina', 'meuPerfil');
  window.scrollTo(0, 0);
  window.lumeReact.montar('meuPerfil', { foco: focusSection });
}

async function login() {
  const btn = document.getElementById('btnLogin');
  btn.disabled = true;
  const res = await AuthService.entrar(
    document.getElementById('loginUser').value.trim(),
    document.getElementById('loginPass').value,
  );
  if (!res.ok) {
    btn.disabled = false;
    showAlert('loginAlert', res.message, 'error');
    return;
  }
  document.getElementById('loginPass').value = '';
  await iniciarApp();
  btn.disabled = false;
}
async function logout() {
  await AuthService.sair();
  sessionStorage.removeItem('lume:pagina');
  localStorage.removeItem('lume:papel');
  location.reload();
}

// Ícones do olho
const ICON_OLHO =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICON_OLHO_CORTADO =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.1A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a16.8 16.8 0 0 1-3.1 3.9"/><path d="M6.1 6.1A16.8 16.8 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 3.1-.5"/></svg>';

function toggleLoginSenha() {
  const inp = document.getElementById('loginPass');
  const btn = document.getElementById('btnEye');
  if (!inp) return;
  const mostrar = inp.type === 'password';
  inp.type = mostrar ? 'text' : 'password';
  if (btn) {
    btn.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    btn.innerHTML = mostrar ? ICON_OLHO_CORTADO : ICON_OLHO;
  }
}
function esqueceuSenha() {
  showAlert(
    'loginAlert',
    'Peça ao administrador para remover sua conta. Depois, crie a conta de novo com outra senha.',
    'error',
  );
}

function mostrarCriarConta(mostrar) {
  document.getElementById('loginSecao').style.display = mostrar ? 'none' : '';
  document.getElementById('contaSecao').style.display = mostrar ? '' : 'none';
  document.getElementById(mostrar ? 'contaUsuario' : 'loginUser').focus();
}
async function criarConta() {
  let usuario = document.getElementById('contaUsuario').value.trim().toLowerCase();
  // O login aceita o e-mail completo do sistema; aqui também.
  if (usuario.endsWith(AUTH_DOMINIO)) usuario = usuario.slice(0, -AUTH_DOMINIO.length);
  const senha = document.getElementById('contaSenha').value;
  const avisar = (msg) => showAlert('contaAlert', msg, 'error');
  if (!usuario) return avisar('Informe o usuário.');
  if (usuario.includes('@')) return avisar('Não use @ no usuário. Digite só o nome, por exemplo: maria.silva');
  if (senha.length < 8) return avisar('A senha deve ter pelo menos 8 caracteres.');
  if (senha !== document.getElementById('contaConfirmar').value) return avisar('As senhas não coincidem.');
  const btn = document.getElementById('btnConta');
  btn.disabled = true;
  const res = await apiWrite('contaCriar', { usuario, senha });
  btn.disabled = false;
  if (!res.ok) return avisar(res.message);
  document.getElementById('formConta').reset();
  mostrarCriarConta(false);
  showAlert('loginAlert', res.message, 'success');
}

// Não espera o "load": ele só vem depois de todas as imagens, e até lá a página ficaria em branco.
document.addEventListener('DOMContentLoaded', async () => {
  let sess = null;
  try {
    sess = await AuthService.sessao();
  } catch (err) {
    console.warn('Não foi possível verificar a sessão; exibindo o login.', err);
  }
  if (sess) {
    await iniciarApp(true);
  } else {
    document.getElementById('loginOverlay').classList.add('active');
    setTimeout(() => document.getElementById('loginUser')?.focus(), 60);
  }
});
