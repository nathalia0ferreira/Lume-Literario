/* ---------- Multas ---------- */
async function renderMultas() {
  const term = searchTerm('multasSearch');
  await renderPaginado({
    tbodyId: 'multasTable',
    paginationId: 'multasPagination',
    colspan: 8,
    section: 'multas',
    fetch: () => MultaRepo.pagina({ page: pageState.multas, pageSize: PAGE_SIZE, q: term }),
    onCount: (count) => updateHint('multasHint', count, term),
    emptyMsg: 'Nenhuma multa encontrada.',
    rowFn: (m) => {
      const total = Number(m.total || 0);
      const acoes =
        podeEscrever() && !m.pago
          ? `<button class="btn btn-success btn-sm" onclick="pagarMulta('${m.multa_id}')" aria-label="Pagar multa">Pagar</button>`
          : '&#8212;';
      return `<tr>
            <td data-label="ID" title="${m.multa_id}">${String(m.multa_id).slice(0, 8)}</td>
            <td data-label="Leitor">${destacarTrecho(m.usuario_nome, term) || 'N/A'}</td>
            <td data-label="Livro">${destacarTrecho(m.livro_titulo, term) || 'N/A'}</td>
            <td data-label="Dias">${m.dias}${m.aberto ? ' *' : ''}</td>
            <td data-label="Valor/Dia">${fmtMoeda(m.valor_dia)}</td>
            <td data-label="Total"><strong>${fmtMoeda(total)}${m.aberto ? ' *' : ''}</strong></td>
            <td data-label="Situação">${m.pago ? '<span class="badge badge-success">Pago</span>' : '<span class="badge badge-danger">Pendente</span>'}</td>
            <td class="td-actions">${acoes}</td>
        </tr>`;
    },
    extraRowsHtml: (rows) =>
      rows.some((m) => m.aberto)
        ? '<tr class="note-row"><td colspan="8">* Em aberto — valor atualizado diariamente até a devolução.</td></tr>'
        : '',
  });
}
async function pagarMulta(id) {
  if (pendingOp) return;
  if (!confirm('Confirmar registro do pagamento desta multa?')) return;
  pendingOp = true;
  const res = await MultaService.pagar(id);
  pendingOp = false;
  showAlert('multaAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  await renderMultas();
}
