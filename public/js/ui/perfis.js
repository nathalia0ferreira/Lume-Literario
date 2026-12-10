/* ---------- Perfis (RBAC — somente admin) ---------- */
const PAPEL_LABEL = { admin: 'Administrador', bibliotecario: 'Bibliotecário', consulta: 'Consulta' };
// Descrições curtas por papel (18/07/2026, feedback de design, item 3) —
// mostradas abaixo do <select> "Papel" no formulário, para o admin não
// precisar decorar o que cada papel pode fazer.
const PAPEL_DESCRICAO = {
  admin: 'Acesso completo ao sistema.',
  bibliotecario: 'Gerencia livros, empréstimos, reservas e multas.',
  consulta: 'Apenas visualização, sem permissão para alterar dados.',
};
function aoEscolherPapelPerfil() {
  const el = document.getElementById('perfilPapelDescricao');
  if (el) el.textContent = PAPEL_DESCRICAO[raw('perfilPapel')] || '';
}

let _perfisCache = [];
let perfilFiltroTipo = null; // 'admin' | 'bibliotecario' | 'consulta' | 'pendente' | null

// KPIs (18/07/2026, feedback de design, "eu adicionaria indicadores") —
// contados em memória a partir da lista já carregada (tela administrativa
// pequena, sem paginação no servidor) e clicáveis como filtro, mesmo
// padrão de filtrarReservasPorStatus.
function atualizarPerfisKpis(rows) {
  const porPapel = { admin: 0, bibliotecario: 0, consulta: 0 };
  let pendentes = 0;
  for (const pf of rows) {
    if (porPapel[pf.papel] != null) porPapel[pf.papel]++;
    if (!pf.user_id) pendentes++;
  }
  document.getElementById('pfKpiAdmin').textContent = porPapel.admin;
  document.getElementById('pfKpiBiblio').textContent = porPapel.bibliotecario;
  document.getElementById('pfKpiConsulta').textContent = porPapel.consulta;
  document.getElementById('pfKpiPendentes').textContent = pendentes;
}
function filtrarPerfisPorTipo(tipo) {
  perfilFiltroTipo = perfilFiltroTipo === tipo ? null : tipo;
  const marcar = (id, ativo) => document.getElementById(id)?.classList.toggle('usuarios-kpi-selecionado', ativo);
  marcar('pfKpiAdminCard', perfilFiltroTipo === 'admin');
  marcar('pfKpiBiblioCard', perfilFiltroTipo === 'bibliotecario');
  marcar('pfKpiConsultaCard', perfilFiltroTipo === 'consulta');
  marcar('pfKpiPendentesCard', perfilFiltroTipo === 'pendente');
  renderizarLinhasPerfis();
  // A tabela fica abaixo do formulário "Conceder acesso"; sem rolar, o filtro parece não fazer nada.
  if (perfilFiltroTipo) document.getElementById('perfisTable').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

const perfisBadgeCor = { admin: 'danger', bibliotecario: 'info', consulta: 'warning' };
function renderizarLinhasPerfis() {
  const tbody = document.getElementById('perfisTable');
  const rows = perfilFiltroTipo
    ? _perfisCache.filter((pf) => (perfilFiltroTipo === 'pendente' ? !pf.user_id : pf.papel === perfilFiltroTipo))
    : _perfisCache;
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-state">Nenhum perfil encontrado para este filtro.</td></tr>';
    return;
  }
  tbody.innerHTML = rows
    .map(
      (pf) => `<tr class="clickable-row" data-id="${sanitize(pf.email)}" onclick="abrirDetalhePerfil(this.dataset.id)">
        <td data-label="Email">${sanitize(pf.email) || '&#8212;'}</td>
        <td data-label="Papel"><span class="badge badge-${perfisBadgeCor[pf.papel] || 'info'}">${sanitize(PAPEL_LABEL[pf.papel] || pf.papel)}</span></td>
        <td data-label="Status">${pf.user_id ? '<span class="badge badge-success">Vinculado</span>' : '<span class="badge badge-warning">Pendente</span>'}</td>
        <td data-label="Último acesso">${pf.ultimo_acesso ? fmtData(pf.ultimo_acesso) : '<span class="text-muted">Nunca acessou</span>'}</td>
    </tr>`,
    )
    .join('');
}

async function renderPerfis() {
  const tbody = document.getElementById('perfisTable');
  tbody.innerHTML = '<tr><td colspan="4" class="loading">Carregando...</td></tr>';
  const { data, error } = await PerfilRepo.listar();
  if (error) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-state">Erro: ${sanitize(error.message)}</td></tr>`;
    return;
  }
  _perfisCache = data || [];
  if (!_perfisCache.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-state">Nenhum perfil cadastrado.</td></tr>';
    atualizarPerfisKpis([]);
    return;
  }
  atualizarPerfisKpis(_perfisCache);
  renderizarLinhasPerfis();
}

