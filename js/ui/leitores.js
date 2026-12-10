/* ---------- Leitores ---------- */
function fmtTelefone(v) {
  if (!v) return '—';
  const t = String(v).replace(/\D/g, '');
  if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`;
  if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
  return v;
}
function mascaraCPF(el) {
  let v = el.value.replace(/\D/g, '').slice(0, 11);
  if (v.length > 9) v = v.replace(/^(\d{3})(\d{3})(\d{3})(\d{0,2})$/, '$1.$2.$3-$4');
  else if (v.length > 6) v = v.replace(/^(\d{3})(\d{3})(\d+)$/, '$1.$2.$3');
  else if (v.length > 3) v = v.replace(/^(\d{3})(\d+)$/, '$1.$2');
  el.value = v;
}
function mascaraTelefone(el) {
  let v = el.value.replace(/\D/g, '').slice(0, 11);
  if (v.length > 10) v = v.replace(/^(\d{2})(\d{5})(\d{0,4})$/, '($1) $2-$3');
  else if (v.length > 6) v = v.replace(/^(\d{2})(\d{4,5})(\d+)$/, '($1) $2-$3');
  else if (v.length > 2) v = v.replace(/^(\d{2})(\d+)$/, '($1) $2');
  el.value = v;
}
function toggleActionMenu(btn) {
  const wrap = btn.closest('.action-menu-wrap');
  const menu = wrap.querySelector('.action-menu');
  const wasOpen = menu.classList.contains('open');
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  if (!wasOpen) menu.classList.add('open');
}
async function loadUsuariosKpis() {
  const { data } = await UsuarioRepo.stats();
  if (!data) return;
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v ?? '—';
  };
  set('uKpiTotal', data.total);
  set('uKpiAtivos', data.ativos);
  set('uKpiComEmprestimos', data.comEmprestimosAtivos);
  set('uKpiComMultas', data.comMultasPendentes);
}
// KPIs do topo da tela de Reservas (17/07/2026, feedback de design) — mesmo
// padrão de loadUsuariosKpis. 18/07/2026: "Livro mais reservado" passou a
// mostrar título e contagem em duas linhas (mais legível que "1984 (3)"), e
// os cartões "Reservas ativas"/"Atendidas" viraram filtros clicáveis da
// tabela abaixo (ver filtrarReservasPorStatus/reservaFiltroStatus).
async function loadReservasKpis() {
  const { data } = await ReservaRepo.stats();
  if (!data) return;
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v ?? '—';
  };
  set('rKpiAtivas', data.ativas);
  set('rKpiAtendidas', data.atendidas);
  const top = data.livroMaisReservado;
  set('rKpiMaisReservadoTitulo', top ? top.titulo : '—');
  set('rKpiMaisReservadoContagem', top ? `${top.total} reserva${top.total === 1 ? '' : 's'}` : '');
}
// Filtro por status via clique nos KPIs (18/07/2026, feedback de design) —
// clicar de novo no mesmo cartão limpa o filtro (alterna, não só liga).
let reservaFiltroStatus = null;
function filtrarReservasPorStatus(status) {
  reservaFiltroStatus = reservaFiltroStatus === status ? null : status;
  const marcar = (id, ativo) => document.getElementById(id)?.classList.toggle('usuarios-kpi-selecionado', ativo);
  marcar('rKpiAtivasCard', reservaFiltroStatus === 'Ativa');
  marcar('rKpiAtendidasCard', reservaFiltroStatus === 'Atendida');
  pageState.reservas = 1;
  renderReservas();
}
async function renderUsuarios() {
  const term = searchTerm('usuariosSearch');
  const status = document.getElementById('filtroStatusUsuarios')?.value || '';
  const sort = document.getElementById('filtroOrdemUsuarios')?.value || 'nome';
  await renderPaginado({
    tbodyId: 'usuariosTable',
    paginationId: 'usuariosPagination',
    colspan: 5,
    section: 'usuarios',
    fetch: () => UsuarioRepo.pagina({ page: pageState.usuarios, pageSize: PAGE_SIZE, q: term, status, sort }),
    onCount: (count) => {
      const hintEl = document.getElementById('usuariosHint');
      const n = Number(count) || 0;
      if (hintEl) hintEl.textContent = term ? `${n} resultado(s) para "${term}"` : `${n} leitor(es) encontrado(s)`;
    },
    emptyMsg: `
            <strong>Nenhum leitor encontrado.</strong><br>
            <span style="font-size:13px">Tente ajustar os filtros ou cadastre um novo leitor.</span>
        `,
    rowFn: (u) => {
      const id = u.usuario_id;
      const contato = `<div class="contact-cell">
            <span>${sanitize(u.email)}</span>
            <span>${fmtTelefone(u.telefone)}</span>
        </div>`;
      const acoes = podeEscrever()
        ? `<div class="action-menu-wrap">
                 <button class="btn-icon" onclick="event.stopPropagation();toggleActionMenu(this)" title="Mais ações" aria-haspopup="true">
                   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
                 </button>
                 <div class="action-menu" role="menu">
                   ${
                     u.ativo
                       ? `<button role="menuitem" class="action-menu-item--danger" onclick="event.stopPropagation();desativarUsuario('${id}')">Desativar</button>`
                       : `<button role="menuitem" class="action-menu-item--success" onclick="event.stopPropagation();ativarUsuario('${id}')">Reativar</button>`
                   }
                 </div>
               </div>`
        : '&#8212;';
      return `<tr class="clickable-row" data-id="${id}" onclick="abrirDetalhesLeitor(this.dataset.id)">
            <td data-label="Nome"><strong>${destacarTrecho(u.nome, term)}</strong></td>
            <td data-label="Contato">${contato}</td>
            <td data-label="CPF">${fmtCPF(u.cpf)}</td>
            <td data-label="Status">${u.ativo ? '<span class="badge badge-success">Ativo</span>' : '<span class="badge badge-danger">Inativo</span>'}</td>
            <td class="td-actions" data-label="Ações" onclick="event.stopPropagation()">${acoes}</td>
        </tr>`;
    },
  });
}
function abrirModalNovoUsuario() {
  ['novoNome', 'novoCPF', 'novoEmail', 'novoTelefone'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const a = document.getElementById('novoUsuarioAlert');
  if (a) a.innerHTML = '';
  abrirModal('modalNovoUsuario');
}
async function createUsuario() {
  const cpfRaw = (document.getElementById('novoCPF')?.value || '').replace(/\D/g, '');
  if (!validarCPF(cpfRaw)) {
    showAlert('novoUsuarioAlert', 'CPF inválido. Verifique os dígitos digitados.', 'error');
    return;
  }
  const btn = document.getElementById('btnCriarUsuario');
  btn.disabled = true;
  const telRaw = (document.getElementById('novoTelefone')?.value || '').replace(/\D/g, '') || null;
  const res = await UsuarioService.criar({
    nome: val('novoNome'),
    email: val('novoEmail'),
    cpf: cpfRaw,
    telefone: telRaw,
  });
  btn.disabled = false;
  showAlert('novoUsuarioAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  fecharModal('modalNovoUsuario');
  pageState.usuarios = 1;
  await reloadUsuarioSelects();
  loadUsuariosKpis();
  await renderUsuarios();
}
async function openEditUsuario(id) {
  const { data: u, error } = await UsuarioRepo.obter(id);
  if (error || !u) {
    showAlert('usuarioAlert', 'Erro ao carregar leitor.', 'error');
    return;
  }
  document.getElementById('editUsuarioId').value = u.usuario_id;
  document.getElementById('editUsuarioNome').value = u.nome;
  document.getElementById('editUsuarioEmail').value = u.email;
  document.getElementById('editUsuarioTelefone').value = u.telefone || '';
  abrirModal('modalUsuario');
}
/* ===== CENTRAL DO LEITOR — painel de detalhes com linha do tempo ===== */
let _leitorDetalheId = null;

const MESES_LONGOS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
function fmtMesAno(iso) {
  const partes = String(iso).split('T')[0].split('-');
  if (partes.length < 2) return null;
  return `${MESES_LONGOS[parseInt(partes[1]) - 1]} de ${partes[0]}`;
}
function fmtHora(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function tituloGrupoData(diaStr) {
  const hoje = todayStr();
  const ontemDate = new Date();
  ontemDate.setDate(ontemDate.getDate() - 1);
  const ontem = ontemDate.toISOString().split('T')[0];
  if (diaStr === hoje) return 'Hoje';
  if (diaStr === ontem) return 'Ontem';
  return fmtData(diaStr);
}

/* Ícones da timeline (mesmo estilo linear usado no resto do app) */
const ICONE_LIVRO =
  '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>';
const ICONE_CHECK = '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>';
const ICONE_MARCADOR = '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>';
const ICONE_MOEDA = '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>';
const ICONE_PESSOA = '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>';
const ICONE_BLOQUEIO = '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>';
// Ícone dos marcos sintéticos do painel de detalhes do Empréstimo (não vêm de
// log_auditoria — são cálculos de prazo, ver emprestimoDetalhe no backend).
const ICONE_RELOGIO = '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>';
// Ícone de "novo exemplar cadastrado" no histórico do Livro (redesenho de 14/07/2026).
const ICONE_MAIS =
  '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>';
// Ícone de "status alterado" no histórico do Exemplar (16/07/2026, reforma
// da tela de Exemplares) — setas de troca.
const ICONE_TROCA =
  '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>';
const TIMELINE_ICONE = {
  emprestimo: ICONE_LIVRO,
  devolucao: ICONE_CHECK,
  multa: ICONE_MOEDA,
  multa_paga: ICONE_MOEDA,
  reserva: ICONE_MARCADOR,
  reserva_atendida: ICONE_CHECK,
  reserva_cancelada: ICONE_BLOQUEIO,
  cadastro: ICONE_PESSOA,
  prazo_expirado: ICONE_RELOGIO,
  pendente: ICONE_RELOGIO,
  livro_cadastro: ICONE_LIVRO,
  exemplar_cadastro: ICONE_MAIS,
  exemplar_cadastro_lote: ICONE_MAIS,
  status_alterado: ICONE_TROCA,
};
function svgTimeline(tipo) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TIMELINE_ICONE[tipo] || ICONE_LIVRO}</svg>`;
}

