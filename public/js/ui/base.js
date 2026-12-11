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
  // Recarga (busca/filtro/página) mantém as linhas atuais esmaecidas; só a primeira carga mostra o esqueleto.
  const wrap = tbody.closest('.table-wrap');
  const temLinhas = tbody.rows.length && !tbody.querySelector('.loading, .empty-state, .linha-esqueleto');
  if (temLinhas) wrap?.classList.add('atualizando');
  else
    tbody.innerHTML =
      `<tr class="linha-esqueleto" aria-hidden="true">${'<td><span class="esqueleto"></span></td>'.repeat(colspan)}</tr>`.repeat(
        5,
      ) + `<tr class="sr-only"><td colspan="${colspan}">${loadingMsg}</td></tr>`;
  wrap?.setAttribute('aria-busy', 'true');
  const { data, count, error } = await fetch();
  wrap?.classList.remove('atualizando');
  wrap?.setAttribute('aria-busy', 'false');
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
