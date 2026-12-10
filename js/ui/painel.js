/* ---------- Dashboard ---------- */
async function renderDashboard() {
  // Busca em paralelo: stats + atrasos + categorias
  // (Atividade Recente saiu do Painel Geral em 16/07/2026 — ver página
  // Auditoria, que mostra o histórico completo de ações com filtros.)
  const [stRes, atRes, catRes] = await Promise.all([
    DashboardRepo.stats(),
    DashboardRepo.emprestimosEmAtraso(),
    DashboardRepo.categorias(),
  ]);

  /* --- KPIs --- */
  const statsEl = document.getElementById('statsContainer');
  if (stRes.error) {
    statsEl.innerHTML = `<div class="alert alert-error" style="grid-column:1/-1">Erro ao carregar estatísticas: ${sanitize(stRes.error.message)}</div>`;
  } else {
    const s = stRes.data || {};
    const totalEx = Number(s.exemplares || 0);
    const dispEx = Number(s.exemplares_disponiveis || 0);
    const pctDisp = totalEx > 0 ? Math.round((dispEx / totalEx) * 100) : 0;
    statsEl.innerHTML = `
        <div class="stat-card">
            <div class="kpi-value">${s.usuarios ?? 0}</div>
            <div class="kpi-label">Leitores Ativos</div>
        </div>
        <div class="stat-card green">
            <div class="kpi-value">${s.livros ?? 0}</div>
            <div class="kpi-label">Títulos no Acervo</div>
        </div>
        <div class="stat-card gold">
            <div class="kpi-value">${dispEx}</div>
            <div class="kpi-label">Exemplares Disponíveis</div>
            <div class="kpi-sub">${pctDisp}% do total de ${totalEx}</div>
        </div>
        <div class="stat-card teal">
            <div class="kpi-value">${s.emprestimosAtivos ?? 0}</div>
            <div class="kpi-label">Empréstimos Ativos</div>
        </div>
        <div class="stat-card slate">
            <div class="kpi-value">${s.reservasPendentes ?? 0}</div>
            <div class="kpi-label">Reservas Pendentes</div>
        </div>
        <div class="stat-card amber">
            <div class="kpi-value">${s.multasEmAberto ?? 0}</div>
            <div class="kpi-label">Multas em Aberto</div>
        </div>`;

    /* --- Gráficos --- */
    renderGraficos(s, catRes.data || []);
  }

  /* --- Tabela de atrasos --- */
  const tbody = document.getElementById('atrasosTable');
  const banner = document.getElementById('overduesBanner');
  if (atRes.error) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Erro: ${sanitize(atRes.error.message)}</td></tr>`;
    if (banner) banner.style.display = 'none';
    return;
  }
  const atrasados = atRes.data || [];
  if (banner) {
    banner.style.display = atrasados.length ? 'flex' : 'none';
    document.getElementById('overduesCount').textContent = atrasados.length;
  }
  if (!atrasados.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Nenhum empréstimo em atraso.</td></tr>';
  } else {
    tbody.innerHTML = atrasados
      .map((e) => {
        const dias = Number(e.dias_atraso || 0);
        const muitoAtrasado = dias > 30;
        const situacaoBadge = muitoAtrasado
          ? `<span class="status-muito-atrasado"><span class="status-dot red"></span>Muito atrasado</span>`
          : `<span class="status-atrasado"><span class="status-dot orange"></span>Atrasado</span>`;
        const acaoBtn = podeEscrever()
          ? `<button class="btn btn-success btn-sm" onclick="showSection('emprestimos',document.getElementById('nav-emprestimos'))" aria-label="Ir para empréstimos">Devolver</button>`
          : '&#8212;';
        return `<tr>
                <td data-label="Livro"><strong>${sanitize(e.titulo)}</strong></td>
                <td data-label="Leitor">${sanitize(e.nome)}</td>
                <td data-label="Situação">${situacaoBadge}</td>
                <td data-label="Dias"><span class="badge badge-${muitoAtrasado ? 'overdue' : 'warning'}">${dias} dias</span></td>
                <td data-label="Multa">${fmtMoeda(e.valor_multa)}</td>
                <td class="td-actions">${acaoBtn}</td>
            </tr>`;
      })
      .join('');
  }
}

function renderGraficos(s, categorias) {
  const chartsRow = document.getElementById('chartsRow');
  if (!chartsRow) return;
  chartsRow.style.display = 'grid';

  const dispEx = Number(s.exemplares_disponiveis || 0);
  const totalEx = Number(s.exemplares || 0);
  const empEx = totalEx - dispEx;
  const outros = Math.max(0, totalEx - dispEx - empEx);

  /* Gráfico 1: Donut de disponibilidade */
  const ctxDisp = document.getElementById('chartDisponibilidade');
  if (ctxDisp) {
    if (_chartDisp) _chartDisp.destroy();
    _chartDisp = new Chart(ctxDisp, {
      type: 'doughnut',
      data: {
        labels: ['Disponíveis', 'Emprestados', 'Outros'],
        datasets: [
          {
            data: [dispEx, empEx, outros],
            backgroundColor: ['#034601', '#810102', '#D4BF82'],
            borderWidth: 0,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#3b0001',
            titleColor: '#D4BF82',
            bodyColor: '#F0E7C4',
            callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.parsed}` },
          },
        },
      },
    });
    const leg = document.getElementById('legendDisponibilidade');
    if (leg)
      leg.innerHTML = [
        { cor: '#034601', label: 'Disponíveis', n: dispEx },
        { cor: '#810102', label: 'Emprestados', n: empEx },
        { cor: '#D4BF82', label: 'Outros', n: outros },
      ]
        .filter((i) => i.n > 0)
        .map(
          (i) =>
            `<div class="chart-legend-item"><span class="chart-legend-dot" style="background:${i.cor}"></span><span>${i.label} (${i.n})</span></div>`,
        )
        .join('');
  }

  /* Gráfico 2: Barras horizontais por categoria */
  const ctxCat = document.getElementById('chartCategorias');
  if (ctxCat && categorias.length) {
    if (_chartCat) _chartCat.destroy();
    const cats = categorias.slice(0, 8);
    _chartCat = new Chart(ctxCat, {
      type: 'bar',
      data: {
        labels: cats.map((c) => c.nome || 'Sem cat.'),
        datasets: [
          {
            data: cats.map((c) => c.total || 0),
            backgroundColor: 'rgba(129,1,2,.75)',
            borderRadius: 6,
            borderSkipped: false,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#3b0001',
            titleColor: '#D4BF82',
            bodyColor: '#F0E7C4',
            callbacks: { label: (ctx) => ` ${ctx.parsed.x} livro(s)` },
          },
        },
        scales: {
          x: {
            grid: { color: 'rgba(212,191,130,.2)' },
            ticks: { font: { size: 11 }, color: '#5a3a30' },
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: '#5a3a30' },
          },
        },
        maintainAspectRatio: false,
      },
    });
  }
}
