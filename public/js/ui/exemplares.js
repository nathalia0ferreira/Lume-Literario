/* --- Detalhe do Exemplar (16/07/2026, reforma da tela de Exemplares) ---
 * Antes (drill-down a partir do Livro) reaproveitava o cache de
 * livroDetalhe sem chamar o backend. Unificado agora: sempre chama
 * exemplarDetalhe, tanto a partir da tela de Exemplares quanto do card do
 * Livro — histórico mais completo (inclui mudanças de status/baixa, que
 * livroDetalhe não tinha) e um único caminho de código para manter.
 * `origemLivro` controla o botão "Voltar ao Livro" e para onde a tela
 * volta depois de excluir/alterar status. */
let _detalheExemplarId = null;
let _detalheExemplarCodigo = null;
let _detalheExemplarStatusAtual = null;
let _detalheExemplarOrigemLivro = false;

async function abrirDetalheExemplar(exemplarId, origemLivro = false) {
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  const { data: ex, error } = await ExemplarRepo.detalhe(exemplarId);
  if (error || !ex) {
    showAlert(origemLivro ? 'livroAlert' : 'exemplarAlert', 'Erro ao carregar detalhes do exemplar.', 'error');
    return;
  }
  _detalheExemplarId = ex.exemplar_id;
  _detalheExemplarCodigo = ex.codigo_patrimonial;
  _detalheExemplarStatusAtual = ex.status;
  _detalheExemplarOrigemLivro = origemLivro;

  document.getElementById('detalheExemplarCodigo').textContent = ex.codigo_patrimonial || '—';
  const livroEl = document.getElementById('detalheExemplarLivro');
  if (livroEl) {
    // Livro clicável (17/07/2026, feedback sobre a relação Livro↔Exemplar):
    // fecha este modal e abre o Detalhe do Livro — mesma navegação "Voltar
    // ao Livro" já usada quando o exemplar é aberto a partir de lá.
    // .detalhe-titulo-livro-link (não .btn-link genérico, que é pequeno/
    // pensado para links inline em tabelas) — mantém o peso visual de título
    // do cabeçalho mesmo sendo um botão clicável (feedback de 17/07/2026:
    // "o título do livro merece um peso maior" que o código do exemplar).
    livroEl.innerHTML = ex.livro_id
      ? `<button type="button" class="detalhe-titulo-livro-link" onclick="fecharModal('modalDetalheExemplar');abrirDetalhesLivro('${ex.livro_id}')">${sanitize(ex.livro_titulo || '—')}</button>`
      : sanitize(ex.livro_titulo || '—');
  }
  const sitDetalhe = situacaoExemplarBadge(ex);
  document.getElementById('detalheExemplarStatus').innerHTML =
    `<span class="badge badge-${sitDetalhe.classe}">${sanitize(sitDetalhe.texto)}</span>`;
  // Status também como texto no bloco "Situação do exemplar" (19/07/2026,
  // feedback de design) — o badge no cabeçalho é a identidade visual da
  // tela; esse campo deixa o bloco autocontido, legível sem precisar
  // olhar de volta para o topo do modal.
  const statusTextoEl = document.getElementById('detalheExemplarStatusTexto');
  if (statusTextoEl) statusTextoEl.textContent = sitDetalhe.texto;

  // Grid de Informações (17/07/2026): dados bibliográficos herdados do
  // Livro (ISBN/Categoria/Editora/Ano) + dados próprios da cópia física.
  document.getElementById('detalheExemplarIsbn').textContent = ex.livro_isbn || '—';
  document.getElementById('detalheExemplarCategoria').textContent = ex.livro_categoria || '—';
  document.getElementById('detalheExemplarEditora').textContent = ex.livro_editora || '—';
  document.getElementById('detalheExemplarAno').textContent = ex.livro_ano || '—';
  document.getElementById('detalheExemplarCadastro').textContent = ex.created_at
    ? fmtData(String(ex.created_at).split('T')[0])
    : '—';
  document.getElementById('detalheExemplarTotalEmprestimos').textContent = ex.totalEmprestimos || 0;

  // "Último empréstimo" e "Responsável pela baixa" não vêm prontos do
  // backend — derivados aqui da timeline (eventos já chega ordenada do
  // mais recente para o mais antigo), evitando mais uma consulta no servidor.
  const eventos = ex.eventos || [];
  const ultimoEmprestimoEv = eventos.find((ev) => ev.tipo === 'emprestimo');
  // "Último uso" clicável (19/07/2026, sexta rodada de feedback): a data vem
  // da timeline (acima), mas o ID pra navegar até o Detalhe do Empréstimo
  // vem de ultimo_emprestimo_id (exemplarDetalhe, backend) — os eventos da
  // timeline não carregam emprestimo_id. Sem histórico, fica só texto.
  const ultimoUsoEl = document.getElementById('detalheExemplarUltimoEmprestimo');
  if (ultimoUsoEl) {
    const dataTxt = ultimoEmprestimoEv ? fmtData(String(ultimoEmprestimoEv.quando).split('T')[0]) : 'Nunca emprestado';
    ultimoUsoEl.innerHTML = ex.ultimo_emprestimo_id
      ? `<button type="button" class="btn-link detalhe-valor" onclick="fecharModal('modalDetalheExemplar');abrirDetalhesEmprestimo('${ex.ultimo_emprestimo_id}')">${sanitize(dataTxt)}</button>`
      : sanitize(dataTxt);
  }

  const motivoWrap = document.getElementById('detalheExemplarMotivoWrap');
  const dataBaixaWrap = document.getElementById('detalheExemplarDataBaixaWrap');
  const respBaixaWrap = document.getElementById('detalheExemplarResponsavelBaixaWrap');
  if (ex.status === 'Baixado' && ex.motivo_baixa) {
    motivoWrap.style.display = '';
    document.getElementById('detalheExemplarMotivo').textContent = sanitize(ex.motivo_baixa);
    // Data da baixa (19/07/2026, feedback de design): updated_at funciona
    // como "última alteração de status" — único UPDATE que a aplicação faz
    // em `exemplar` (ver comentário em exemplarDetalhe, no backend).
    if (dataBaixaWrap) {
      if (ex.updated_at) {
        dataBaixaWrap.style.display = '';
        document.getElementById('detalheExemplarDataBaixa').textContent = fmtData(String(ex.updated_at).split('T')[0]);
      } else {
        dataBaixaWrap.style.display = 'none';
      }
    }
    const ultimaBaixaEv = eventos.find((ev) => ev.tipo === 'status_alterado' && ev.para === 'Baixado');
    if (ultimaBaixaEv?.responsavel) {
      respBaixaWrap.style.display = '';
      document.getElementById('detalheExemplarResponsavelBaixa').textContent = String(ultimaBaixaEv.responsavel).split(
        '@',
      )[0];
    } else {
      respBaixaWrap.style.display = 'none';
    }
  } else {
    motivoWrap.style.display = 'none';
    if (dataBaixaWrap) dataBaixaWrap.style.display = 'none';
    respBaixaWrap.style.display = 'none';
  }

  // "Empréstimo atual" só aparece quando o exemplar está emprestado.
  // 18/07/2026, feedback de design: Retirada e Prazo agora são campos
  // sempre visíveis (não competem mais por um único rótulo), e Atraso
  // aparece como um campo a mais — não substituindo Prazo — quando o
  // empréstimo está vencido. Isso concentra no modal tudo que a lista
  // principal de Exemplares deixou de mostrar inline.
  const atualBloco = document.getElementById('detalheExemplarAtualBloco');
  if (ex.status === 'Emprestado') {
    atualBloco.style.display = '';
    document.getElementById('detalheExemplarLeitorAtual').textContent = ex.usuario_nome || '—';
    document.getElementById('detalheExemplarRetiradaAtual').textContent = ex.data_retirada
      ? fmtData(ex.data_retirada)
      : '—';
    document.getElementById('detalheExemplarPrevisaoAtual').textContent = ex.data_prevista
      ? fmtData(ex.data_prevista)
      : '—';
    const atrasoWrap = document.getElementById('detalheExemplarAtrasoWrap');
    if (ex.atrasado && ex.dias_atraso) {
      if (atrasoWrap) atrasoWrap.style.display = '';
      document.getElementById('detalheExemplarAtrasoAtual').textContent =
        `${ex.dias_atraso} dia${ex.dias_atraso === 1 ? '' : 's'}`;
    } else if (atrasoWrap) {
      atrasoWrap.style.display = 'none';
    }
    // "Ver empréstimo" (19/07/2026, sexta rodada de feedback): navega até o
    // Detalhe do Empréstimo em andamento (emprestimo_atual_id).
    const btnVerEmp = document.getElementById('detalheExemplarVerEmprestimo');
    if (btnVerEmp) {
      btnVerEmp.style.display = ex.emprestimo_atual_id ? '' : 'none';
      btnVerEmp.onclick = () => {
        fecharModal('modalDetalheExemplar');
        abrirDetalhesEmprestimo(ex.emprestimo_atual_id);
      };
    }
  } else {
    atualBloco.style.display = 'none';
  }

  const reservas = ex.reservasAtivasLivro || [];
  const reservasBloco = document.getElementById('detalheExemplarReservasBloco');
  if (reservasBloco) reservasBloco.style.display = reservas.length ? '' : 'none';
  const reservasTituloEl = document.getElementById('detalheExemplarReservasTitulo');
  if (reservasTituloEl) reservasTituloEl.textContent = `Reservas deste livro (${reservas.length})`;
  const reservasEl = document.getElementById('detalheExemplarReservas');
  if (reservasEl) {
    reservasEl.innerHTML = reservas
      .map(
        (r, idx) => `<div class="livro-exemplar-item">
            <span class="livro-exemplar-codigo">${sanitize(r.usuario_nome || '—')}</span>
            <span class="livro-exemplar-info">${idx + 1}ª posição · desde ${fmtData(r.data_reserva)}</span>
        </div>`,
      )
      .join('');
  }

  renderLeitorTimeline(ex.eventos || [], 'detalheExemplarTimeline', 'Este exemplar ainda não possui movimentações.', {
    contexto: 'livro',
    expandidoPorPadrao: true,
  });

  const escreve = podeEscrever();
  const btnAlterar = document.getElementById('btnAlterarStatusDetalheExemplar');
  if (btnAlterar) btnAlterar.style.display = escreve && ex.status !== 'Emprestado' ? '' : 'none';
  // Excluir (17/07/2026): fica visível mas desabilitado — com o mesmo motivo
  // explicado no modalExemplarNaoExcluivel que abriria se fosse clicável —
  // sempre que o exemplar está emprestado ou já teve algum empréstimo no
  // histórico. Só exemplares "nunca usados" podem ser excluídos de verdade.
  const btnExcluir = document.getElementById('btnExcluirDetalheExemplar');
  if (btnExcluir) {
    btnExcluir.style.display = escreve ? '' : 'none';
    const bloqueado = ex.status === 'Emprestado' || (ex.totalEmprestimos || 0) > 0;
    btnExcluir.disabled = bloqueado;
    btnExcluir.title = bloqueado
      ? ex.status === 'Emprestado'
        ? 'Registre a devolução antes de excluir.'
        : 'Exemplar com histórico de circulação — utilize o status Baixado.'
      : '';
  }
  const btnVoltar = document.getElementById('btnVoltarAoLivroExemplar');
  if (btnVoltar) btnVoltar.style.display = origemLivro ? '' : 'none';

  if (origemLivro) fecharModal('modalDetalhesLivro');
  abrirModal('modalDetalheExemplar');
}
function voltarAoLivroDoExemplar() {
  fecharModal('modalDetalheExemplar');
  if (_livroDetalheId) abrirDetalhesLivro(_livroDetalheId);
}
function alterarStatusExemplarDetalhe() {
  if (!_detalheExemplarId) return;
  abrirAlterarStatusExemplar(_detalheExemplarId, _detalheExemplarCodigo, _detalheExemplarStatusAtual, async () => {
    if (_detalheExemplarOrigemLivro) await abrirDetalheExemplar(_detalheExemplarId, true);
    else {
      window.dispatchEvent(new Event('lume:exemplares-mudaram'));
      await abrirDetalheExemplar(_detalheExemplarId, false);
    }
  });
}
function excluirExemplarDetalhe() {
  if (!_detalheExemplarId) return;
  deleteExemplar(_detalheExemplarId, _detalheExemplarOrigemLivro);
}

