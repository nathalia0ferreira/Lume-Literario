/* ---------- Reservas ---------- */
// Badge de posição na fila (17/07/2026, feedback de design) — sem emoji
// (medalhas 🥇🥈🥉 sugeridas foram descartadas, mantendo o padrão já
// confirmado com o usuário de badges só por cor). 1ª posição usa
// badge-warning (dourado, "é a próxima a ser atendida"); as demais usam
// badge-info (neutro), só para não competir visualmente com a 1ª.
function filaBadgeHTML(fila) {
  if (fila == null) return '&#8212;';
  const classe = fila === 1 ? 'badge-warning' : 'badge-info';
  return `<span class="badge ${classe}">${fila}ª</span>`;
}
// Guarda a última página de linhas carregadas — abrirDetalheReserva() lê
// daqui em vez de refazer uma chamada à API (mesmo padrão de
// _auditoriaCache, ver abrirDetalheAuditoria).
let _reservasCache = [];
async function renderReservas() {
  const term = searchTerm('reservasSearch');
  await renderPaginado({
    tbodyId: 'reservasTable',
    paginationId: 'reservasPagination',
    colspan: 6,
    section: 'reservas',
    fetch: () =>
      ReservaRepo.pagina({ page: pageState.reservas, pageSize: PAGE_SIZE, q: term, status: reservaFiltroStatus }),
    // 18/07/2026: quando há filtro por status (clique num KPI), o hint deixa
    // isso explícito — sem esse aviso, "2 registro(s)" parece um resultado
    // de busca vazio, não um filtro ativo.
    onCount: (count) => {
      const hintEl = document.getElementById('reservasHint');
      if (!hintEl) return;
      const n = Number(count) || 0;
      if (term) hintEl.textContent = `${n} resultado(s) para "${term}"`;
      else if (reservaFiltroStatus) hintEl.textContent = `${n} reserva(s) — filtrando por "${reservaFiltroStatus}"`;
      else hintEl.textContent = `${n} reserva(s)`;
    },
    emptyMsg: 'Nenhuma reserva encontrada.',
    filterRows: (rows) => {
      _reservasCache = rows;
      return rows;
    },
    rowFn: (r) => {
      const bc = r.status === 'Ativa' ? 'success' : r.status === 'Atendida' ? 'info' : 'danger';
      const acoes =
        podeEscrever() && r.status === 'Ativa'
          ? `<button class="btn btn-success btn-sm" onclick="event.stopPropagation();updateReservaStatus('${r.reserva_id}','Atendida')" aria-label="Marcar como atendida">Marcar como atendida</button>
               <button class="btn btn-danger btn-sm"  onclick="event.stopPropagation();updateReservaStatus('${r.reserva_id}','Cancelada')" aria-label="Cancelar">Cancelar</button>`
          : '&#8212;';
      return `<tr class="clickable-row" data-id="${r.reserva_id}" onclick="abrirDetalheReserva(this.dataset.id)">
            <td data-label="Livro">${destacarTrecho(r.livro_titulo, term)}</td>
            <td data-label="Leitor">${destacarTrecho(r.usuario_nome, term)}</td>
            <td data-label="Fila">${r.status === 'Ativa' ? filaBadgeHTML(r.fila) : '&#8212;'}</td>
            <td data-label="Status"><span class="badge badge-${bc}">${sanitize(r.status)}</span></td>
            <td data-label="Reserva em">${fmtData(r.data_reserva)}</td>
            <td class="td-actions" onclick="event.stopPropagation()">${acoes}</td>
        </tr>`;
    },
  });
}
// Modal de Detalhes da Reserva (18/07/2026, feedback de design) — a fila
// completa do livro só faz sentido no detalhe, não na tabela (mesmo
// raciocínio "lista localiza, detalhe analisa"). Reaproveita
// livroResumoDisponibilidade (já traz a fila ordenada) em vez de criar uma
// ação de backend só para isto.
async function abrirDetalheReserva(id) {
  const r = _reservasCache.find((x) => String(x.reserva_id) === String(id));
  if (!r) return;
  document.getElementById('resDetalheLivro').textContent = r.livro_titulo || '—';
  document.getElementById('resDetalheLeitor').textContent = r.usuario_nome || '—';
  const bc = r.status === 'Ativa' ? 'success' : r.status === 'Atendida' ? 'info' : 'danger';
  document.getElementById('resDetalheStatus').innerHTML =
    `<span class="badge badge-${bc}">${sanitize(r.status)}</span>`;
  document.getElementById('resDetalheData').textContent = fmtData(r.data_reserva);

  const acoesEl = document.getElementById('resDetalheAcoes');
  const acoes =
    podeEscrever() && r.status === 'Ativa'
      ? `<button class="btn btn-success btn-sm" onclick="fecharModal('modalDetalheReserva');updateReservaStatus('${r.reserva_id}','Atendida')">Marcar como atendida</button>
           <button class="btn btn-danger btn-sm" onclick="fecharModal('modalDetalheReserva');updateReservaStatus('${r.reserva_id}','Cancelada')">Cancelar</button>`
      : '';
  acoesEl.innerHTML = `${acoes}<button class="btn btn-danger btn-sm" onclick="fecharModal('modalDetalheReserva')">Fechar</button>`;

  const filaBloco = document.getElementById('resDetalheFilaBloco');
  const filaEl = document.getElementById('resDetalheFila');
  if (r.status !== 'Ativa' || !r.livro_id) {
    filaBloco.style.display = 'none';
  } else {
    filaBloco.style.display = '';
    filaEl.innerHTML = '<p class="livro-lista-vazia">Carregando fila...</p>';
    const { data } = await LivroDisponibilidadeRepo.resumo(r.livro_id);
    const fila = data?.fila || [];
    document.getElementById('resDetalheFilaTitulo').textContent = `Fila completa (${fila.length})`;
    filaEl.innerHTML = fila.length
      ? fila
          .map(
            (
              f,
              idx,
            ) => `<div class="livro-reserva-item${String(f.reserva_id) === String(r.reserva_id) ? ' livro-reserva-item-atual' : ''}">
                <span class="livro-reserva-nome">${sanitize(f.usuario_nome || '—')}</span>
                <span class="livro-reserva-fila">${idx + 1}ª posição</span>
            </div>`,
          )
          .join('')
      : '<p class="livro-lista-vazia">Nenhuma reserva ativa para este livro.</p>';
  }
  abrirModal('modalDetalheReserva');
}
async function createReserva() {
  if (pendingOp) return;
  pendingOp = true;
  const btn = document.getElementById('btnCadReserva');
  btn.disabled = true;
  const res = await ReservaService.criar({ usuario_id: raw('reservaUsuario'), livro_id: raw('reservaLivro') });
  btn.disabled = false;
  pendingOp = false;
  showAlert('reservaAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  pageState.reservas = 1;
  loadReservasKpis();
  aoEscolherLivroReserva(); // atualiza o resumo de disponibilidade (a nova reserva já conta)
  await renderReservas();
}
async function updateReservaStatus(id, status) {
  if (pendingOp) return;
  pendingOp = true;
  const res = await ReservaService.atualizarStatus(id, status);
  pendingOp = false;
  showAlert('reservaAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  loadReservasKpis();
  await renderReservas();
}