function tituloEvento(ev) {
  // Evento sintético de "lote" (ver agruparExemplaresCadastro) — o título
  // depende da quantidade, por isso fica fora do mapa estático.
  if (ev.tipo === 'exemplar_cadastro_lote') return `${ev.exemplares.length} exemplares cadastrados`;
  // status_alterado (16/07/2026, histórico do Exemplar): título depende do
  // sentido da mudança, por isso fica fora do mapa estático.
  if (ev.tipo === 'status_alterado') {
    if (ev.para === 'Baixado') return 'Exemplar baixado';
    if (ev.de === 'Baixado') return 'Exemplar reativado';
    return 'Status alterado';
  }
  return (
    {
      emprestimo: 'Empréstimo realizado',
      devolucao: 'Livro devolvido',
      multa: 'Multa gerada',
      multa_paga: 'Multa paga',
      reserva: 'Reserva criada',
      reserva_atendida: 'Reserva atendida',
      reserva_cancelada: 'Reserva cancelada',
      cadastro: ev.titulo || 'Cadastro atualizado',
      livro_cadastro: 'Livro cadastrado',
      exemplar_cadastro: 'Novo exemplar cadastrado',
    }[ev.tipo] || ev.tipo
  );
}
// ev.usuario_nome só vem preenchido no histórico do Livro (livroDetalhe) —
// no histórico do Leitor (usuarioDetalhe) esses eventos já são sobre o
// próprio leitor, então o resumo continua mostrando o livro normalmente.
// Revisado em 16/07/2026: o resumo (linha colapsada) passou a incluir o
// destaque mais relevante de cada tipo de evento — não só o nome — para que
// dê pra entender o essencial sem precisar expandir ("Bruno Lima · EX0007 ·
// 5 dias de atraso · Multa R$ 12,00" em vez de só "Bruno Lima").
function resumoEvento(ev) {
  const nome = sanitize(ev.usuario_nome || ev.livro || 'Livro');
  switch (ev.tipo) {
    case 'emprestimo':
      return [nome, ev.exemplar ? sanitize(ev.exemplar) : null].filter(Boolean).join(' · ');
    case 'devolucao': {
      const partes = [nome];
      if (ev.exemplar) partes.push(sanitize(ev.exemplar));
      if (ev.dias_atraso > 0) partes.push(`${ev.dias_atraso} dia${ev.dias_atraso === 1 ? '' : 's'} de atraso`);
      if (ev.multa_valor != null) partes.push(`Multa ${fmtMoeda(ev.multa_valor)}`);
      return partes.join(' · ');
    }
    case 'reserva':
      return [nome, ev.fila != null ? `${ev.fila}ª posição da fila` : null].filter(Boolean).join(' · ');
    case 'reserva_atendida':
    case 'reserva_cancelada':
      return nome;
    case 'multa':
    case 'multa_paga':
      return `${sanitize(ev.livro || 'Livro')} · ${fmtMoeda(ev.valor)}`;
    case 'cadastro':
      return (ev.alteracoes || []).map((a) => sanitize(a.campo)).join(', ');
    case 'livro_cadastro':
      return ev.isbn ? `ISBN ${sanitize(ev.isbn)}` : '';
    case 'exemplar_cadastro':
      return sanitize(ev.exemplar || '');
    case 'exemplar_cadastro_lote':
      return (ev.exemplares || []).map(sanitize).join(', ');
    case 'status_alterado': {
      // 19/07/2026, feedback de design: registros antigos de auditoria não
      // têm o "de" (formato legado, ver exemplarDetalhe no backend) — nesse
      // caso não força mais "— → X", só mostra o "para" sozinho.
      const para = EXEMPLAR_STATUS_PT[ev.para] || ev.para || '—';
      const de = ev.de ? EXEMPLAR_STATUS_PT[ev.de] || ev.de : null;
      const partes = [de ? `${de} → ${para}` : para];
      if (ev.motivo) partes.push(sanitize(ev.motivo));
      return partes.join(' · ');
    }
    default:
      return '';
  }
}
// Monta as linhas do painel expandido de cada evento (campos pedidos por tipo).
// `contexto` ('leitor' | 'livro' | null) permite esconder o campo redundante
// com a própria tela onde a timeline está sendo exibida — pedido de design de
// 16/07/2026 ("o histórico é muito verboso... a tela já mostra Leitor/Livro").
function detalhesEvento(ev, contexto = null) {
  const L = (label, valor) => (valor === null || valor === undefined || valor === '' ? null : { label, valor });
  // "Meta" (19/07/2026, quinta rodada de feedback — "eu definiria um
  // padrão... Responsável / Data / Hora"): Responsável e Horário são o
  // rodapé comum de todo evento, não um dado específico do tipo — marcados
  // à parte (meta:true) para ganhar um divisor visual antes deles em vez de
  // se misturar na mesma lista dos campos específicos (ver renderLeitorTimeline).
  const M = (label, valor) =>
    valor === null || valor === undefined || valor === '' ? null : { label, valor, meta: true };
  // Responsável só aparece quando o dado existe de fato — antes mostrava "—"
  // mesmo vazio; pedido explícito: "se não existe, não mostrar". Mostra só a
  // parte local do e-mail (16/07/2026: "o e-mail não é amigável" — em vez
  // de "adminlume@lume.local", mostra só "adminlume").
  const respLinha = M('Responsável', ev.responsavel ? String(ev.responsavel).split('@')[0] : null);
  // 'Livro' é redundante dentro do próprio painel de Detalhes do Livro.
  const linhaLivro = contexto === 'livro' ? null : L('Livro', ev.livro);
  let linhas = [];
  switch (ev.tipo) {
    case 'emprestimo':
      linhas = [
        ev.usuario_nome ? L('Leitor', ev.usuario_nome) : null,
        linhaLivro,
        L('Exemplar', ev.exemplar),
        L('Retirada', fmtData(ev.data_retirada)),
        L('Prazo', fmtData(ev.data_prevista)),
        L('Devolução', ev.data_devolucao ? fmtData(ev.data_devolucao) : 'Ainda não devolvido'),
        L('Situação', ev.situacao),
        ev.dias_atraso > 0 ? L('Atraso', `${ev.dias_atraso} dia${ev.dias_atraso === 1 ? '' : 's'}`) : null,
        ev.multa_valor != null ? L('Multa gerada', fmtMoeda(ev.multa_valor)) : null,
        respLinha,
      ];
      break;
    case 'devolucao':
      linhas = [
        ev.usuario_nome ? L('Leitor', ev.usuario_nome) : null,
        linhaLivro,
        L('Exemplar', ev.exemplar),
        L('Data da devolução', fmtData(ev.data_devolucao)),
        L('Atraso', ev.dias_atraso > 0 ? `${ev.dias_atraso} dia${ev.dias_atraso === 1 ? '' : 's'}` : 'Sem atraso'),
        L('Valor da multa', ev.multa_valor != null ? fmtMoeda(ev.multa_valor) : 'Sem multa'),
        respLinha,
      ];
      break;
    case 'multa':
      linhas = [
        linhaLivro,
        L('Motivo', ev.motivo),
        L('Valor', fmtMoeda(ev.valor)),
        L('Data de geração', fmtData(String(ev.data_geracao || '').split('T')[0])),
        L('Data de pagamento', ev.data_pagamento ? fmtData(ev.data_pagamento) : 'Ainda não paga'),
        L('Status', ev.status),
        respLinha,
      ];
      break;
    case 'multa_paga':
      linhas = [
        linhaLivro,
        L('Valor', fmtMoeda(ev.valor)),
        L('Data de pagamento', ev.data_pagamento ? fmtData(ev.data_pagamento) : '—'),
        respLinha,
      ];
      break;
    case 'reserva':
      linhas = [
        ev.usuario_nome ? L('Leitor', ev.usuario_nome) : null,
        linhaLivro,
        L('Data da reserva', fmtData(ev.data_reserva)),
        L('Situação', ev.status),
        ev.fila != null ? L('Posição na fila', `${ev.fila}º`) : null,
        respLinha,
      ];
      break;
    case 'reserva_atendida':
    case 'reserva_cancelada':
      linhas = [ev.usuario_nome ? L('Leitor', ev.usuario_nome) : null, linhaLivro, L('Status', ev.status), respLinha];
      break;
    case 'cadastro':
      linhas = (ev.alteracoes || []).map((a) => L(a.campo, `${a.de || '—'} → ${a.para || '—'}`));
      linhas.push(respLinha);
      break;
    // livro_cadastro/exemplar_cadastro (19/07/2026, quinta rodada de
    // feedback: "o ISBN aparece duas vezes... também está repetido"): o
    // ISBN/código já aparece na linha-resumo colapsada (ver resumoEvento) —
    // repeti-lo aqui no detalhe expandido não acrescentava nada. Removidos;
    // sobra só o rodapé comum (Responsável/Horário).
    case 'livro_cadastro':
      linhas = [respLinha];
      break;
    case 'exemplar_cadastro':
      linhas = [respLinha];
      break;
    case 'exemplar_cadastro_lote':
      linhas = [L('Códigos', (ev.exemplares || []).join(', ')), respLinha];
      break;
    case 'status_alterado':
      linhas = [
        // "De" só aparece quando conhecido — registros antigos de auditoria
        // (antes do formato {alteracoes:[...]} existir) não têm esse dado.
        ev.de ? L('De', EXEMPLAR_STATUS_PT[ev.de] || ev.de) : null,
        L('Para', EXEMPLAR_STATUS_PT[ev.para] || ev.para),
        L('Motivo', ev.motivo),
        respLinha,
      ];
      break;
    default:
      linhas = [respLinha];
  }
  // Horário só aparece no detalhe expandido (16/07/2026: "a maioria dos
  // bibliotecários quer saber o dia, não a hora" — a hora some da linha
  // colapsada, ver renderLeitorTimeline, e fica disponível aqui).
  if (ev.quando) linhas.push(M('Horário', fmtHora(ev.quando)));
  return linhas.filter(Boolean);
}
// Renderiza o painel de detalhe expandido de um evento (19/07/2026, quinta
// rodada de feedback — "eu definiria um padrão... Todo evento teria:
// Título / Descrição curta / Detalhes / Responsável / Data / Hora"): um
// divisor visual marca a fronteira entre os campos específicos do evento
// (Detalhes) e o rodapé comum (Responsável/Horário, linhas com meta:true —
// ver detalhesEvento/detalhesEventoEmprestimo). Compartilhada por
// renderLeitorTimeline (Leitor/Livro) e renderEmprestimoTimeline
// (Empréstimo), para a mesma consistência valer em todas as entidades.
function linhasDetalheHTML(linhas) {
  let metaJaMarcado = false;
  return linhas
    .map((l) => {
      const divisor = l.meta && !metaJaMarcado;
      if (l.meta) metaJaMarcado = true;
      return `<div class="leitor-evento-detalhe-item${divisor ? ' leitor-evento-detalhe-item--divisor' : ''}"><span>${sanitize(l.label)}</span><strong>${sanitize(String(l.valor))}</strong></div>`;
    })
    .join('');
}
// Agrupa exemplares cadastrados em sequência (mesmo lote) num único evento
// "N exemplares cadastrados" — pedido de design de 16/07/2026 para reduzir
// ruído quando vários exemplares do mesmo livro são cadastrados de uma vez.
function agruparExemplaresCadastro(eventos) {
  const out = [];
  let i = 0;
  while (i < eventos.length) {
    const ev = eventos[i];
    if (ev.tipo === 'exemplar_cadastro') {
      const lote = [ev];
      let j = i + 1;
      while (j < eventos.length && eventos[j].tipo === 'exemplar_cadastro') {
        lote.push(eventos[j]);
        j++;
      }
      out.push(
        lote.length > 1
          ? {
              tipo: 'exemplar_cadastro_lote',
              quando: lote[0].quando,
              exemplares: lote.map((e) => e.exemplar),
              responsavel: lote[0].responsavel,
            }
          : ev,
      );
      i = j;
    } else {
      out.push(ev);
      i++;
    }
  }
  return out;
}

