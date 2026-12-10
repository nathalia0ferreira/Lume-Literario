/* ---------- Livros ---------- */
function abrirModalNovoLivro() {
  ['livroTitulo', 'livroISBN', 'livroAno'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  comboInit('comboNovoCategoria', 'categoria', 'livroCategoria', '', '');
  comboInit('comboNovoEditora', 'editora', 'livroEditora', '', '');
  const a = document.getElementById('livroModalAlert');
  if (a) a.innerHTML = '';
  chipInit('novoAutores', []);
  abrirModal('modalNovoLivro');
}

// Badge de disponibilidade — tabela de Livros. Revisado em 16/07/2026:
// antes misturava três formatos ("Indisponível" / "Disponível" / "1/2
// disponíveis") dependendo do caso; feedback de design pediu um único
// formato consistente ("X/Y") com a cor do badge carregando o status.
function disponibilidadeBadgeHTML(disp, total) {
  if (!total) return `<span class="badge badge-neutro" title="Sem exemplares cadastrados">0/0</span>`;
  const classe = disp === 0 ? 'danger' : disp === total ? 'success' : 'warning';
  const titulo =
    disp === 0
      ? 'Indisponível'
      : disp === total
        ? 'Todos os exemplares disponíveis'
        : `${disp} de ${total} exemplares disponíveis`;
  return `<span class="badge badge-${classe}" title="${titulo}">${disp}/${total}</span>`;
}
// Coluna Reservas da tabela de Livros (19/07/2026, quinta rodada de
// feedback): antes vinha embutida como um chip dentro da célula de
// Título/Autores ("misturava identificação do livro com circulação",
// nas palavras do usuário) — agora é sua própria coluna, um pouco no
// mesmo espírito da separação Situação/Detalhe já aplicada a
// Empréstimos e Exemplares. Só o número (sem exemplares, não há fila).
function reservasColunaHTML(count) {
  if (!count) return '&#8212;';
  return `<span class="badge-reserva-count" title="${count} reserva${count === 1 ? '' : 's'} ativa${count === 1 ? '' : 's'}">${count}</span>`;
}
// Versão "pill" do cabeçalho do painel de Detalhes do Livro — revisada em
// 19/07/2026 (quinta rodada de feedback: "Disponibilidade" como rótulo
// era óbvio pelo contexto — é o único indicador do cabeçalho — e repetir
// a fração ("0/1") ao lado da palavra de status ("Indisponível") dizia a
// mesma coisa duas vezes, o mesmo tipo de redundância já apontada na
// tabela. Agora é só o status (cor + palavra) mais uma frase natural com
// a contagem embutida ("0 de 1 exemplar disponível"), sem repetir o "0/1"
// como um número solto ao lado.
function disponibilidadeStatusHTML(disp, total) {
  let classe = 'neutro',
    status = 'Sem exemplares',
    detalhe = 'Nenhum exemplar cadastrado';
  if (total) {
    if (disp === 0) {
      classe = 'danger';
      status = 'Indisponível';
    } else if (disp === total) {
      classe = 'success';
      status = 'Disponível';
    } else {
      classe = 'warning';
      status = 'Parcialmente disponível';
    }
    const substantivo = total === 1 ? 'exemplar disponível' : 'exemplares disponíveis';
    detalhe = `${disp} de ${total} ${substantivo}`;
  }
  return `<div class="livro-disponibilidade-status livro-disponibilidade-status--${classe}">
        <span class="livro-disponibilidade-status-texto">${status}</span>
        <span class="livro-disponibilidade-status-detalhe">${detalhe}</span>
    </div>`;
}
async function renderLivros() {
  const term = searchTerm('livrosSearch');
  const filtCat = document.getElementById('livroFiltroCategoria')?.value || '';
  const filtEd = document.getElementById('livroFiltroEditora')?.value || '';
  const filtDsp = document.getElementById('livroFiltroDisponibilidade')?.value || '';
  const CM = "document.querySelectorAll('.action-menu.open').forEach(m=>m.classList.remove('open'))";
  const BOOK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
  const temFiltros = term || filtCat || filtEd || filtDsp;
  await renderPaginado({
    tbodyId: 'livrosTable',
    paginationId: 'livrosPagination',
    colspan: 6,
    section: 'livros',
    loadingMsg: 'Carregando acervo...',
    fetch: () => LivroRepo.pagina({ page: pageState.livros, pageSize: PAGE_SIZE, q: term }),
    filterRows: (rows) => {
      if (filtCat) rows = rows.filter((l) => String(l.categoria_id) === filtCat);
      if (filtEd) rows = rows.filter((l) => String(l.editora_id) === filtEd);
      if (filtDsp === 'disponiveis') rows = rows.filter((l) => (l.disp || 0) > 0);
      if (filtDsp === 'sem_exemplares') rows = rows.filter((l) => (l.total_ex || 0) === 0);
      return rows;
    },
    emptyTd: () =>
      `<div class="livros-empty-inner">${BOOK_SVG}<p>${temFiltros ? 'Nenhum livro encontrado.' : 'Nenhum livro cadastrado.'}</p><small>${temFiltros ? 'Tente outros termos ou remova os filtros.' : 'Clique em <strong>Novo Livro</strong> para adicionar o primeiro livro ao acervo.'}</small></div>`,
    // Coluna Exemplares desmembrada em Disponibilidade + Reservas (19/07/2026,
    // quinta rodada de feedback): "capacidade, disponibilidade e empréstimos"
    // misturados numa célula só ("visualmente pesado", nas palavras do
    // usuário) viram duas colunas enxutas — a tabela responde só "posso
    // emprestar esse livro agora?"; os números completos (total/emprestados/
    // baixados) ficam no Detalhe do Livro, já reorganizado no bloco Resumo.
    rowFn: (l) => {
      const totalEx = l.total_ex || 0;
      const disp = l.disp || 0;
      // "Ver detalhes" foi removido do menu de três pontos (ficaria redundante
      // com o clique na linha, que já abre os mesmos detalhes) — crítica final
      // do pedido de 14/07/2026. O menu passa a ter só ações administrativas.
      const acoes = podeEscrever()
        ? `<div class="action-menu-wrap">
                <button class="btn-icon" onclick="toggleActionMenu(this)" title="Ações" aria-haspopup="true" aria-label="Ações">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
                </button>
                <div class="action-menu" role="menu">
                    <button role="menuitem" onclick="${CM};openEditLivro(this.closest('tr').dataset.id)">Editar</button>
                    <button role="menuitem" onclick="${CM};abrirGerenciarExemplares(this.closest('tr').dataset.id)">Controle de Exemplares</button>
                    <div class="action-menu-divider"></div>
                    <button role="menuitem" class="action-menu-item--danger" onclick="${CM};deleteLivro(this.closest('tr').dataset.id)">Excluir</button>
                </div>
               </div>`
        : '&#8212;';
      return `<tr class="livro-row" data-id="${l.livro_id}" onclick="abrirDetalhesLivro(this.dataset.id)">
            <td data-label="Livro">
                <span class="livro-titulo-cell">${destacarTrecho(l.titulo, term)}</span>
                <br><span class="livro-autor-cell">${destacarTrecho(l.autores, term) || ''}</span>
            </td>
            <td data-label="Categoria">${l.nome_categoria ? `<span class="chip chip-categoria">${sanitize(l.nome_categoria)}</span>` : '&#8212;'}</td>
            <td data-label="Editora"><span class="livro-editora-cell">${sanitize(l.nome_editora) || '&#8212;'}</span></td>
            <td data-label="Disponibilidade">${disponibilidadeBadgeHTML(disp, totalEx)}</td>
            <td data-label="Reservas">${reservasColunaHTML(l.reservas_ativas || 0)}</td>
            <td class="td-actions" onclick="event.stopPropagation()">${acoes}</td>
        </tr>`;
    },
  });
}

async function createLivro() {
  if (pendingOp) return;
  const dados = {
    titulo: val('livroTitulo'),
    isbn: val('livroISBN'),
    ano: parseInt(raw('livroAno')) || null,
    categoria_id: raw('livroCategoria'),
    editora_id: raw('livroEditora'),
    autoresIds: chipGetIds('novoAutores'),
  };
  pendingOp = true;
  const btn = document.getElementById('btnCadLivro');
  btn.disabled = true;
  const res = await LivroService.criar(dados);
  btn.disabled = false;
  pendingOp = false;
  showAlert('livroModalAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  fecharModal('modalNovoLivro');
  showAlert('livroAlert', res.message, 'success');
  pageState.livros = 1;
  await reloadLivroSelects();
  await renderLivros();
}

async function openEditLivro(livro_id) {
  // Salva filtros ativos antes de recarregar selects (loadSelects recria os dropdowns)
  const _fc = document.getElementById('livroFiltroCategoria')?.value;
  const _fe = document.getElementById('livroFiltroEditora')?.value;
  const _fd = document.getElementById('livroFiltroDisponibilidade')?.value;
  await loadSelects();
  if (_fc != null && document.getElementById('livroFiltroCategoria')) {
    document.getElementById('livroFiltroCategoria').value = _fc;
    cselSyncFromHidden('cselLivroCategoria');
  }
  if (_fe != null && document.getElementById('livroFiltroEditora')) {
    document.getElementById('livroFiltroEditora').value = _fe;
    cselSyncFromHidden('cselLivroEditora');
  }
  if (_fd != null && document.getElementById('livroFiltroDisponibilidade')) {
    document.getElementById('livroFiltroDisponibilidade').value = _fd;
    cselSyncFromHidden('cselLivroDisp');
  }
  const { data: livro, error } = await LivroRepo.obterParaEdicao(livro_id);
  if (error || !livro) {
    showAlert('livroAlert', 'Erro ao carregar livro.', 'error');
    return;
  }
  document.getElementById('editLivroId').value = livro.livro_id;
  document.getElementById('editLivroTitulo').value = livro.titulo;
  document.getElementById('editLivroISBN').value = livro.isbn;
  document.getElementById('editLivroAno').value = livro.ano_publicacao || '';
  const catAtual = _categoriasData.find((c) => String(c.categoria_id) === String(livro.categoria_id));
  const edAtual = _editorasData.find((e) => String(e.editora_id) === String(livro.editora_id));
  comboInit(
    'comboEditCategoria',
    'categoria',
    'editLivroCategoria',
    livro.categoria_id,
    catAtual?.nome_categoria || '',
  );
  comboInit('comboEditEditora', 'editora', 'editLivroEditora', livro.editora_id, edAtual?.nome_editora || '');
  const idsAtuais = (livro.livro_autor || []).map((la) => String(la.autor_id));
  const preSelected = _autoresData
    .filter((a) => idsAtuais.includes(String(a.autor_id)))
    .map((a) => ({ id: String(a.autor_id), nome: a.nome_autor }));
  chipInit('editAutores', preSelected);
  const editAlert = document.getElementById('livroEditAlert');
  if (editAlert) editAlert.innerHTML = '';
  abrirModal('modalLivro');
}

async function updateLivro() {
  const dados = {
    titulo: val('editLivroTitulo'),
    isbn: val('editLivroISBN'),
    ano: parseInt(raw('editLivroAno')) || null,
    categoria_id: raw('editLivroCategoria'),
    editora_id: raw('editLivroEditora'),
    autoresIds: chipGetIds('editAutores'),
  };
  const id = document.getElementById('editLivroId').value;
  const btn = document.getElementById('btnSalvarLivro');
  btn.disabled = true;
  const res = await LivroService.atualizar(id, dados);
  btn.disabled = false;
  if (!res.ok) {
    showAlert('livroEditAlert', res.message, 'error');
    return;
  }
  fecharModal('modalLivro');
  showAlert('livroAlert', res.message, 'success');
  await reloadLivroSelects();
  await renderLivros();
}

/* --- Detalhes & Exclusão de Livros --- */
let _livroDetalheId = null;
// Guarda o objeto completo retornado por livroDetalhe (inclui eventos e
// exemplares) para telas derivadas — hoje o drill-down por exemplar — lerem
// sem precisar de uma nova chamada ao backend. Ver abrirDetalheExemplar.
let _livroDetalheCache = null;
let _pendingDeleteId = null;

// Rótulos e cores do status do exemplar — fonte única, usada em toda a
// aplicação (tabela de Exemplares, cards do Detalhe do Livro, Gerenciar
// Exemplares, Detalhe do Exemplar). Revisado em 16/07/2026 (reforma da tela
// de Exemplares): novo status Manutenção (cinza/neutro); Baixado deixou de
// ser neutro e passou a "danger" (vinho) — inversão explícita do esquema
// anterior, pedida no feedback de design ("Disponível verde / Emprestado
// dourado / Baixado vinho / Manutenção cinza"). "Reservado" nunca chegou a
// ser usado como status real de exemplar (não há fluxo que o atribua) e
// saiu do mapa.
const EXEMPLAR_STATUS_PT = {
  Disponivel: 'Disponível',
  Emprestado: 'Emprestado',
  Manutencao: 'Manutenção',
  Baixado: 'Baixado',
};
const EXEMPLAR_BADGE_CLASSE = { Disponivel: 'success', Emprestado: 'warning', Manutencao: 'neutro', Baixado: 'danger' };
// "Atrasado" deixou de ser um pseudo-status do badge em 19/07/2026 (feedback
// de design): "o exemplar continua emprestado — quem está atrasado é o
// empréstimo". Situação volta a refletir só o estado físico real
// (Disponível/Emprestado/Manutenção/Baixado); o atraso passou a viver só na
// coluna Detalhe (ver detalheExemplarColuna, logo abaixo). Substitui o
// esquema anterior (17/07/2026) que usava .badge-overdue para esse caso —
// a classe continua na folha de estilo, ainda usada pela tela de Multas.
function situacaoExemplarBadge(ex) {
  return { texto: EXEMPLAR_STATUS_PT[ex.status] || ex.status, classe: EXEMPLAR_BADGE_CLASSE[ex.status] || 'info' };
}
// Coluna "Detalhe" da tabela principal de Exemplares (19/07/2026, feedback
// de design): "Situação" virou só o estado físico (badge acima); o que está
// acontecendo agora — leitor/prazo/atraso do empréstimo atual, motivo/data
// da baixa — mora aqui, como uma única linha de texto contextual por status.
// updated_at (vw_exemplares_lista) funciona como "última alteração de
// status" porque é o único UPDATE que a aplicação faz em `exemplar`.
// Revisado em 19/07/2026 (sexta rodada de feedback): Baixado agora mostra
// data E motivo juntos (antes era um ou outro, dependendo se a data
// existia) — as duas informações são independentes e ambas relevantes.
// Emprestado/Atrasado trocou o separador "•" por duas linhas (<br>) — texto
// mais longo (nome + atraso) ficava apertado numa linha só. Disponível
// ganhou o texto completo "Disponível para empréstimo" em vez do genérico
// "Pronto para empréstimo". O `<br>` é seguro aqui porque o retorno vai
// para dentro de `<span class="dias-info">` via innerHTML (ver
// renderExemplares), sem sanitize() adicional no meio.
function detalheExemplarColuna(ex) {
  if (ex.status === 'Baixado') {
    const data = ex.updated_at ? fmtData(String(ex.updated_at).split('T')[0]) : null;
    const motivo = ex.motivo_baixa ? sanitize(ex.motivo_baixa) : null;
    if (data && motivo) return `Baixado em ${data}<br>Motivo: ${motivo}`;
    if (data) return `Baixado em ${data}`;
    return motivo ? `Motivo: ${motivo}` : 'Baixado';
  }
  if (ex.status === 'Manutencao') {
    const data = ex.updated_at ? fmtData(String(ex.updated_at).split('T')[0]) : null;
    return data ? `Em manutenção desde ${data}` : 'Em manutenção';
  }
  if (ex.status === 'Emprestado') {
    const nome = ex.usuario_nome ? sanitize(ex.usuario_nome) : 'Leitor';
    if (ex.atrasado && ex.dias_atraso) {
      return `${nome}<br>${ex.dias_atraso} dia${ex.dias_atraso === 1 ? '' : 's'} de atraso`;
    }
    if (ex.data_prevista) return `${nome}<br>devolução ${fmtData(ex.data_prevista)}`;
    return nome;
  }
  return 'Disponível para empréstimo';
}
// Ordem de exibição por status no modal Controle de Exemplares (19/07/2026,
// oitava rodada de feedback — "o bibliotecário normalmente quer encontrar
// primeiro os exemplares utilizáveis"): Disponível e Emprestado primeiro
// (ainda em circulação de verdade), Manutenção e Baixado por último (fora de
// uso). Grupos sem nenhum exemplar simplesmente não aparecem.
const EXEMPLAR_GERENCIAR_ORDEM = ['Disponivel', 'Emprestado', 'Manutencao', 'Baixado'];
const EXEMPLAR_GERENCIAR_GRUPO_TITULO = {
  Disponivel: 'Disponíveis',
  Emprestado: 'Emprestados',
  Manutencao: 'Em manutenção',
  Baixado: 'Baixados',
};
// Info contextual do card de exemplar (19/07/2026, oitava rodada de
// feedback — "cada status deveria mostrar informações diferentes" / "não
// mostrar sempre Motivo, só faz sentido quando está baixado"): um bloco
// .detalhe-item por campo relevante ao status atual, reaproveitando o mesmo
// par rótulo/valor já usado no bloco Resumo dos modais de Empréstimo/
// Exemplar — mesma informação de detalheExemplarColuna (tabela principal de
// Exemplares), só que como campos rotulados em vez de texto corrido.
function exemplarGerenciarInfoHTML(ex) {
  const item = (label, valor) =>
    `<div class="detalhe-item"><span class="detalhe-label">${label}</span><span class="detalhe-valor">${valor}</span></div>`;
  if (ex.status === 'Baixado') {
    const blocos = [];
    if (ex.motivo_baixa) blocos.push(item('Motivo da baixa', sanitize(ex.motivo_baixa)));
    if (ex.updated_at) blocos.push(item('Baixado em', fmtData(String(ex.updated_at).split('T')[0])));
    return blocos.join('');
  }
  if (ex.status === 'Manutencao') {
    return ex.updated_at ? item('Em manutenção desde', fmtData(String(ex.updated_at).split('T')[0])) : '';
  }
  if (ex.status === 'Emprestado') {
    const nome = ex.usuario_nome ? sanitize(ex.usuario_nome) : 'Leitor';
    const blocos = [item('Emprestado para', nome)];
    if (ex.atrasado && ex.dias_atraso) {
      blocos.push(item('Atraso', `${ex.dias_atraso} dia${ex.dias_atraso === 1 ? '' : 's'}`));
    } else if (ex.data_prevista) {
      blocos.push(item('Previsão', fmtData(ex.data_prevista)));
    }
    return blocos.join('');
  }
  return '<p class="exemplar-gerenciar-disponivel">Pronto para empréstimo.</p>';
}
// Cards do modal Controle de Exemplares, agrupados por status (19/07/2026,
// oitava rodada de feedback — "ainda parece um CRUD de exemplares, não um
// gerenciador"): substitui a antiga lista de linhas simples (código + botões
// de texto soltos) por cards com menu kebab, no mesmo padrão de Ver
// detalhes/Alterar status/Excluir já usado na tabela principal de
// Exemplares — inclusive o mesmo tratamento de Emprestado (ações
// desabilitadas com tooltip em vez de escondidas, já que a linha some da
// lista assim que o exemplar é devolvido, então não há razão pra esconder).
function renderExemplaresGerenciarCards(exemplares, container) {
  if (!container) return;
  if (!exemplares || !exemplares.length) {
    container.innerHTML = '<p class="livro-lista-vazia">Nenhum exemplar cadastrado.</p>';
    return;
  }
  const CM = "document.querySelectorAll('.action-menu.open').forEach(m=>m.classList.remove('open'))";
  const grupos = EXEMPLAR_GERENCIAR_ORDEM.map((status) => ({
    status,
    itens: exemplares.filter((ex) => ex.status === status),
  })).filter((g) => g.itens.length);

  container.innerHTML = grupos
    .map((g) => {
      const cards = g.itens
        .map((ex) => {
          const sit = situacaoExemplarBadge(ex);
          const codigoSan = sanitize(ex.codigo_patrimonial);
          const itensMenu =
            ex.status !== 'Emprestado'
              ? `<button role="menuitem" onclick="${CM};abrirDetalheExemplar('${ex.exemplar_id}', true)">Ver detalhes</button>
                 <div class="action-menu-divider"></div>
                 <button role="menuitem" onclick="${CM};abrirAlterarStatusExemplarGerenciar('${ex.exemplar_id}', '${jsAttr(ex.codigo_patrimonial)}', '${ex.status}')">Alterar status</button>
                 <div class="action-menu-divider"></div>
                 <button role="menuitem" class="action-menu-item--danger" onclick="${CM};deleteExemplar('${ex.exemplar_id}', true)">Excluir</button>`
              : `<button role="menuitem" onclick="${CM};abrirDetalheExemplar('${ex.exemplar_id}', true)">Ver detalhes</button>
                 <div class="action-menu-divider"></div>
                 <button role="menuitem" disabled title="Registre a devolução antes de alterar o status ou excluir">Alterar status</button>
                 <div class="action-menu-divider"></div>
                 <button role="menuitem" disabled title="Registre a devolução antes de alterar o status ou excluir">Excluir</button>`;
          return `<div class="exemplar-gerenciar-card">
              <div class="exemplar-gerenciar-card-topo">
                <span class="codigo-patrimonial">${codigoSan}</span>
                <span class="badge badge-${sit.classe}">${sanitize(sit.texto)}</span>
                <div class="action-menu-wrap">
                  <button class="btn-icon" onclick="toggleActionMenu(this)" title="Ações" aria-haspopup="true" aria-label="Ações">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
                  </button>
                  <div class="action-menu" role="menu">${itensMenu}</div>
                </div>
              </div>
              <div class="exemplar-gerenciar-card-info">${exemplarGerenciarInfoHTML(ex)}</div>
            </div>`;
        })
        .join('');
      return `<div class="exemplar-gerenciar-grupo">
          <p class="exemplar-gerenciar-grupo-titulo">${EXEMPLAR_GERENCIAR_GRUPO_TITULO[g.status]} (${g.itens.length})</p>
          <div class="exemplar-gerenciar-grupo-cards">${cards}</div>
        </div>`;
    })
    .join('');
}

// Cards de exemplar (16/07/2026, read-only) — versão do painel de Detalhes
// do Livro. Cada card é clicável e abre o histórico daquele exemplar
// específico (abrirDetalheExemplar, sempre via backend desde a reforma da
// tela de Exemplares — ver exemplarDetalhe).
function renderExemplaresCards(exemplares, container, eventos = []) {
  if (!container) return;
  if (!exemplares || !exemplares.length) {
    container.innerHTML = '<p class="livro-lista-vazia">Nenhum exemplar cadastrado.</p>';
    return;
  }
  // Data do último empréstimo + total de empréstimos por exemplar (16/07 e
  // 19/07/2026) — calculados a partir da timeline já carregada (eventos vêm
  // do mais recente para o mais antigo), sem chamada nova ao backend.
  // Revisado em 19/07/2026 (quinta rodada de feedback): o card antes também
  // mostrava um número solto sem rótulo (reservaIndicadorHTML) que o
  // usuário leu como "provavelmente empréstimos" — na verdade era a
  // contagem de reservas do livro, já repetida no chip "Reservas" do
  // Resumo e na lista de Reservas ao lado. Removido daqui (redundante) e
  // substituído pelo número que realmente faltava: total de empréstimos
  // deste exemplar específico, ao lado da data do último.
  const ultimoEmprestimoPorExemplar = {};
  const totalEmprestimosPorExemplar = {};
  for (const ev of eventos) {
    if (ev.tipo === 'emprestimo' && ev.exemplar) {
      if (!ultimoEmprestimoPorExemplar[ev.exemplar]) ultimoEmprestimoPorExemplar[ev.exemplar] = ev.quando;
      totalEmprestimosPorExemplar[ev.exemplar] = (totalEmprestimosPorExemplar[ev.exemplar] || 0) + 1;
    }
  }
  container.innerHTML = exemplares
    .map((ex) => {
      const sit = situacaoExemplarBadge(ex);
      // 18/07/2026: as linhas de Com/Até/Atraso saíram daqui — esse card já
      // é clicável e leva ao modal de detalhe (abrirDetalheExemplar), que
      // mostra tudo. "Último empréstimo"/"Total de empréstimos" continuam:
      // não são redundantes com o modal quando o exemplar está disponível/
      // baixado (não há empréstimo atual pra mostrar lá).
      let info = '';
      const total = totalEmprestimosPorExemplar[ex.codigo_patrimonial] || 0;
      if (ex.status !== 'Emprestado' && total) {
        const ultimo = ultimoEmprestimoPorExemplar[ex.codigo_patrimonial];
        info = `<span class="exemplar-card-info">Último empréstimo ${fmtData(String(ultimo).split('T')[0])}<br>Total de empréstimos: ${total}</span>`;
      }
      return `<button type="button" class="exemplar-card" onclick="abrirDetalheExemplar('${ex.exemplar_id}', true)">
            <span class="exemplar-card-codigo codigo-patrimonial">${sanitize(ex.codigo_patrimonial)}</span>
            <span class="badge badge-${sit.classe}">${sanitize(sit.texto)}</span>
            ${info}
            <span class="exemplar-card-acao">Ver detalhes</span>
        </button>`;
    })
    .join('');
}

// Bloco "Circulação" do Detalhe do Livro — tudo calculado no cliente a
// partir do array de eventos que livroDetalhe já retorna, sem endpoint novo.
// Revisado em 16/07/2026: "Última movimentação" genérica virou "Última
// devolução" + "Última reserva" (junto de "Último empréstimo"), que o
// feedback de design considerou "muito mais útil".
// Tipos considerados "movimentação" para fins de Última movimentação —
// tudo que representa circulação de verdade (não cadastro/baixa/multa).
const TIPOS_MOVIMENTACAO = new Set(['emprestimo', 'devolucao', 'reserva', 'reserva_atendida', 'reserva_cancelada']);
function computarCirculacao(eventos) {
  const emprestimos = eventos.filter((e) => e.tipo === 'emprestimo');
  const devolucoes = eventos.filter((e) => e.tipo === 'devolucao');
  const reservas = eventos.filter((e) => e.tipo === 'reserva');
  return {
    totalEmprestimos: emprestimos.length,
    devolucoesNoPrazo: devolucoes.filter((e) => !(e.dias_atraso > 0)).length,
    devolucoesAtrasadas: devolucoes.filter((e) => e.dias_atraso > 0).length,
    // eventos já vêm ordenados do mais recente para o mais antigo (backend).
    ultimoEmprestimo: emprestimos[0] || null,
    ultimaDevolucao: devolucoes[0] || null,
    ultimaReserva: reservas[0] || null,
    // "Última movimentação" (19/07/2026, quinta rodada de feedback): resumo
    // de um único evento, o mais recente de qualquer tipo de circulação —
    // "ela resume tudo", nas palavras do usuário — antes das 3 linhas
    // específicas (que continuam existindo, mais detalhadas).
    ultimaMovimentacao: eventos.find((e) => TIPOS_MOVIMENTACAO.has(e.tipo)) || null,
  };
}

async function abrirDetalhesLivro(id) {
  _livroDetalheId = id;
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  const { data: livro, error } = await LivroRepo.detalhe(id);
  if (error || !livro) {
    showAlert('livroAlert', 'Erro ao carregar detalhes.', 'error');
    return;
  }
  _livroDetalheCache = livro;

  document.getElementById('detalheTitulo').textContent = livro.titulo || '—';
  document.getElementById('detalheAutores').textContent = livro.autores || '—';
  document.getElementById('detalheCategoriaLinha').textContent = livro.categoria_nome || '—';
  document.getElementById('detalheISBN').textContent = livro.isbn || '—';
  document.getElementById('detalheAno').textContent = livro.ano_publicacao || '—';
  document.getElementById('detalheEditora').textContent = livro.editora_nome || '—';
  document.getElementById('detalheCategoria').textContent = livro.categoria_nome || '—';

  const exemplares = livro.exemplares || [];
  const est = livro.estatisticas || {};
  const baixados = exemplares.filter((e) => e.status === 'Baixado').length;
  document.getElementById('livroEstTotal').textContent = est.totalExemplares ?? 0;
  document.getElementById('livroEstDisponiveis').textContent = est.disponiveis ?? 0;
  document.getElementById('livroEstReservas').textContent = est.reservasAtivas ?? 0;
  const elBaixados = document.getElementById('livroEstBaixados');
  if (elBaixados) elBaixados.textContent = baixados;
  document.getElementById('detalheDisponibilidadeBadge').innerHTML = disponibilidadeStatusHTML(
    est.disponiveis ?? 0,
    est.totalExemplares ?? 0,
  );

  renderExemplaresCards(exemplares, document.getElementById('livroDetalheExemplares'), livro.eventos || []);

  const reservas = livro.reservas || [];
  const reservasTituloEl = document.getElementById('livroDetalheReservasTitulo');
  if (reservasTituloEl) reservasTituloEl.textContent = reservas.length ? `Reservas (${reservas.length})` : 'Reservas';
  const reservasEl = document.getElementById('livroDetalheReservas');
  if (reservasEl) {
    // Data da reserva (19/07/2026, quinta rodada de feedback): "assim o
    // bibliotecário entende há quanto tempo a pessoa está esperando" — vem
    // pronta do backend (reservas ativas já trazem data_reserva).
    reservasEl.innerHTML = reservas.length
      ? reservas
          .map(
            (r) => `<div class="livro-reserva-item">
                <span class="livro-reserva-nome">${sanitize(r.usuario_nome || '—')}</span>
                <span class="livro-reserva-fila">${r.fila}ª posição</span>
                <span class="livro-reserva-data">desde ${fmtData(r.data_reserva)}</span>
            </div>`,
          )
          .join('')
      : '<p class="livro-lista-vazia">Nenhuma reserva ativa para este livro.</p>';
  }

  const eventos = livro.eventos || [];
  // "Devoluções no prazo" e "Reservas ativas" saíram do bloco de métricas em
  // 16/07/2026 — o segundo já aparece em livroEstReservas (chip "Reservas"),
  // e o primeiro não era um sinal acionável (o mockup do feedback só lista
  // a contagem de atraso, que é o que pede atenção).
  const circ = computarCirculacao(eventos);
  const elUltimaMov = document.getElementById('livroUltimaMovimentacao');
  if (elUltimaMov) {
    elUltimaMov.textContent = circ.ultimaMovimentacao
      ? `${tituloEvento(circ.ultimaMovimentacao)} — ${fmtData(String(circ.ultimaMovimentacao.quando).split('T')[0])}`
      : 'Nenhuma registrada';
  }
  const elCircEmp = document.getElementById('livroCircEmprestimos');
  if (elCircEmp) elCircEmp.textContent = circ.totalEmprestimos;
  const elCircAtraso = document.getElementById('livroCircAtrasadas');
  if (elCircAtraso) elCircAtraso.textContent = circ.devolucoesAtrasadas;
  const elUltimoEmp = document.getElementById('livroUltimoEmprestimo');
  if (elUltimoEmp) {
    elUltimoEmp.textContent = circ.ultimoEmprestimo
      ? fmtData(String(circ.ultimoEmprestimo.quando).split('T')[0])
      : 'Nenhum registrado';
  }
  const elUltimaDev = document.getElementById('livroUltimaDevolucao');
  if (elUltimaDev) {
    elUltimaDev.textContent = circ.ultimaDevolucao
      ? fmtData(String(circ.ultimaDevolucao.quando).split('T')[0])
      : 'Nenhuma registrada';
  }
  const elUltimaRes = document.getElementById('livroUltimaReserva');
  if (elUltimaRes) {
    elUltimaRes.textContent = circ.ultimaReserva
      ? fmtData(String(circ.ultimaReserva.quando).split('T')[0])
      : 'Nenhuma registrada';
  }

  renderLivroTimeline(eventos);

  const escreve = podeEscrever();
  const btnEdit = document.getElementById('btnEditarDetalhe');
  if (btnEdit) btnEdit.style.display = escreve ? '' : 'none';
  const btnGerenciar = document.getElementById('btnGerenciarExemplaresDetalheLivro');
  if (btnGerenciar) btnGerenciar.style.display = escreve ? '' : 'none';
  const btnNovaReserva = document.getElementById('btnNovaReservaDetalheLivro');
  if (btnNovaReserva) btnNovaReserva.style.display = escreve ? '' : 'none';
  const btnNovoEmp = document.getElementById('btnNovoEmprestimoDetalheLivro');
  if (btnNovoEmp) btnNovoEmp.style.display = escreve ? '' : 'none';

  abrirModal('modalDetalhesLivro');
}

/* --- "Novo Empréstimo" a partir do painel de Detalhes do Livro ---
 * Mesmo espírito do atalho equivalente na Central do Leitor:
 * abre o modal já com o Livro definido, dispensando reescolhê-lo, e move o
 * foco para o campo que ainda falta (Leitor). */
async function novoEmprestimoDoLivro() {
  const livroId = _livroDetalheId;
  if (!livroId) return;
  fecharModal('modalDetalhesLivro');
  await showSection('emprestimos', document.getElementById('nav-emprestimos'));
  abrirModalNovoEmprestimo();
  const selLivro = document.getElementById('emprestimoLivro');
  if (selLivro) selLivro.value = livroId;
  await aoEscolherLivroEmprestimo();
  setTimeout(() => document.getElementById('emprestimoUsuario')?.focus(), 100);
}
/* --- "Nova Reserva" a partir do painel de Detalhes do Livro (19/07/2026,
 * quinta rodada de feedback) --- mesmo espírito de novoEmprestimoDoLivro,
 * mas a tela de Reservas ainda usa formulário inline (não modal — ver "O
 * que ainda falta" na auditoria), então aqui basta navegar até a seção e
 * pré-selecionar o Livro, sem abrir modal nenhum. */
async function novaReservaDoLivro() {
  const livroId = _livroDetalheId;
  if (!livroId) return;
  fecharModal('modalDetalhesLivro');
  await showSection('reservas', document.getElementById('nav-reservas'));
  const selLivro = document.getElementById('reservaLivro');
  if (selLivro) selLivro.value = livroId;
  await aoEscolherLivroReserva();
  setTimeout(() => document.getElementById('reservaUsuario')?.focus(), 100);
}

function deleteLivro(id) {
  _pendingDeleteId = id;
  abrirModal('modalConfirmarExclusao');
}

async function _confirmarDelete() {
  if (!_pendingDeleteId || pendingOp) return;
  const id = _pendingDeleteId;
  _pendingDeleteId = null;
  pendingOp = true;
  const res = await LivroService.excluir(id);
  pendingOp = false;
  fecharModal('modalConfirmarExclusao');
  showAlert('livroAlert', res.message, res.ok ? 'success' : 'error');
  if (res.ok) {
    pageState.livros = 1;
    await reloadLivroSelects();
    await renderLivros();
  }
}