async function definirPapel() {
  if (pendingOp) return;
  const email = val('perfilEmail'),
    papel = raw('perfilPapel');
  if (!email) {
    showAlert('perfilAlert', 'Informe o e-mail do usuário.', 'error');
    return;
  }
  pendingOp = true;
  const btn = document.getElementById('btnDefinirPapel');
  btn.disabled = true;
  const res = await PerfilRepo.definir(email, papel);
  btn.disabled = false;
  pendingOp = false;
  showAlert('perfilAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  document.getElementById('perfilEmail').value = '';
  await renderPerfis();
}

// Preenche o formulário "Conceder acesso" com os dados do perfil clicado no
// modal de detalhe (18/07/2026, feedback de design, "Alterar papel") — a
// própria ação de definirPapel() já faz upsert por e-mail, então reenviar o
// formulário atualiza o papel existente em vez de criar um perfil novo.
function alterarPapelPerfil(email, papel) {
  fecharModal('modalDetalhePerfil');
  document.getElementById('perfilEmail').value = email;
  document.getElementById('perfilPapel').value = papel;
  aoEscolherPapelPerfil();
  document.getElementById('perfilEmail').scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.getElementById('perfilPapel').focus();
}

async function copiarEmailPerfil(email) {
  try {
    await navigator.clipboard.writeText(email);
    showAlert('perfilAlert', `E-mail ${email} copiado.`, 'success');
  } catch {
    showAlert('perfilAlert', 'Não foi possível copiar o e-mail.', 'error');
  }
}

async function reenviarConvitePerfil(email) {
  if (pendingOp) return;
  pendingOp = true;
  const res = await PerfilRepo.reenviarConvite(email);
  pendingOp = false;
  showAlert('perfilAlert', res.message, res.ok ? 'success' : 'error');
}

async function removerPerfil(email) {
  if (pendingOp) return;
  if (!confirm(`Remover o perfil de ${email}? A conta perde o acesso ao sistema.`)) return;
  pendingOp = true;
  const res = await PerfilRepo.remover(email);
  pendingOp = false;
  showAlert('perfilAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  fecharModal('modalDetalhePerfil');
  await renderPerfis();
}

function abrirDetalhePerfil(email) {
  const pf = _perfisCache.find((x) => x.email === email);
  if (!pf) return;
  document.getElementById('pfDetalheEmail').textContent = pf.email || '—';
  document.getElementById('pfDetalhePapel').innerHTML =
    `<span class="badge badge-${perfisBadgeCor[pf.papel] || 'info'}">${sanitize(PAPEL_LABEL[pf.papel] || pf.papel)}</span>` +
    (PAPEL_DESCRICAO[pf.papel] ? `<br /><small>${sanitize(PAPEL_DESCRICAO[pf.papel])}</small>` : '');
  document.getElementById('pfDetalheStatus').innerHTML = pf.user_id
    ? '<span class="badge badge-success">Vinculado</span>'
    : '<span class="badge badge-warning">Pendente</span>';
  document.getElementById('pfDetalheUltimoAcesso').textContent = pf.ultimo_acesso
    ? fmtData(pf.ultimo_acesso)
    : 'Nunca acessou';
  document.getElementById('pfDetalheCriadoEm').textContent = pf.created_at ? fmtData(pf.created_at) : '—';
  document.getElementById('pfDetalheCriadoPor').textContent = pf.criado_por || '—';

  const acoesEl = document.getElementById('pfDetalheAcoes');
  const acoes = podeEscrever()
    ? [
        `<button class="btn btn-outline btn-sm" data-email="${sanitize(pf.email)}" data-papel="${sanitize(pf.papel)}" onclick="alterarPapelPerfil(this.dataset.email, this.dataset.papel)">Alterar papel</button>`,
        `<button class="btn btn-outline btn-sm" data-email="${sanitize(pf.email)}" onclick="copiarEmailPerfil(this.dataset.email)">Copiar e-mail</button>`,
        !pf.user_id
          ? `<button class="btn btn-outline btn-sm" data-email="${sanitize(pf.email)}" onclick="reenviarConvitePerfil(this.dataset.email)">Reenviar convite</button>`
          : '',
        `<button class="btn btn-danger btn-sm" data-email="${sanitize(pf.email)}" onclick="removerPerfil(this.dataset.email)">Remover perfil</button>`,
      ].join('')
    : '';
  acoesEl.innerHTML = `${acoes}<button class="btn btn-danger btn-sm" onclick="fecharModal('modalDetalhePerfil')">Fechar</button>`;
  abrirModal('modalDetalhePerfil');
}
