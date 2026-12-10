/* ---------- Meu Perfil ---------- */
function fmtCPF(cpf) {
  const c = String(cpf || '').replace(/\D/g, '');
  return c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : cpf || '';
}

async function renderMeuPerfil(focusSection) {
  const { data, error } = await PerfilRepo.meusDados();
  if (error) {
    showAlert('meuPerfilAlert', 'Não foi possível carregar seus dados.', 'error');
    return;
  }

  const nome = data?.nome || '';
  const inicial = (nome || usuarioEmail || 'U')[0].toUpperCase();
  const avatarEl = document.getElementById('meuPerfilAvatar');
  if (avatarEl) avatarEl.textContent = inicial;

  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v || '';
  };
  set('meuPerfilNome', nome);
  set('meuPerfilEmail', data?.email || usuarioEmail || '');
  set('meuPerfilTelefone', data?.telefone || '');
  set('meuPerfilCPF', fmtCPF(data?.cpf));

  const PAPEL_PT = { admin: 'Administrador', bibliotecario: 'Bibliotecário', consulta: 'Consulta' };
  const BC = { admin: 'danger', bibliotecario: 'warning', consulta: 'info' };
  const papelEl = document.getElementById('meuPerfilPapelDisplay');
  if (papelEl)
    papelEl.innerHTML = `<span class="badge badge-${BC[papelAtual] || 'info'}">${PAPEL_PT[papelAtual] || papelAtual}</span>`;

  const statusEl = document.getElementById('meuPerfilStatusDisplay');
  if (statusEl)
    statusEl.innerHTML =
      data?.ativo !== false
        ? '<span class="badge badge-success">Ativo</span>'
        : '<span class="badge badge-danger">Inativo</span>';

  const criadoEl = document.getElementById('meuPerfilCriadoEm');
  const rawDate = data?.data_cadastro || null;
  if (criadoEl) criadoEl.textContent = rawDate ? fmtData(String(rawDate).split('T')[0]) : '—';

  if (focusSection === 'security') {
    setTimeout(
      () => document.getElementById('cardSeguranca')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      120,
    );
  }
}

async function salvarMeuPerfil() {
  const btn = document.getElementById('btnSalvarMeuPerfil');
  const telefone = document.getElementById('meuPerfilTelefone')?.value.trim();
  if (!nome) {
    showAlert('meuPerfilAlert', 'Nome é obrigatório.', 'error');
    return;
  }
  btn.disabled = true;
  const res = await PerfilRepo.atualizar({ nome, telefone });
  btn.disabled = false;
  showAlert(
    'meuPerfilAlert',
    res.message || (res.ok ? 'Perfil atualizado!' : 'Erro ao salvar.'),
    res.ok ? 'success' : 'error',
  );
  if (res.ok) {
    document.getElementById('userDisplayName').textContent = nome.split(' ')[0];
    const newInicial = nome[0].toUpperCase();
    const avatarEl = document.getElementById('meuPerfilAvatar');
    const headerAvatar = document.getElementById('userAvatar');
    if (avatarEl) avatarEl.textContent = newInicial;
    if (headerAvatar) headerAvatar.textContent = newInicial;
  }
}

async function alterarSenha() {
  const btn = document.getElementById('btnAlterarSenha');
  const atual = document.getElementById('senhaAtual')?.value;
  const nova = document.getElementById('senhaNova')?.value;
  const confirm = document.getElementById('senhaConfirmar')?.value;
  if (!atual || !nova || !confirm) {
    showAlert('meuPerfilSenhaAlert', 'Preencha todos os campos.', 'error');
    return;
  }
  if (nova.length < 6) {
    showAlert('meuPerfilSenhaAlert', 'A nova senha deve ter pelo menos 6 caracteres.', 'error');
    return;
  }
  if (nova !== confirm) {
    showAlert('meuPerfilSenhaAlert', 'As senhas não coincidem.', 'error');
    return;
  }
  btn.disabled = true;
  const email = document.getElementById('meuPerfilEmail')?.value || usuarioEmail;
  const reautent = await AuthService.reautenticar(email, atual);
  if (!reautent.ok) {
    btn.disabled = false;
    showAlert('meuPerfilSenhaAlert', 'Senha atual incorreta.', 'error');
    return;
  }
  const res = await AuthService.alterarSenha(nova);
  btn.disabled = false;
  if (!res.ok) {
    showAlert('meuPerfilSenhaAlert', 'Erro ao alterar senha: ' + res.message, 'error');
    return;
  }
  showAlert('meuPerfilSenhaAlert', 'Senha alterada com sucesso!', 'success');
  document.getElementById('senhaAtual').value = '';
  document.getElementById('senhaNova').value = '';
  document.getElementById('senhaConfirmar').value = '';
}
