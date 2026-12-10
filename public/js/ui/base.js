/* ============================================================
   UI — renderização, manipulação do DOM e handlers de eventos.
   Lê dados via Repositories; grava via Services.
   ============================================================ */
const val = (id) => document.getElementById(id).value.trim();
const raw = (id) => document.getElementById(id).value;
const searchTerm = (id) => (document.getElementById(id)?.value || '').trim();

/* ---------- Formatadores ---------- */
const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
function fmtData(iso) {
  if (!iso) return '—';
  const parts = String(iso).split('T')[0].split('-');
  if (parts.length < 3) return iso;
  return `${parseInt(parts[2])} ${MESES[parseInt(parts[1]) - 1]} ${parts[0]}`;
}
function fmtMoeda(val) {
  return 'R$ ' + Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ---------- Instâncias de gráficos (evita criar duplicatas) ---------- */
let _chartDisp = null,
  _chartCat = null;

/* ---------- Navegação ---------- */
function showSection(id, btn) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((t) => {
    t.classList.remove('active');
    t.removeAttribute('aria-current');
  });
  document.getElementById(id).classList.add('active');
  if (btn) {
    btn.classList.add('active');
    btn.setAttribute('aria-current', 'page');
  }
  // Fecha sidebar no mobile após navegar
  if (window.innerWidth <= 900) {
    document.getElementById('sidebar').classList.add('collapsed');
  }
  pageState[id] = 1;
  if (window.lumeReact?.montar(id)) return Promise.resolve();
  const map = {
    dashboard: renderDashboard,
    usuarios: () => {
      loadUsuariosKpis();
      renderUsuarios();
    },
    livros: async () => {
      await loadSelects();
      await renderLivros();
    },
    exemplares: async () => {
      await reloadLivroSelects();
      await renderExemplares();
    },
    emprestimos: async () => {
      resetLeitorFixo('emprestimo');
      const btnNovo = document.getElementById('btnNovoEmprestimo');
      if (btnNovo) btnNovo.style.display = podeEscrever() ? '' : 'none';
      await Promise.all([reloadUsuarioSelects(), reloadExemplarSelects(), reloadLivroSelects()]);
      await renderEmprestimos();
    },
    reservas: async () => {
      resetLeitorFixo('reserva');
      const resumo = document.getElementById('reservaResumoLivro');
      if (resumo) {
        resumo.style.display = 'none';
        resumo.innerHTML = '';
      }
      // Filtro por status (18/07/2026) começa limpo a cada entrada na tela —
      // evita o bibliotecário voltar para Reservas e achar que a tabela está
      // incompleta por causa de um filtro esquecido da visita anterior.
      reservaFiltroStatus = null;
      document.getElementById('rKpiAtivasCard')?.classList.remove('usuarios-kpi-selecionado');
      document.getElementById('rKpiAtendidasCard')?.classList.remove('usuarios-kpi-selecionado');
      loadReservasKpis();
      await Promise.all([reloadUsuarioSelects(), reloadLivroSelects()]);
      await renderReservas();
    },
    multas: renderMultas,
    auditoria: async () => {
      await Promise.all([reloadAuditoriaUsuarioSelect(), popularAuditoriaFiltroAcao()]);
      await renderAuditoria();
    },
    perfis: () => {
      // Mesmo padrão de reservas: filtro por tipo começa limpo a cada
      // entrada na tela (18/07/2026, feedback de design).
      perfilFiltroTipo = null;
      ['pfKpiAdminCard', 'pfKpiBiblioCard', 'pfKpiConsultaCard', 'pfKpiPendentesCard'].forEach((id) =>
        document.getElementById(id)?.classList.remove('usuarios-kpi-selecionado'),
      );
      aoEscolherPapelPerfil();
      renderPerfis();
    },
  };
  // Retorna a promise do carregamento da seção para quem precisar aguardá-la
  // (ex.: novaAcaoParaLeitor, que só pode pré-preencher o leitor depois que
  // os selects forem recarregados). Chamadas existentes que não usam o
  // retorno continuam funcionando normalmente (fire-and-forget).
  return map[id] ? map[id]() : undefined;
}