/* --- Alterar Status do Exemplar (16/07/2026) — modal compartilhado entre a
 * tela de Exemplares, o Detalhe do Exemplar e o Gerenciar Exemplares (a
 * partir do Livro). Nunca oferece "Emprestado" (só surge via empréstimo) e
 * exige motivo quando o novo status é Baixado — mesma regra do backend. */
let _alterarStatusExemplarId = null;
let _alterarStatusExemplarAposSalvar = null;
function abrirAlterarStatusExemplar(id, codigo, statusAtual, aposSalvar) {
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  _alterarStatusExemplarId = id;
  _alterarStatusExemplarAposSalvar = aposSalvar || null;
  const codigoEl = document.getElementById('alterarStatusExemplarCodigo');
  if (codigoEl) codigoEl.textContent = codigo ? `Exemplar ${codigo}` : '';
  const sel = document.getElementById('alterarStatusExemplarNovo');
  if (sel) sel.value = ['Disponivel', 'Manutencao', 'Baixado'].includes(statusAtual) ? statusAtual : 'Disponivel';
  toggleAlterarStatusExemplarMotivo();
  const motivoSel = document.getElementById('alterarStatusExemplarMotivo');
  if (motivoSel) motivoSel.value = '';
  const a = document.getElementById('alterarStatusExemplarAlert');
  if (a) a.innerHTML = '';
  abrirModal('modalAlterarStatusExemplar');
}
function toggleAlterarStatusExemplarMotivo() {
  const status = raw('alterarStatusExemplarNovo');
  const wrap = document.getElementById('alterarStatusExemplarMotivoWrap');
  if (wrap) wrap.style.display = status === 'Baixado' ? '' : 'none';
}
async function salvarAlterarStatusExemplar() {
  if (!_alterarStatusExemplarId || pendingOp) return;
  const status = raw('alterarStatusExemplarNovo');
  const motivo = status === 'Baixado' ? raw('alterarStatusExemplarMotivo') : null;
  if (status === 'Baixado' && !motivo) {
    showAlert('alterarStatusExemplarAlert', 'Informe o motivo da baixa.', 'error');
    return;
  }
  pendingOp = true;
  const btn = document.getElementById('btnSalvarAlterarStatusExemplar');
  if (btn) btn.disabled = true;
  const res = await ExemplarService.atualizarStatus(_alterarStatusExemplarId, status, motivo);
  if (btn) btn.disabled = false;
  pendingOp = false;
  showAlert('alterarStatusExemplarAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  fecharModal('modalAlterarStatusExemplar');
  if (_alterarStatusExemplarAposSalvar) await _alterarStatusExemplarAposSalvar();
}

/* --- Excluir Exemplar (16/07/2026; bloqueio preventivo em 17/07/2026) —
 * bloqueado no backend se o exemplar estiver emprestado ou tiver histórico
 * de empréstimos (nesses casos a recomendação é marcar como Baixado).
 * `origemLivro` decide se a tela volta para Gerenciar Exemplares/Livros ou
 * para a tela de Exemplares.
 *
 * Feedback de 17/07/2026: em vez de deixar o bibliotecário clicar em
 * "Excluir permanentemente" só para descobrir depois que não era permitido,
 * checamos aqui (via exemplarDetalhe) se o exemplar está emprestado ou tem
 * histórico, e mostramos um aviso bloqueante (modalExemplarNaoExcluivel) em
 * vez do confirm genérico nesses casos. Custa uma consulta extra por clique
 * em "Excluir" — aceitável na escala de uma biblioteca. */
let _pendingDeleteExemplarId = null;
let _pendingDeleteExemplarOrigemLivro = false;
async function deleteExemplar(id, origemLivro = false) {
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  const { data: ex } = await ExemplarRepo.detalhe(id);
  const bloqueado = ex && (ex.status === 'Emprestado' || (ex.totalEmprestimos || 0) > 0);
  if (bloqueado) {
    const msgEl = document.getElementById('exemplarNaoExcluivelMsg');
    if (msgEl) {
      msgEl.innerHTML =
        ex.status === 'Emprestado'
          ? 'Este exemplar está emprestado no momento. Registre a devolução antes de excluir.'
          : 'Este exemplar possui histórico de circulação. Utilize o status <strong>Baixado</strong> em vez de excluir.';
    }
    abrirModal('modalExemplarNaoExcluivel');
    return;
  }
  _pendingDeleteExemplarId = id;
  _pendingDeleteExemplarOrigemLivro = origemLivro;
  abrirModal('modalConfirmarExclusaoExemplar');
}
async function _confirmarDeleteExemplar() {
  if (!_pendingDeleteExemplarId || pendingOp) return;
  const id = _pendingDeleteExemplarId;
  const origemLivro = _pendingDeleteExemplarOrigemLivro;
  _pendingDeleteExemplarId = null;
  pendingOp = true;
  const res = await ExemplarService.excluir(id);
  pendingOp = false;
  fecharModal('modalConfirmarExclusaoExemplar');
  fecharModal('modalDetalheExemplar');
  showAlert(origemLivro ? 'gerenciarExemplaresAlert' : 'exemplarAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  if (origemLivro) {
    await carregarGerenciarExemplares();
    window.dispatchEvent(new Event('lume:livros-mudaram'));
  } else {
    window.dispatchEvent(new Event('lume:exemplares-mudaram'));
  }
}

/* --- Gerenciar Exemplares (escopado por livro, a partir de Livros) ---
 * Item da especificação de 14/07/2026: em vez de mandar o bibliotecário para
 * a tela geral de Exemplares, o kebab/detalhes do livro abrem um modal já
 * filtrado a este livro, com "Adicionar Exemplar" sem precisar escolher o
 * livro de novo. Reaproveita livroDetalhe (mesmo payload do painel de
 * detalhes) em vez de criar mais um endpoint só para essa lista. Revisado em
 * 16/07/2026: código patrimonial não é mais digitado (gerado
 * automaticamente) e o status inicial segue a mesma restrição do resto do
 * app (Disponível/Manutenção/Baixado, com motivo quando Baixado). */
let _gerenciarExemplaresLivroId = null;
async function carregarGerenciarExemplares() {
  const listaEl = document.getElementById('gerenciarExemplaresLista');
  if (listaEl) listaEl.innerHTML = '<p class="loading">Carregando...</p>';
  const { data: livro, error } = await LivroRepo.detalhe(_gerenciarExemplaresLivroId);
  if (error || !livro) {
    if (listaEl) listaEl.innerHTML = '';
    showAlert('gerenciarExemplaresAlert', 'Erro ao carregar exemplares.', 'error');
    return;
  }
  const tituloEl = document.getElementById('gerenciarExemplaresLivroTitulo');
  if (tituloEl) tituloEl.textContent = livro.titulo || '';
  const autorEl = document.getElementById('gerenciarExemplaresLivroAutor');
  if (autorEl) autorEl.textContent = livro.autores || '';

  // Resumo do livro (19/07/2026, oitava rodada de feedback — "assim o
  // bibliotecário entende rapidamente a situação do livro antes de tomar
  // qualquer ação"): total sempre aparece, Disponíveis sempre aparece (é a
  // pergunta que importa — "dá pra emprestar agora?"); Emprestados/Em
  // manutenção/Baixados só aparecem quando existem, pra não poluir o resumo
  // de um livro só com exemplares disponíveis com "0 emprestados".
  const exemplares = livro.exemplares || [];
  const statsEl = document.getElementById('gerenciarExemplaresStats');
  if (statsEl) {
    const porStatus = (s) => exemplares.filter((e) => e.status === s).length;
    const chip = (valor, label) =>
      `<div class="leitor-resumo-chip"><span class="leitor-resumo-valor">${valor}</span><span class="leitor-resumo-label">${label}</span></div>`;
    const chips = [chip(exemplares.length, exemplares.length === 1 ? 'Exemplar' : 'Exemplares')];
    chips.push(chip(porStatus('Disponivel'), 'Disponíveis'));
    if (porStatus('Emprestado')) chips.push(chip(porStatus('Emprestado'), 'Emprestados'));
    if (porStatus('Manutencao')) chips.push(chip(porStatus('Manutencao'), 'Em manutenção'));
    if (porStatus('Baixado')) chips.push(chip(porStatus('Baixado'), 'Baixados'));
    statsEl.innerHTML = chips.join('');
  }

  // Aviso de reservas ativas (19/07/2026): "hoje fica solto — eu colocaria
  // um pequeno aviso" — só aparece quando há reservas, evitando repetir o
  // número em mais um lugar quando não há fila nenhuma.
  const reservas = livro.reservas || [];
  const avisoEl = document.getElementById('gerenciarExemplaresReservasAviso');
  if (avisoEl) {
    if (reservas.length) {
      avisoEl.style.display = '';
      avisoEl.textContent = `Este livro possui ${reservas.length} reserva${reservas.length === 1 ? '' : 's'} ativa${reservas.length === 1 ? '' : 's'}.`;
    } else {
      avisoEl.style.display = 'none';
    }
  }

  renderExemplaresGerenciarCards(exemplares, listaEl);
}
async function abrirGerenciarExemplares(livroId) {
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  _gerenciarExemplaresLivroId = livroId;
  const alertEl = document.getElementById('gerenciarExemplaresAlert');
  if (alertEl) alertEl.innerHTML = '';
  const statusSel = document.getElementById('gerenciarExemplarStatus');
  if (statusSel) statusSel.value = 'Disponivel';
  toggleGerenciarExemplarMotivo();
  abrirModal('modalGerenciarExemplares');
  await carregarGerenciarExemplares();
}
function abrirAlterarStatusExemplarGerenciar(id, codigo, statusAtual) {
  abrirAlterarStatusExemplar(id, codigo, statusAtual, async () => {
    await carregarGerenciarExemplares();
    window.dispatchEvent(new Event('lume:livros-mudaram'));
  });
}
function toggleGerenciarExemplarMotivo() {
  const status = raw('gerenciarExemplarStatus');
  const wrap = document.getElementById('gerenciarExemplarMotivoWrap');
  if (wrap) wrap.style.display = status === 'Baixado' ? '' : 'none';
}
async function adicionarExemplarAoLivro() {
  if (pendingOp || !_gerenciarExemplaresLivroId) return;
  const status = raw('gerenciarExemplarStatus') || 'Disponivel';
  const motivo = status === 'Baixado' ? raw('gerenciarExemplarMotivo') : null;
  if (status === 'Baixado' && !motivo) {
    showAlert('gerenciarExemplaresAlert', 'Informe o motivo da baixa.', 'error');
    return;
  }
  pendingOp = true;
  const btn = document.getElementById('btnAdicionarExemplar');
  btn.disabled = true;
  const res = await ExemplarService.criar({ livro_id: _gerenciarExemplaresLivroId, status, motivo });
  btn.disabled = false;
  pendingOp = false;
  showAlert('gerenciarExemplaresAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  const statusSel = document.getElementById('gerenciarExemplarStatus');
  if (statusSel) statusSel.value = 'Disponivel';
  toggleGerenciarExemplarMotivo();
  await carregarGerenciarExemplares();
  window.dispatchEvent(new Event('lume:livros-mudaram'));
}
