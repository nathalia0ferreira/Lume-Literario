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
// dados: valores iniciais para uma tela React (ex.: leitor já escolhido vindo de outra tela).
function showSection(id, btn, dados) {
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
  if (window.lumeReact?.montar(id, dados)) return Promise.resolve();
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
async function reloadExemplarSelects() {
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
  const livros = data || [];
  popularSelect('exemplarLivro', livros, (l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`);
  // Filtro de Livro na tela de Exemplares (16/07/2026, reforma da tela).
  const filtroLivroEx = document.getElementById('exemplarFiltroLivro');
  if (filtroLivroEx) {
    const atualEx = filtroLivroEx.value;
    popularSelect(
      'exemplarFiltroLivro',
      livros,
      (l) => `<option value="${l.livro_id}">${sanitize(l.titulo)}</option>`,
      'Todos os livros',
    );
    filtroLivroEx.value = atualEx;
  }
}
async function loadSelects() {
  const [cats, eds, auts, livs] = await Promise.all([
    CatalogoRepo.categorias(),
    CatalogoRepo.editoras(),
    CatalogoRepo.autores(),
    LivroRepo.listarBasico(),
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
}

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