function changePage(section, page) {
  pageState[section] = page;
  rerender(section);
  document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function filterTable(section) {
  debounce(section, () => {
    pageState[section] = 1;
    rerender(section);
  });
}
function rerender(section) {
  ({
    usuarios: renderUsuarios,
    livros: renderLivros,
    exemplares: renderExemplares,
    emprestimos: renderEmprestimos,
    reservas: renderReservas,
    multas: renderMultas,
    auditoria: renderAuditoria,
  })[section]?.();
}

/* ---------- Selects ---------- */
// Popula um <select> (ou vários, com o mesmo option set) a partir de uma lista de dados.
// Extraído dos três reload*Selects abaixo, que repetiam o mesmo padrão.
function popularSelect(ids, data, mapFn, placeholder = 'Selecione...') {
  const opts = `<option value="">${placeholder}</option>` + (data || []).map(mapFn).join('');
  (Array.isArray(ids) ? ids : [ids]).forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}
// Caches em memória das listas básicas (leitores ativos / exemplares
// disponíveis / livros). Necessárias porque o modal "Novo Empréstimo" agora
// usa uma cascata Leitor → Livro → Exemplar (item 10 do redesenho de
// 14/07/2026): o select de Exemplar é preenchido dinamicamente, filtrando
// esta lista pelo livro_id escolhido, em vez de fazer uma nova consulta ao
// servidor a cada troca de livro. As mesmas listas também alimentam os
// filtros "Leitor"/"Livro" da tela de Empréstimos.
let _leitoresAtivosData = [];
let _exemplaresDisponiveisData = [];
let _livrosBasicoData = [];

async function reloadUsuarioSelects() {
  const { data, error } = await UsuarioRepo.listarAtivosBasico();
  if (error) {
    console.warn('reloadUsuarioSelects:', error.message);
    return;
  }
  _leitoresAtivosData = data || [];
  popularSelect(
    ['emprestimoUsuario', 'reservaUsuario'],
    _leitoresAtivosData,
    (u) => `<option value="${u.usuario_id}">${sanitize(u.nome)}</option>`,
  );
  const filtroLeitor = document.getElementById('emprestimoFiltroLeitor');
  if (filtroLeitor) {
    const atual = filtroLeitor.value;
    popularSelect(
      'emprestimoFiltroLeitor',
      _leitoresAtivosData,
      (u) => `<option value="${u.usuario_id}">${sanitize(u.nome)}</option>`,
      'Todos os leitores',
    );
    filtroLeitor.value = atual;
  }
}
async function reloadExemplarSelects() {
  const { data, error } = await ExemplarRepo.listarDisponiveis();
  if (error) {
    console.warn('reloadExemplarSelects:', error.message);
    return;
  }
  _exemplaresDisponiveisData = data || [];
  // Se o modal de Novo Empréstimo estiver aberto com um livro já escolhido,
  // atualiza a lista filtrada de exemplares para refletir o dado mais recente.
  const livroSel = document.getElementById('emprestimoLivro');
  if (livroSel && livroSel.value) popularExemplarPorLivro(livroSel.value);

  // Filtro "Leitor" da tela de Exemplares (17/07/2026, feedback de design) —
  // só lista quem tem empréstimo em aberto agora (lista pequena e útil como
  // filtro, ao contrário de todos os leitores ativos da biblioteca).
  const filtroLeitorEx = document.getElementById('exemplarFiltroLeitor');
  if (filtroLeitorEx) {
    const { data: leitores, error: errLeitores } = await ExemplarRepo.leitoresComEmprestimo();
    if (!errLeitores) {
      const atual = filtroLeitorEx.value;
      popularSelect(
        'exemplarFiltroLeitor',
        leitores || [],
        (u) => `<option value="${u.usuario_id}">${sanitize(u.nome)}</option>`,
        'Todos os leitores',
      );
      filtroLeitorEx.value = atual;
    }
  }
}
async function reloadLivroSelects() {
  const { data, error } = await LivroRepo.listarBasico();
  if (error) {
    console.warn('reloadLivroSelects:', error.message);
    return;
  }
  _livrosBasicoData = data || [];
  popularSelect(
    ['exemplarLivro', 'reservaLivro', 'emprestimoLivro'],
    _livrosBasicoData,
    (l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`,
  );
  const filtroLivro = document.getElementById('emprestimoFiltroLivro');
  if (filtroLivro) {
    const atual = filtroLivro.value;
    popularSelect(
      'emprestimoFiltroLivro',
      _livrosBasicoData,
      (l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`,
      'Todos os livros',
    );
    filtroLivro.value = atual;
  }
  // Filtro de Livro na tela de Exemplares (16/07/2026, reforma da tela).
  const filtroLivroEx = document.getElementById('exemplarFiltroLivro');
  if (filtroLivroEx) {
    const atualEx = filtroLivroEx.value;
    popularSelect(
      'exemplarFiltroLivro',
      _livrosBasicoData,
      (l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`,
      'Todos os livros',
    );
    filtroLivroEx.value = atualEx;
  }
}
// Preenche o select de Exemplar do modal "Novo Empréstimo" filtrando a lista
// de disponíveis (cache local) pelo livro escolhido — sem round-trip ao
// servidor a cada troca de livro.
function popularExemplarPorLivro(livroId) {
  const sel = document.getElementById('emprestimoExemplar');
  if (!sel) return;
  const filtrados = _exemplaresDisponiveisData.filter((e) => String(e.livro_id) === String(livroId));
  if (!filtrados.length) {
    sel.innerHTML = '<option value="">Nenhum exemplar disponível para este livro</option>';
    sel.disabled = true;
    return;
  }
  sel.innerHTML =
    '<option value="">Selecione...</option>' +
    filtrados.map((e) => `<option value="${e.exemplar_id}">${sanitize(e.codigo_patrimonial)}</option>`).join('');
  sel.disabled = false;
}
async function loadSelects() {
  // ExemplarRepo.listarDisponiveis() não é mais buscado aqui: desde o
  // redesenho da tela de Empréstimos (14/07/2026), quem mantém esse cache é
  // reloadExemplarSelects() (chamado ao entrar em Empréstimos), consumido
  // por popularExemplarPorLivro() na cascata do modal "Novo Empréstimo".
  const [cats, eds, auts, livs, usus] = await Promise.all([
    CatalogoRepo.categorias(),
    CatalogoRepo.editoras(),
    CatalogoRepo.autores(),
    LivroRepo.listarBasico(),
    UsuarioRepo.listarAtivosBasico(),
  ]);
  // Cache global de autores/categorias/editoras para os seletores pesquisáveis
  // com criação rápida (chip-select de autor, combo-select de
  // categoria/editora — 17/07/2026).
  _autoresData = auts.data || [];
  _categoriasData = cats.data || [];
  _editorasData = eds.data || [];

  const catOpts =
    '<option value="">Selecione...</option>' +
    _categoriasData.map((c) => `<option value="${c.categoria_id}">${sanitize(c.nome_categoria)}</option>`).join('');
  const edOpts =
    '<option value="">Selecione...</option>' +
    _editorasData.map((e) => `<option value="${e.editora_id}">${sanitize(e.nome_editora)}</option>`).join('');
  const autOpts = _autoresData.map((a) => `<option value="${a.autor_id}">${sanitize(a.nome_autor)}</option>`).join('');

  // Modais de livro (criar / editar)
  document.getElementById('livroCategoria').innerHTML = catOpts;
  document.getElementById('livroEditora').innerHTML = edOpts;
  document.getElementById('livroAutores').innerHTML = autOpts;
  document.getElementById('editLivroCategoria').innerHTML = catOpts;
  document.getElementById('editLivroEditora').innerHTML = edOpts;
  document.getElementById('editLivroAutores').innerHTML = autOpts;

  // Filtros da tela de livros (selects ocultos + sync nos custom selects)
  const filtCatEl = document.getElementById('livroFiltroCategoria');
  if (filtCatEl) {
    filtCatEl.innerHTML =
      '<option value="">Categoria</option>' +
      _categoriasData.map((c) => `<option value="${c.categoria_id}">${sanitize(c.nome_categoria)}</option>`).join('');
    cselSyncFromHidden('cselLivroCategoria');
  }
  const filtEdEl = document.getElementById('livroFiltroEditora');
  if (filtEdEl) {
    filtEdEl.innerHTML =
      '<option value="">Editora</option>' +
      _editorasData.map((e) => `<option value="${e.editora_id}">${sanitize(e.nome_editora)}</option>`).join('');
    cselSyncFromHidden('cselLivroEditora');
  }

  // Outros selects do sistema
  document.getElementById('exemplarLivro').innerHTML =
    '<option value="">Selecione...</option>' +
    (livs.data || []).map((l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`).join('');
  const usuOpts =
    '<option value="">Selecione...</option>' +
    (usus.data || []).map((u) => `<option value="${u.usuario_id}">${sanitize(u.nome)}</option>`).join('');
  document.getElementById('emprestimoUsuario').innerHTML = usuOpts;
  document.getElementById('reservaUsuario').innerHTML = usuOpts;
  // #emprestimoExemplar não é mais populado aqui: desde o redesenho da tela
  // de Empréstimos (14/07/2026) ele é preenchido dinamicamente por
  // popularExemplarPorLivro(), filtrado pelo livro escolhido na cascata do
  // modal "Novo Empréstimo" — ver reloadExemplarSelects()/abrirModalNovoEmprestimo().
  document.getElementById('reservaLivro').innerHTML =
    '<option value="">Selecione...</option>' +
    (livs.data || []).map((l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`).join('');
}

// Rótulos em português para o campo `acao` do log de auditoria (log_auditoria).
// Usado tanto no Painel Geral (indiretamente, via Auditoria) quanto na própria
// página de Auditoria — ver renderAuditoriaTimeline().
const ACAO_PT = {
  'usuario.criar': 'Leitor cadastrado',
  'usuario.atualizar': 'Leitor atualizado',
  'usuario.inativar': 'Leitor inativado',
  'usuario.reativar': 'Leitor reativado',
  'livro.criar': 'Livro cadastrado',
  'livro.atualizar': 'Livro atualizado',
  'livro.excluir': 'Livro excluído',
  'exemplar.criar': 'Exemplar cadastrado',
  'exemplar.status': 'Status de exemplar atualizado',
  // 'exemplar.excluir' faltava neste mapa desde que a ação foi criada
  // (reforma da tela de Exemplares, 16/07/2026) — corrigido ao mexer neste
  // mapa para a criação rápida de dados auxiliares (17/07/2026).
  'exemplar.excluir': 'Exemplar excluído',
  'emprestimo.criar': 'Empréstimo registrado',
  'emprestimo.devolver': 'Livro devolvido',
  'reserva.criar': 'Reserva criada',
  'reserva.status': 'Reserva atualizada',
  'multa.pagar': 'Multa paga',
  'perfil.definir': 'Papel de acesso definido',
  'perfil.atualizar': 'Perfil próprio atualizado',
  // Criação rápida de dados auxiliares (17/07/2026) — categoria/editora/autor
  // criados a partir do modal de cadastro de Livro.
  'categoria.criar': 'Categoria cadastrada',
  'editora.criar': 'Editora cadastrada',
  'autor.criar': 'Autor cadastrado',
};
// Rótulos em português para o campo `entidade` do log de auditoria — usado
// tanto na tabela da página Auditoria quanto no filtro "Entidade".
const ENTIDADE_PT = {
  usuario: 'Leitor',
  livro: 'Livro',
  exemplar: 'Exemplar',
  emprestimo: 'Empréstimo',
  reserva: 'Reserva',
  multa: 'Multa',
  app_perfil: 'Perfil de acesso',
  categoria: 'Categoria',
  editora: 'Editora',
  autor: 'Autor',
};

/* ---------- Skeleton comum das telas paginadas (tabela + busca + paginação) ---------- */
// Extraído das seis funções render* (leitores, livros, exemplares, empréstimos,
// reservas, multas), que repetiam o mesmo esqueleto: loading -> fetch -> erro ->
// hint -> vazio -> linhas -> paginação.
async function renderPaginado({
  tbodyId,
  paginationId,
  colspan,
  section,
  fetch,
  rowFn,
  loadingMsg = 'Carregando...',
  onCount, // opcional: (count) => void — atualiza um hint de resultados
  filterRows, // opcional: (rows) => rows — filtro client-side após o fetch (ex.: livros)
  emptyMsg, // string simples -> <td class="empty-state">emptyMsg</td>
  emptyTd, // ou, para estados vazios com HTML customizado: () => tdInnerHtml (sem a classe empty-state)
  extraRowsHtml, // opcional: (rows) => string extra após as linhas mapeadas (ex.: nota das multas)
}) {
  const tbody = document.getElementById(tbodyId);
  const paginationEl = document.getElementById(paginationId);
  tbody.innerHTML = `<tr><td colspan="${colspan}" class="loading">${loadingMsg}</td></tr>`;
  const { data, count, error } = await fetch();
  if (error) {
    tbody.innerHTML = `<tr><td colspan="${colspan}" class="empty-state">Erro: ${sanitize(error.message)}</td></tr>`;
    paginationEl.innerHTML = '';
    return;
  }
  if (onCount) onCount(count);
  let rows = data || [];
  if (filterRows) rows = filterRows(rows);
  if (!rows.length) {
    tbody.innerHTML = emptyTd
      ? `<tr><td colspan="${colspan}">${emptyTd()}</td></tr>`
      : `<tr><td colspan="${colspan}" class="empty-state">${emptyMsg}</td></tr>`;
    paginationEl.innerHTML = '';
    return;
  }
  tbody.innerHTML = rows.map(rowFn).join('') + (extraRowsHtml ? extraRowsHtml(rows) : '');
  paginationEl.innerHTML = paginationHTML(count, pageState[section], section);
}
