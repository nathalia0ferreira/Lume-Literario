/* ---------- Empréstimos ----------
 * Redesenho de 14/07/2026: formulário inline virou modal (como Livros),
 * cascata Leitor→Livro→Exemplar, badges de situação com dias restantes/de
 * atraso, devolução com preview de multa, e painel de detalhes com timeline
 * (mesmos padrões visuais da Central do Leitor). */
// Sem emojis (🔴🟡🟢⚪) desde 16/07/2026 — feedback de design pediu badges
// só com as cores da identidade, sem ícones tipo "aplicativo".
// Redesenho de 19/07/2026 ("destacar visualmente atrasos"): 3 estados fixos
// — Devolvido (verde), Atrasado (vermelho), Em andamento (azul). O "Vence
// hoje" que antes virava um 4º estado de badge saiu daqui — essa informação
// agora mora só na coluna Vencimento ao lado (ver vencimentoInfoEmprestimo),
// pra não duplicar o mesmo dado com dois pesos visuais diferentes na mesma
// linha.
function situacaoEmprestimoBadge(e) {
  if (e.situacao === 'Devolvido') return { texto: 'Devolvido', classe: 'success' };
  if (e.situacao === 'Atrasado') return { texto: 'Atrasado', classe: 'danger' };
  return { texto: 'Em andamento', classe: 'info' };
}
// Coluna Detalhe (19/07/2026, feedback de design): a antiga coluna
// "Situação" misturava estado (badge) com detalhe operacional (dias) na
// mesma célula — passou a ser duas colunas. Renomeada de "Vencimento" para
// "Detalhe" na quarta rodada de feedback (mesmo dia) — pedido explícito do
// usuário, com um exemplo completo da tabela desejada; supersede o nome
// "Vencimento" da rodada anterior. Mesmo padrão de `detalheExemplarColuna`
// um texto contextual por linha. Sem "(s)" técnico —
// plural/singular corretos — e "Vence amanhã" como caso próprio (antes
// virava só "Vence em 1 dia(s)").
function detalheEmprestimoColuna(e) {
  if (e.situacao === 'Devolvido') return e.data_devolucao ? `Devolvido em ${fmtData(e.data_devolucao)}` : '—';
  if (e.situacao === 'Atrasado') {
    const n = e.dias_atraso || 0;
    return `${n} dia${n === 1 ? '' : 's'} em atraso`;
  }
  if (e.dias_restantes === 0) return 'Vence hoje';
  if (e.dias_restantes === 1) return 'Vence amanhã';
  if (e.dias_restantes != null) return `Vence em ${e.dias_restantes} dias`;
  return '';
}
async function renderEmprestimos() {
  const term = searchTerm('emprestimosSearch');
  const status = document.getElementById('emprestimoFiltroStatus')?.value || '';
  const usuario_id = document.getElementById('emprestimoFiltroLeitor')?.value || '';
  const livro_id = document.getElementById('emprestimoFiltroLivro')?.value || '';
  const vencimento = document.getElementById('emprestimoFiltroVencimento')?.value || '';
  const CM = "document.querySelectorAll('.action-menu.open').forEach(m=>m.classList.remove('open'))";
  await renderPaginado({
    tbodyId: 'emprestimosTable',
    paginationId: 'emprestimosPagination',
    colspan: 7,
    section: 'emprestimos',
    fetch: () =>
      EmprestimoRepo.pagina({
        page: pageState.emprestimos,
        pageSize: PAGE_SIZE,
        q: term,
        status,
        usuario_id,
        livro_id,
        vencimento,
      }),
    onCount: (count) => updateHint('emprestimosHint', count, term),
    emptyTd: () =>
      `<div class="livros-empty-inner"><p>Nenhum empréstimo encontrado.</p><small>Os empréstimos registrados aparecerão aqui.</small></div>`,
    rowFn: (e) => {
      const sit = situacaoEmprestimoBadge(e);
      const detalheTxt = detalheEmprestimoColuna(e);
      // Menu de ações mantém só as 2 ações reais hoje disponíveis (Ver
      // detalhes / Devolver) — feedback de 19/07/2026 pediu Renovar/Aplicar
      // multa manual/Cancelar mesmo que "implementadas futuramente", mas
      // isso contraria o princípio adotado no sistema de nunca sugerir na
      // interface uma ação que o backend não executa de verdade.
      const acoes = `<div class="action-menu-wrap">
                <button class="btn-icon" onclick="event.stopPropagation();toggleActionMenu(this)" title="Ações" aria-haspopup="true" aria-label="Ações">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
                </button>
                <div class="action-menu" role="menu">
                    <button role="menuitem" onclick="event.stopPropagation();${CM};abrirDetalhesEmprestimo('${e.emprestimo_id}')">Ver detalhes</button>
                    ${
                      podeEscrever() && !e.data_devolucao
                        ? `<button role="menuitem" class="action-menu-item--success" onclick="event.stopPropagation();${CM};abrirModalDevolucao('${e.emprestimo_id}')">Devolver</button>`
                        : ''
                    }
                </div>
               </div>`;
      // Leitor/Livro/Exemplar clicáveis (19/07/2026, "melhoria que faria
      // bastante diferença"): navegam direto pro detalhe de cada entidade
      // sem precisar sair e buscar de novo — mesmo padrão .btn-link +
      // stopPropagation já usado na tabela de Exemplares (Livro clicável).
      // A linha inteira continua abrindo o Detalhe do Empréstimo.
      return `<tr class="clickable-row" data-id="${e.emprestimo_id}" onclick="abrirDetalhesEmprestimo(this.dataset.id)">
            <td data-label="Leitor">
                <button type="button" class="btn-link" onclick="event.stopPropagation();abrirDetalhesLeitor('${e.usuario_id}')">${destacarTrecho(e.usuario_nome, term)}</button>
            </td>
            <td data-label="Livro / Exemplar">
                <button type="button" class="btn-link emprestimo-livro-titulo" onclick="event.stopPropagation();abrirDetalhesLivro('${e.livro_id}')">${destacarTrecho(e.livro_titulo, term)}</button>
                <br><button type="button" class="btn-link emprestimo-exemplar-codigo" onclick="event.stopPropagation();abrirDetalheExemplar('${e.exemplar_id}')">${destacarTrecho(e.codigo_patrimonial, term)}</button>
            </td>
            <td data-label="Retirada">${fmtData(e.data_retirada)}</td>
            <td data-label="Prazo">${fmtData(e.data_prevista)}</td>
            <td data-label="Situação">
                <span class="badge badge-${sit.classe}">${sit.texto}</span>
            </td>
            <td data-label="Detalhe">${detalheTxt ? `<span class="dias-info">${detalheTxt}</span>` : '—'}</td>
            <td class="td-actions" onclick="event.stopPropagation()">${acoes}</td>
        </tr>`;
    },
  });
}