// Guarda o array bruto por elId para o botão "Ver histórico completo"
// re-renderizar sem limite, sem precisar de nova chamada ao backend.
const _timelineEstado = {};

// elId/mensagemVazia parametrizados para reaproveitar o mesmo renderer no
// histórico do Livro (livroDetalhe) — ver renderLivroTimeline logo abaixo.
// opts.contexto ('leitor'|'livro') esconde campos redundantes com a própria
// tela; opts.limite trunca a lista (mais recentes primeiro) e mostra um
// botão "Ver histórico completo" — pedido de design de 16/07/2026 para não
// exibir centenas de eventos de uma vez em livros/leitores muito movimentados.
// opts.expandidoPorPadrao (17/07/2026, feedback comparando o Detalhe do
// Exemplar acessado via Livros × via Exemplares): o histórico de UM único
// exemplar costuma ter poucos eventos, então não faz sentido escondê-los
// atrás de um clique por linha — diferente do histórico agregado de
// Livro/Leitor (que mistura vários exemplares/movimentações e continua
// colapsado por padrão, regra acima). É a mesma função/mesmo dado nos dois
// casos (ver abrirDetalheExemplar); só essa opção muda.
function renderLeitorTimeline(
  eventos,
  elId = 'leitorTimeline',
  mensagemVazia = 'Este leitor ainda não possui histórico de movimentações.',
  opts = {},
) {
  const { contexto = null, limite = null, expandidoPorPadrao = false } = opts;
  const el = document.getElementById(elId);
  if (!el) return;
  _timelineEstado[elId] = { eventos: eventos || [], mensagemVazia, contexto, expandidoPorPadrao };
  if (!eventos || !eventos.length) {
    el.innerHTML = `<p class="leitor-timeline-vazia">${mensagemVazia}</p>`;
    return;
  }
  const processados = agruparExemplaresCadastro(eventos);
  const truncado = limite != null && processados.length > limite;
  const exibidos = truncado ? processados.slice(0, limite) : processados;

  // Agrupa por dia — a ordenação (mais recente primeiro) já vem do backend.
  const grupos = [];
  let atual = null;
  for (const ev of exibidos) {
    const dia = String(ev.quando).split('T')[0];
    if (!atual || atual.dia !== dia) {
      atual = { dia, eventos: [] };
      grupos.push(atual);
    }
    atual.eventos.push(ev);
  }
  const html = grupos
    .map(
      (g) => `<div class="leitor-timeline-grupo">
        <div class="leitor-timeline-grupo-data">${tituloGrupoData(g.dia)}</div>
        <div class="leitor-timeline-eventos">
            ${g.eventos
              .map((ev) => {
                const linhas = detalhesEvento(ev, contexto);
                // Sem hora na linha colapsada (16/07/2026: "a maioria dos
                // bibliotecários quer saber o dia, não a hora" — a hora
                // passou a viver só no detalhe expandido, via detalhesEvento).
                return `<div class="leitor-evento${expandidoPorPadrao ? ' expandido' : ''}">
                <button type="button" class="leitor-evento-resumo" onclick="this.closest('.leitor-evento').classList.toggle('expandido')" aria-expanded="${expandidoPorPadrao ? 'true' : 'false'}">
                    <span class="leitor-evento-icone leitor-evento-icone--${ev.tipo}">${svgTimeline(ev.tipo)}</span>
                    <span class="leitor-evento-textos">
                        <span class="leitor-evento-titulo">${sanitize(tituloEvento(ev))}</span>
                        <span class="leitor-evento-subtitulo">${resumoEvento(ev)}</span>
                    </span>
                    <svg class="leitor-evento-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                <div class="leitor-evento-detalhe">
                    ${linhasDetalheHTML(linhas)}
                </div>
                </div>`;
              })
              .join('')}
        </div>
    </div>`,
    )
    .join('');
  el.innerHTML = truncado
    ? `${html}<button type="button" class="leitor-timeline-expandir" onclick="expandirTimelineCompleta('${elId}')">Ver histórico completo (${processados.length})</button>`
    : html;
}
// Botão "Ver histórico completo" — reaproveita o array já carregado em
// memória (sem nova chamada ao backend) e re-renderiza sem limite.
function expandirTimelineCompleta(elId) {
  const estado = _timelineEstado[elId];
  if (!estado) return;
  renderLeitorTimeline(estado.eventos, elId, estado.mensagemVazia, {
    contexto: estado.contexto,
    limite: null,
    expandidoPorPadrao: estado.expandidoPorPadrao,
  });
}
// Histórico do "Perfil do Livro" (redesenho de 14/07/2026, revisado em
// 16/07/2026) — mesmo renderer da Central do Leitor, só muda o elemento
// alvo, a mensagem de vazio e as opções de contexto/limite.
function renderLivroTimeline(eventos) {
  renderLeitorTimeline(eventos, 'livroDetalheTimeline', 'Este livro ainda não possui histórico de movimentações.', {
    contexto: 'livro',
    limite: 10,
  });
}

