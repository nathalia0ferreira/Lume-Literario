/* ---------- Auditoria ---------- */
// Guarda a última página de linhas carregadas — abrirDetalheAuditoria() lê
// daqui em vez de refazer uma chamada à API (a linha já tem tudo que o
// modal de detalhes precisa, ver vw_log_auditoria_lista).
let _auditoriaCache = [];

// Traduz o filtro de Período (Hoje/Esta semana/Este mês/Personalizado) em
// datas de/até (ISO local) para os filtros gte/lte de buscar_pagina() — ver
// case 'auditoriaPagina' na Edge Function.
function calcularPeriodoAuditoria() {
  const sel = document.getElementById('auditoriaFiltroPeriodo')?.value || '';
  const fimHoje = `${todayStr()}T23:59:59`;
  if (sel === 'hoje') return { de: `${todayStr()}T00:00:00`, ate: fimHoje };
  if (sel === 'semana') {
    const hoje = new Date();
    const diffSegunda = (hoje.getDay() + 6) % 7; // dias desde a última segunda-feira
    const seg = new Date(hoje);
    seg.setDate(hoje.getDate() - diffSegunda);
    return { de: `${seg.toISOString().split('T')[0]}T00:00:00`, ate: fimHoje };
  }
  if (sel === 'mes') return { de: `${todayStr().slice(0, 7)}-01T00:00:00`, ate: fimHoje };
  if (sel === 'personalizado') {
    const de = raw('auditoriaPeriodoDe');
    const ate = raw('auditoriaPeriodoAte');
    return { de: de ? `${de}T00:00:00` : '', ate: ate ? `${ate}T23:59:59` : '' };
  }
  return { de: '', ate: '' };
}

// Mostra/esconde os campos "Personalizado"; com um período pronto (não
// personalizado) já dispara o refresh — "Personalizado" espera o usuário
// escolher as datas (onchange dos próprios campos já chama renderAuditoria()).
function onAuditoriaPeriodoChange() {
  const custom = (document.getElementById('auditoriaFiltroPeriodo')?.value || '') === 'personalizado';
  document.getElementById('auditoriaPeriodoDe').style.display = custom ? '' : 'none';
  document.getElementById('auditoriaPeriodoAte').style.display = custom ? '' : 'none';
  pageState.auditoria = 1;
  if (!custom) renderAuditoria();
}

// Popula o filtro "Usuário" com os e-mails distintos que já têm registro de
// auditoria (mesma restrição de RBAC de auditoriaPagina — ver ACOES_STAFF_APENAS).
async function reloadAuditoriaUsuarioSelect() {
  const sel = document.getElementById('auditoriaFiltroUsuario');
  if (!sel) return;
  const atual = sel.value;
  const { data } = await AuditoriaRepo.usuarios();
  sel.innerHTML =
    '<option value="">Todos os usuários</option>' +
    (data || []).map((e) => `<option value="${sanitize(e)}">${sanitize(e)}</option>`).join('');
  if (atual) sel.value = atual;
}

// Popula o filtro "Ação" a partir do mesmo mapa de rótulos usado na lista —
// ACAO_PT é a única fonte de rótulos em português para `acao`.
function popularAuditoriaFiltroAcao() {
  const sel = document.getElementById('auditoriaFiltroAcao');
  if (!sel) return;
  const atual = sel.value;
  sel.innerHTML =
    '<option value="">Todas as ações</option>' +
    Object.entries(ACAO_PT)
      .map(([valor, rotulo]) => `<option value="${valor}">${sanitize(rotulo)}</option>`)
      .join('');
  if (atual) sel.value = atual;
}