/* --- Modal "Novo Empréstimo" (cascata Leitor → Livro → Exemplar) --- */
function abrirModalNovoEmprestimo() {
  resetLeitorFixo('emprestimo');
  const selUsuario = document.getElementById('emprestimoUsuario');
  if (selUsuario) selUsuario.value = '';
  const selLivro = document.getElementById('emprestimoLivro');
  if (selLivro) selLivro.value = '';
  const selExemplar = document.getElementById('emprestimoExemplar');
  if (selExemplar) {
    selExemplar.innerHTML = '<option value="">Selecione um livro primeiro...</option>';
    selExemplar.disabled = true;
  }
  const resumo = document.getElementById('emprestimoResumoLivro');
  if (resumo) {
    resumo.style.display = 'none';
    resumo.innerHTML = '';
  }
  // Período padrão sugerido (14 dias) — default só de front-end para agilizar
  // o preenchimento; o bibliotecário pode alterar livremente antes de
  // confirmar. Não é uma regra de negócio gravada no servidor.
  const hoje = todayStr();
  const prevista = new Date();
  prevista.setDate(prevista.getDate() + 14);
  const elRetirada = document.getElementById('emprestimoDataRetirada');
  if (elRetirada) elRetirada.value = hoje;
  const elPrevista = document.getElementById('emprestimoDataPrevista');
  if (elPrevista) elPrevista.value = prevista.toISOString().split('T')[0];
  const a = document.getElementById('emprestimoModalAlert');
  if (a) a.innerHTML = '';
  abrirModal('modalNovoEmprestimo');
}
// Ao escolher o Livro no modal: filtra os exemplares disponíveis para esse
// livro (cascata, item 10 do pedido) e busca o resumo de disponibilidade
// (item 13: disponíveis/emprestados/reservas) para orientar o bibliotecário.
async function aoEscolherLivroEmprestimo() {
  const livroId = raw('emprestimoLivro');
  const resumo = document.getElementById('emprestimoResumoLivro');
  if (!livroId) {
    const selExemplar = document.getElementById('emprestimoExemplar');
    if (selExemplar) {
      selExemplar.innerHTML = '<option value="">Selecione um livro primeiro...</option>';
      selExemplar.disabled = true;
    }
    if (resumo) {
      resumo.style.display = 'none';
      resumo.innerHTML = '';
    }
    return;
  }
  popularExemplarPorLivro(livroId);
  if (!resumo) return;
  resumo.style.display = '';
  resumo.innerHTML = '<span class="emprestimo-resumo-carregando">Carregando disponibilidade...</span>';
  const { data, error } = await LivroDisponibilidadeRepo.resumo(livroId);
  if (error || !data) {
    resumo.style.display = 'none';
    resumo.innerHTML = '';
    return;
  }
  resumo.innerHTML = `
        <span class="emprestimo-resumo-item"><strong>${data.disponiveis}</strong> disponível(is)</span>
        <span class="emprestimo-resumo-item"><strong>${data.emprestados}</strong> emprestado(s)</span>
        <span class="emprestimo-resumo-item"><strong>${data.reservas}</strong> reserva(s) ativa(s)</span>
    `;
}
// Mesmo painel de disponibilidade do modal "Novo Empréstimo" (item 13 de
// 14/07/2026), reaproveitado no formulário de Nova Reserva (17/07/2026,
// feedback de design) — ver aoEscolherLivroEmprestimo() acima. Aqui não há
// cascata de exemplar (reserva não escolhe exemplar específico), só o
// resumo de disponibilidade para o bibliotecário decidir com contexto.
// 18/07/2026, "minha maior sugestão" da rodada seguinte: passou a mostrar
// também a previsão de devolução (só quando não há exemplar disponível
// agora — é o dado que importa nesse caso) e a fila atual por nome (evita
// reserva duplicada e responde "quem já está esperando" sem sair do
// formulário).
async function aoEscolherLivroReserva() {
  const livroId = raw('reservaLivro');
  const resumo = document.getElementById('reservaResumoLivro');
  if (!resumo) return;
  if (!livroId) {
    resumo.style.display = 'none';
    resumo.innerHTML = '';
    return;
  }
  resumo.style.display = '';
  resumo.innerHTML = '<span class="emprestimo-resumo-carregando">Carregando disponibilidade...</span>';
  const { data, error } = await LivroDisponibilidadeRepo.resumo(livroId);
  if (error || !data) {
    resumo.style.display = 'none';
    resumo.innerHTML = '';
    return;
  }
  const previsao =
    data.disponiveis === 0 && data.proximaDevolucao
      ? `<span class="emprestimo-resumo-item emprestimo-resumo-linha-cheia">Última devolução prevista: <strong>${fmtData(data.proximaDevolucao)}</strong></span>`
      : '';
  const fila = (data.fila || []).length
    ? `<div class="emprestimo-resumo-linha-cheia">
             <span class="emprestimo-resumo-item"><strong>Fila atual</strong></span>
             <ol class="reserva-fila-lista">
                 ${data.fila.map((r) => `<li>${sanitize(r.usuario_nome || '—')}</li>`).join('')}
             </ol>
         </div>`
    : '';
  resumo.innerHTML = `
        <span class="emprestimo-resumo-item"><strong>${data.disponiveis}</strong> disponível(is)</span>
        <span class="emprestimo-resumo-item"><strong>${data.emprestados}</strong> emprestado(s)</span>
        <span class="emprestimo-resumo-item"><strong>${data.reservas}</strong> reserva(s) ativa(s)</span>
        ${previsao}${fila}
    `;
}
async function createEmprestimo() {
  if (pendingOp) return;
  const usuario_id = raw('emprestimoUsuario');
  const exemplar_id = raw('emprestimoExemplar');
  if (!usuario_id) {
    showAlert('emprestimoModalAlert', 'Selecione o leitor.', 'error');
    return;
  }
  if (!raw('emprestimoLivro')) {
    showAlert('emprestimoModalAlert', 'Selecione o livro.', 'error');
    return;
  }
  if (!exemplar_id) {
    showAlert('emprestimoModalAlert', 'Selecione um exemplar disponível.', 'error');
    return;
  }
  pendingOp = true;
  const btn = document.getElementById('btnCadEmprestimo');
  btn.disabled = true;
  const res = await EmprestimoService.criar({
    usuario_id,
    exemplar_id,
    data_retirada: raw('emprestimoDataRetirada'),
    data_prevista: raw('emprestimoDataPrevista'),
  });
  btn.disabled = false;
  pendingOp = false;
  if (!res.ok) {
    showAlert('emprestimoModalAlert', res.message, 'error');
    return;
  }
  fecharModal('modalNovoEmprestimo');
  showAlert('emprestimoAlert', res.message, 'success');
  pageState.emprestimos = 1;
  await Promise.all([reloadExemplarSelects(), reloadUsuarioSelects(), reloadLivroSelects()]);
  await renderEmprestimos();
}