async function abrirDetalhesLeitor(id) {
  _leitorDetalheId = id;
  document.querySelectorAll('.action-menu.open').forEach((m) => m.classList.remove('open'));
  const { data: leitor, error } = await UsuarioRepo.detalhe(id);
  if (error || !leitor) {
    showAlert('usuarioAlert', 'Erro ao carregar detalhes do leitor.', 'error');
    return;
  }

  const avatarEl = document.getElementById('leitorDetalheAvatar');
  if (avatarEl) avatarEl.textContent = (leitor.nome || '?').trim()[0]?.toUpperCase() || '?';
  document.getElementById('leitorDetalheNome').textContent = leitor.nome || '—';
  document.getElementById('leitorDetalheStatus').innerHTML = leitor.ativo
    ? '<span class="badge badge-success">Ativa</span>'
    : '<span class="badge badge-danger">Inativa</span>';
  const mesAno = leitor.data_cadastro ? fmtMesAno(leitor.data_cadastro) : null;
  document.getElementById('leitorDetalheDesde').textContent = mesAno
    ? `Leitor(a) cadastrado(a) desde ${mesAno}`
    : 'Leitor(a) cadastrado(a) na biblioteca';

  document.getElementById('leitorDetalheCPF').textContent = fmtCPF(leitor.cpf) || '—';
  document.getElementById('leitorDetalheTelefone').textContent = fmtTelefone(leitor.telefone);
  document.getElementById('leitorDetalheEmail').textContent = leitor.email || '—';
  document.getElementById('leitorDetalheCadastro').textContent = leitor.data_cadastro
    ? fmtData(String(leitor.data_cadastro).split('T')[0])
    : '—';

  const resumo = leitor.resumo || {};
  document.getElementById('leitorResumoEmprestimos').textContent = resumo.emprestimosAtivos ?? 0;
  document.getElementById('leitorResumoReservas').textContent = resumo.reservasAtivas ?? 0;
  document.getElementById('leitorResumoMultas').textContent = resumo.multasPendentes ?? 0;

  renderLeitorTimeline(leitor.eventos || []);

  const escreve = podeEscrever();
  const btnEdit = document.getElementById('btnEditarDetalheLeitor');
  if (btnEdit) btnEdit.style.display = escreve ? '' : 'none';
  const btnEmp = document.getElementById('btnNovoEmprestimoDetalheLeitor');
  if (btnEmp) btnEmp.style.display = escreve && leitor.ativo ? '' : 'none';
  const btnRes = document.getElementById('btnNovaReservaDetalheLeitor');
  if (btnRes) btnRes.style.display = escreve && leitor.ativo ? '' : 'none';

  abrirModal('modalDetalhesLeitor');
}