async function renderAuditoria() {
  const term = searchTerm('auditoriaSearch');
  const usuario = document.getElementById('auditoriaFiltroUsuario')?.value || '';
  const acao = document.getElementById('auditoriaFiltroAcao')?.value || '';
  const entidade = document.getElementById('auditoriaFiltroEntidade')?.value || '';
  const { de, ate } = calcularPeriodoAuditoria();
  await renderPaginado({
    tbodyId: 'auditoriaTable',
    paginationId: 'auditoriaPagination',
    colspan: 5,
    section: 'auditoria',
    fetch: () =>
      AuditoriaRepo.pagina({
        page: pageState.auditoria,
        pageSize: PAGE_SIZE,
        q: term,
        usuario,
        acao,
        entidade,
        de,
        ate,
      }),
    onCount: (count) => updateHint('auditoriaHint', count, term),
    emptyMsg: 'Nenhum registro de auditoria encontrado.',
    filterRows: (rows) => {
      _auditoriaCache = rows;
      return rows;
    },
    rowFn: (r) => {
      const quando = r.criado_em ? `${fmtData(r.criado_em)} ${fmtHora(r.criado_em)}` : '—';
      const quem = (r.usuario_email || '').split('@')[0] || '—';
      const descr = ACAO_PT[r.acao] || r.acao;
      const codigo = r.registro_id ? String(r.registro_id).slice(0, 8) : '—';
      return `<tr class="clickable-row" data-id="${r.id}" onclick="abrirDetalheAuditoria(this.dataset.id)">
            <td data-label="Data/Hora">${quando}</td>
            <td data-label="Usuário">${sanitize(quem)}</td>
            <td data-label="Ação">${destacarTrecho(descr, term)}</td>
            <td data-label="Entidade">${sanitize(ENTIDADE_PT[r.entidade] || r.entidade || '—')}</td>
            <td data-label="Código" title="${sanitize(r.registro_id || '')}">${sanitize(codigo)}</td>
        </tr>`;
    },
  });
}

function abrirDetalheAuditoria(id) {
  const r = _auditoriaCache.find((x) => String(x.id) === String(id));
  if (!r) return;
  document.getElementById('audDetalheUsuario').textContent = r.usuario_email || '—';
  document.getElementById('audDetalheData').textContent = r.criado_em
    ? `${fmtData(r.criado_em)} às ${fmtHora(r.criado_em)}`
    : '—';
  document.getElementById('audDetalheEntidade').textContent = ENTIDADE_PT[r.entidade] || r.entidade || '—';
  document.getElementById('audDetalheCodigo').textContent = r.registro_id || '—';

  const alteracoes = r.detalhe?.alteracoes;
  const wrap = document.getElementById('audDetalheAlteracoes');
  if (Array.isArray(alteracoes) && alteracoes.length) {
    // Caso "Campo alterado / Valor anterior / Novo valor" — usuario.atualizar,
    // exemplar.status e reserva.status capturam o "antes" (ver Edge Function).
    wrap.innerHTML = `<h4 class="livro-detalhe-subtitulo">O que mudou</h4>
        <div class="auditoria-alteracoes">
            ${alteracoes
              .map(
                (a) => `<div class="auditoria-alteracao-item">
                    <span class="auditoria-alteracao-campo">${sanitize(a.campo)}</span>
                    <span class="auditoria-alteracao-de">${sanitize(a.de ?? '—')}</span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="auditoria-alteracao-seta"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    <span class="auditoria-alteracao-para">${sanitize(a.para ?? '—')}</span>
                </div>`,
              )
              .join('')}
        </div>`;
  } else if (r.detalhe && Object.keys(r.detalhe).length) {
    // Ações sem diff estruturado (ex.: livro.atualizar, multa.pagar) ainda
    // mostram o que foi registrado, em formato bruto label:valor — decisão
    // deliberada: nem toda ação captura "antes/depois".
    wrap.innerHTML = `<h4 class="livro-detalhe-subtitulo">Detalhes registrados</h4>
        <div class="detalhe-grid">
            ${Object.entries(r.detalhe)
              .map(
                ([k, v]) =>
                  `<div class="detalhe-item"><span class="detalhe-label">${sanitize(k)}</span><span class="detalhe-valor">${sanitize(String(v))}</span></div>`,
              )
              .join('')}
        </div>`;
  } else {
    wrap.innerHTML = '<p class="leitor-timeline-vazia">Nenhum detalhe adicional registrado para esta ação.</p>';
  }
  abrirModal('modalDetalheAuditoria');
}