/* --- Modal "Registrar Devolução" (confirmação com preview de multa) ---
 * Substitui o antigo confirm() nativo (item 8 do pedido) — mostra livro,
 * exemplar, datas e a multa prevista antes de confirmar. O valor previsto
 * espelha exatamente a fórmula de registrar_devolucao() no backend (fonte
 * única de verdade); a multa real gravada pode diferir só se os dias
 * mudarem entre a abertura do modal e a confirmação (ex.: virada de dia). */
let _emprestimoDevolucaoId = null;
async function abrirModalDevolucao(id) {
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  const { data: emp, error } = await EmprestimoRepo.detalhe(id);
  if (error || !emp) {
    showAlert('emprestimoAlert', 'Erro ao carregar empréstimo.', 'error');
    return;
  }
  _emprestimoDevolucaoId = id;
  document.getElementById('devolverLivroTitulo').textContent = emp.livro_titulo || '—';
  document.getElementById('devolverLeitorNome').textContent = emp.usuario_nome || '—';
  document.getElementById('devolverExemplar').textContent = emp.exemplar_codigo || '—';
  document.getElementById('devolverRetirada').textContent = fmtData(emp.data_retirada);
  document.getElementById('devolverPrevista').textContent = fmtData(emp.data_prevista);
  document.getElementById('devolverHoje').textContent = fmtData(todayStr());
  const diasWrap = document.getElementById('devolverDiasWrap');
  const multaWrap = document.getElementById('devolverMultaWrap');
  if (emp.dias_atraso > 0) {
    diasWrap.style.display = '';
    document.getElementById('devolverDias').textContent = `${emp.dias_atraso} dia(s)`;
    multaWrap.style.display = '';
    document.getElementById('devolverMulta').textContent = fmtMoeda(emp.multa_prevista ?? 0);
  } else {
    diasWrap.style.display = 'none';
    multaWrap.style.display = 'none';
  }
  abrirModal('modalDevolverEmprestimo');
}
async function confirmarDevolucao() {
  if (!_emprestimoDevolucaoId || pendingOp) return;
  const id = _emprestimoDevolucaoId;
  pendingOp = true;
  const btn = document.getElementById('btnConfirmarDevolucao');
  btn.disabled = true;
  const res = await EmprestimoService.devolver(id);
  btn.disabled = false;
  pendingOp = false;
  fecharModal('modalDevolverEmprestimo');
  showAlert('emprestimoAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  _emprestimoDevolucaoId = null;
  pageState.emprestimos = 1;
  await Promise.all([reloadExemplarSelects(), reloadUsuarioSelects()]);
  await renderEmprestimos();
}

/* --- Painel "Detalhes do Empréstimo" (kebab menu, item 9 do pedido) ---
 * Reaproveita a estrutura visual .detalhe-grid/.leitor-timeline* já criada
 * para Livros e para a Central do Leitor, com atalhos para os perfis
 * completos do leitor e do livro. */
// Sub-campos por evento (19/07/2026, "padronizar a timeline" — mesmo padrão
// visual de resumoEvento/detalhesEvento usado em Leitor/Livro). Diferente
// daquelas timelines, aqui NÃO repete Leitor/Exemplar em todo evento — já
// aparecem fixos no cabeçalho do modal (a timeline do Empréstimo é sempre
// sobre o mesmo leitor+exemplar do início ao fim, ao contrário da timeline
// de um Leitor/Livro, que mistura vários). Exceção: o evento "Empréstimo
// registrado" mostra Leitor/Exemplar mesmo assim (pedido explícito da
// quarta rodada de feedback, 19/07/2026) — é o único ponto da timeline que
// representa "o que foi combinado no início", então vale repetir ali.
// `emp` traz o contexto constante (dias_atraso, multa_valor) pros marcos
// sintéticos e pro evento de devolução, que não vêm por evento do backend
// (ver emprestimoDetalhe).
function detalhesEventoEmprestimo(ev, emp) {
  const L = (label, valor) => (valor === null || valor === undefined || valor === '' ? null : { label, valor });
  // meta:true (19/07/2026, "padronizar os eventos" — mesmo tratamento
  // aplicado a detalhesEvento/Leitor/Livro) — Responsável/Horário ganham um
  // divisor visual antes deles em linhasDetalheHTML.
  const M = (label, valor) =>
    valor === null || valor === undefined || valor === '' ? null : { label, valor, meta: true };
  const respLinha = M('Responsável', ev.responsavel ? String(ev.responsavel).split('@')[0] : null);
  const atrasoTxt = emp.dias_atraso > 0 ? `${emp.dias_atraso} dia${emp.dias_atraso === 1 ? '' : 's'}` : null;
  let linhas = [];
  switch (ev.tipo) {
    case 'emprestimo':
      linhas = [
        L('Leitor', emp.usuario_nome),
        L('Exemplar', emp.exemplar_codigo),
        L('Retirada', fmtData(emp.data_retirada)),
        L('Prazo previsto', fmtData(emp.data_prevista)),
        respLinha,
      ];
      break;
    case 'prazo_expirado':
      // Sem linha de "situação" própria (19/07/2026, sétima rodada de
      // feedback): antes afirmava "Livro ainda não devolvido", mas esse
      // marco passou a aparecer também em empréstimos já devolvidos com
      // atraso (ver emprestimoDetalhe, backend) — a frase ficaria falsa
      // nesse caso. O evento devolução, logo abaixo na timeline, já mostra
      // quantos dias de atraso houve.
      linhas = [];
      break;
    case 'devolucao':
      // Multa embutida aqui (19/07/2026, quarta rodada) em vez de um evento
      // "Multa gerada" à parte — é consequência direta e no mesmo instante
      // da devolução, não um acontecimento separado (ver emprestimoDetalhe).
      // Rótulo "Resultado" (19/07/2026, sétima rodada — mesma renomeação do
      // bloco Resumo, evita colidir com o sentido de "Situação" usado em
      // outras telas).
      linhas = [
        L('Resultado', atrasoTxt ? `${atrasoTxt} de atraso` : 'Dentro do prazo'),
        L('Multa', emp.multa_valor != null ? fmtMoeda(emp.multa_valor) : null),
        respLinha,
      ];
      break;
    case 'multa_paga':
      linhas = [respLinha];
      break;
    default:
      linhas = [respLinha];
  }
  if (ev.quando) linhas.push(M('Horário', fmtHora(ev.quando)));
  return linhas.filter(Boolean);
}
function renderEmprestimoTimeline(eventos, emp) {
  const el = document.getElementById('empDetalheTimeline');
  if (!el) return;
  if (!eventos || !eventos.length) {
    el.innerHTML = '<p class="leitor-timeline-vazia">Sem movimentações registradas.</p>';
    return;
  }
  el.innerHTML = `<div class="leitor-timeline-eventos">
        ${eventos
          .map((ev) => {
            const linhas = detalhesEventoEmprestimo(ev, emp);
            return `<div class="leitor-evento">
                <button type="button" class="leitor-evento-resumo" onclick="this.closest('.leitor-evento').classList.toggle('expandido')" aria-expanded="false">
                    <span class="leitor-evento-icone leitor-evento-icone--${ev.tipo}">${svgTimeline(ev.tipo)}</span>
                    <span class="leitor-evento-textos">
                        <span class="leitor-evento-titulo">${sanitize(ev.titulo)}${ev.valor != null ? ' · ' + fmtMoeda(ev.valor) : ''}</span>
                        <span class="leitor-evento-subtitulo">${fmtData(String(ev.quando).split('T')[0])}</span>
                    </span>
                    <svg class="leitor-evento-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                <div class="leitor-evento-detalhe">
                    ${linhasDetalheHTML(linhas)}
                </div>
            </div>`;
          })
          .join('')}
    </div>`;
}
let _emprestimoDetalheId = null;
async function abrirDetalhesEmprestimo(id) {
  _emprestimoDetalheId = id;
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  const { data: emp, error } = await EmprestimoRepo.detalhe(id);
  if (error || !emp) {
    showAlert('emprestimoAlert', 'Erro ao carregar detalhes do empréstimo.', 'error');
    return;
  }
  document.getElementById('empDetalheLivroTitulo').textContent = emp.livro_titulo || '—';
  document.getElementById('empDetalheAutores').textContent = emp.autores || '—';
  document.getElementById('empDetalheExemplarCodigo').textContent = emp.exemplar_codigo || '';

  // Badge do cabeçalho (19/07/2026, quarta rodada): mesmas 3 cores da
  // tabela, mas calculado direto de emp.data_devolucao/dias_atraso — NÃO dá
  // pra reaproveitar situacaoEmprestimoBadge(emp) aqui porque o vocabulário
  // de emp.situacao nesta resposta (emprestimoDetalhe) é diferente do de
  // vw_emprestimos_lista ("Devolvido com atraso"/"Devolvido no prazo" em vez
  // de "Devolvido"), e cairia sempre no caso padrão "Em andamento". A
  // distinção "com atraso" que o usuário também pediu no cabeçalho vive
  // melhor no bloco Resumo logo abaixo (Status + Situação separados),
  // evitando duplicar a mesma informação com duas redações diferentes.
  const sitBadge = emp.data_devolucao
    ? { texto: 'Devolvido', classe: 'success' }
    : emp.dias_atraso > 0
      ? { texto: 'Atrasado', classe: 'danger' }
      : { texto: 'Em andamento', classe: 'info' };
  document.getElementById('empDetalheStatusBadge').innerHTML =
    `<span class="badge badge-${sitBadge.classe}">${sanitize(sitBadge.texto)}</span>`;

  // Bloco Resumo (19/07/2026, quarta rodada — "assim o usuário entende
  // rapidamente o estado daquele empréstimo antes de olhar a timeline").
  document.getElementById('empDetalheStatus').textContent = emp.data_devolucao ? 'Devolvido' : 'Em andamento';
  document.getElementById('empDetalheSituacao').textContent = emp.dias_atraso > 0 ? 'Com atraso' : 'No prazo';
  document.getElementById('empDetalheRetirada').textContent = fmtData(emp.data_retirada);
  document.getElementById('empDetalhePrevista').textContent = fmtData(emp.data_prevista);

  const devolucaoWrap = document.getElementById('empDetalheDevolucaoWrap');
  if (emp.data_devolucao) {
    devolucaoWrap.style.display = '';
    document.getElementById('empDetalheDevolucao').textContent = fmtData(emp.data_devolucao);
  } else {
    devolucaoWrap.style.display = 'none';
  }
  const diasWrap = document.getElementById('empDetalheDiasWrap');
  if (emp.dias_atraso > 0) {
    diasWrap.style.display = '';
    document.getElementById('empDetalheDias').textContent = `${emp.dias_atraso} dia(s)`;
  } else {
    diasWrap.style.display = 'none';
  }
  // Responsável escondido quando vazio (19/07/2026, sétima rodada de
  // feedback) — antes mostrava "—" mesmo sem dado, o que parecia informação
  // faltando em vez de "não se aplica".
  const respWrap = document.getElementById('empDetalheResponsavelWrap');
  if (respWrap) {
    if (emp.responsavel) {
      respWrap.style.display = '';
      document.getElementById('empDetalheResponsavel').textContent = String(emp.responsavel).split('@')[0];
    } else {
      respWrap.style.display = 'none';
    }
  }

  // Bloco Relacionados (19/07/2026, quarta rodada — "conecta todas as telas
  // do sistema"): Livro/Leitor/Exemplar navegam pro detalhe de cada um;
  // Multa fica só informativa (sem tela de detalhe própria hoje, ver
  // comentário no HTML).
  const btnLivro = document.getElementById('empDetalheAbrirLivro');
  if (btnLivro) {
    btnLivro.textContent = emp.livro_titulo || '—';
    btnLivro.onclick = () => {
      fecharModal('modalDetalhesEmprestimo');
      abrirDetalhesLivro(emp.livro_id);
    };
  }
  const btnLeitor = document.getElementById('empDetalheAbrirLeitor');
  if (btnLeitor) {
    btnLeitor.textContent = emp.usuario_nome || '—';
    btnLeitor.onclick = () => {
      fecharModal('modalDetalhesEmprestimo');
      abrirDetalhesLeitor(emp.usuario_id);
    };
  }
  const btnExemplar = document.getElementById('empDetalheExemplar');
  if (btnExemplar) {
    btnExemplar.textContent = emp.exemplar_codigo || '—';
    btnExemplar.onclick = emp.exemplar_id
      ? () => {
          fecharModal('modalDetalhesEmprestimo');
          abrirDetalheExemplar(emp.exemplar_id);
        }
      : null;
  }
  const multaWrap = document.getElementById('empDetalheMultaWrap');
  if (emp.multa_valor != null) {
    multaWrap.style.display = '';
    document.getElementById('empDetalheMulta').textContent =
      fmtMoeda(emp.multa_valor) + (emp.multa_pago ? ' (paga)' : ' (pendente)');
  } else {
    multaWrap.style.display = 'none';
  }
  // Multa atual (19/07/2026, feedback de design anterior): prévia pro
  // empréstimo que ainda está em atraso e sem multa gravada — evita que o
  // bibliotecário precise abrir a tela de Multas só pra saber o valor.
  const multaPrevistaWrap = document.getElementById('empDetalheMultaPrevistaWrap');
  if (multaPrevistaWrap) {
    if (emp.multa_prevista != null) {
      multaPrevistaWrap.style.display = '';
      document.getElementById('empDetalheMultaPrevista').textContent = fmtMoeda(emp.multa_prevista);
    } else {
      multaPrevistaWrap.style.display = 'none';
    }
  }

  const btnDevolver = document.getElementById('empDetalheBtnDevolver');
  if (btnDevolver) {
    if (podeEscrever() && !emp.data_devolucao) {
      btnDevolver.style.display = '';
      btnDevolver.onclick = () => {
        fecharModal('modalDetalhesEmprestimo');
        abrirModalDevolucao(emp.emprestimo_id);
      };
    } else {
      btnDevolver.style.display = 'none';
    }
  }
  // Empréstimo já concluído (19/07/2026, feedback de design): em vez do
  // botão de devolução simplesmente sumir sem nada no lugar, oferece o
  // próximo passo mais provável — um novo empréstimo pro mesmo leitor, com
  // o campo Leitor já travado (mesmo padrão de novaAcaoParaLeitor).
  const btnNovo = document.getElementById('empDetalheBtnNovoEmprestimo');
  if (btnNovo) {
    if (podeEscrever() && emp.data_devolucao) {
      btnNovo.style.display = '';
      btnNovo.onclick = () => {
        fecharModal('modalDetalhesEmprestimo');
        abrirModalNovoEmprestimo();
        fixarLeitorNoFormulario('emprestimo', emp.usuario_id, emp.usuario_nome);
        setTimeout(() => document.getElementById('emprestimoLivro')?.focus(), 100);
      };
    } else {
      btnNovo.style.display = 'none';
    }
  }

  renderEmprestimoTimeline(emp.eventos || [], emp);
  abrirModal('modalDetalhesEmprestimo');
}