/* ===== Leitor pré-selecionado nos formulários de Empréstimo/Reserva =====
 * Quando o bibliotecário chega a estas telas a partir da Central do Leitor
 * (botões "Novo Empréstimo"/"Nova Reserva"), o campo Leitor vem preenchido
 * e travado (mostrando o nome + botão "Alterar") em vez do <select> normal,
 * para não obrigar uma segunda seleção do mesmo leitor. Chegando pelo menu
 * lateral, o formulário continua abrindo vazio — resetLeitorFixo() garante
 * isso a cada showSection('emprestimos'|'reservas', ...). */
function resetLeitorFixo(prefixo) {
  const sel = document.getElementById(`${prefixo}Usuario`);
  const fixo = document.getElementById(`${prefixo}UsuarioFixo`);
  if (sel) sel.style.display = '';
  if (fixo) fixo.style.display = 'none';
}
function fixarLeitorNoFormulario(prefixo, leitorId, leitorNome) {
  if (!leitorId) return;
  const sel = document.getElementById(`${prefixo}Usuario`);
  const fixo = document.getElementById(`${prefixo}UsuarioFixo`);
  const fixoNome = document.getElementById(`${prefixo}UsuarioFixoNome`);
  if (!sel || !fixo || !fixoNome) return;
  sel.value = leitorId;
  fixoNome.textContent = leitorNome || '—';
  sel.style.display = 'none';
  fixo.style.display = 'flex';
}
// Botão "Alterar" do campo travado: volta a mostrar o <select> normal
// (o leitor pré-selecionado continua marcado nele) sem precisar fechar e
// reabrir o formulário.
function alterarLeitorFixo(prefixo) {
  const sel = document.getElementById(`${prefixo}Usuario`);
  const fixo = document.getElementById(`${prefixo}UsuarioFixo`);
  if (!sel || !fixo) return;
  fixo.style.display = 'none';
  sel.style.display = '';
  sel.focus();
}

// Ações rápidas do painel: fecha o modal, navega para a seção certa,
// aguarda o carregamento dos selects (agora que showSection retorna essa
// promise) e só então trava o campo Leitor preenchido, movendo o foco
// para o próximo campo do formulário (Livro/Exemplar).
async function novaAcaoParaLeitor(tipo) {
  const leitorId = _leitorDetalheId;
  const leitorNome = document.getElementById('leitorDetalheNome')?.textContent?.trim() || '';
  fecharModal('modalDetalhesLeitor');
  if (tipo === 'emprestimo') {
    // Empréstimo agora vive num modal (redesenho de 14/07/2026): navega para
    // a seção, abre o modal "Novo Empréstimo" (que por padrão reseta o campo
    // Leitor) e só então trava o leitor vindo da Central do Leitor — nessa
    // ordem, para não perder a trava logo em seguida. abrirModal() foca o
    // primeiro campo automaticamente após 50ms; aqui adiamos o foco para
    // além disso, para pousar em Livro (o leitor já está definido).
    await showSection('emprestimos', document.getElementById('nav-emprestimos'));
    abrirModalNovoEmprestimo();
    fixarLeitorNoFormulario('emprestimo', leitorId, leitorNome);
    setTimeout(() => document.getElementById('emprestimoLivro')?.focus(), 100);
  } else {
    await showSection('reservas', document.getElementById('nav-reservas'));
    fixarLeitorNoFormulario('reserva', leitorId, leitorNome);
    document.getElementById('reservaLivro')?.focus();
  }
}

async function updateUsuario() {
  const id = document.getElementById('editUsuarioId').value;
  const res = await UsuarioService.atualizar(id, {
    nome: val('editUsuarioNome'),
    email: val('editUsuarioEmail'),
    telefone: val('editUsuarioTelefone'),
  });
  showAlert('usuarioAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  fecharModal('modalUsuario');
  await reloadUsuarioSelects();
  await renderUsuarios();
}
async function desativarUsuario(id) {
  if (pendingOp) return;
  if (!confirm('Desativar este leitor? O histórico será preservado.')) return;
  pendingOp = true;
  const res = await UsuarioService.inativar(id);
  pendingOp = false;
  showAlert('usuarioAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  await reloadUsuarioSelects();
  loadUsuariosKpis();
  await renderUsuarios();
}
async function ativarUsuario(id) {
  if (pendingOp) return;
  pendingOp = true;
  const res = await UsuarioService.reativar(id);
  pendingOp = false;
  showAlert('usuarioAlert', res.message, res.ok ? 'success' : 'error');
  if (!res.ok) return;
  await reloadUsuarioSelects();
  loadUsuariosKpis();
  await renderUsuarios();
}
