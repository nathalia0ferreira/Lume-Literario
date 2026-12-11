import { useCallback, useEffect, useRef, useState } from 'react';
import type { Chart } from 'chart.js';
import { podeEscrever } from '../lib/api';
import { useEvento } from '../lib/eventos';
import { fmtMoeda } from '../lib/formato';
import { LinhasCarregando } from '../componentes/LinhasCarregando';

type Stats = {
  usuarios: number;
  livros: number;
  exemplares: number;
  exemplares_disponiveis: number;
  emprestimosAtivos: number;
  reservasPendentes: number;
  multasEmAberto: number;
};
type Atraso = { emprestimo_id: string; titulo: string; nome: string; dias_atraso: number; valor_multa: number };
type Categoria = { nome: string | null; total: number };
type Resp<T> = { data: T | null; error: { message: string } | null };

const TOOLTIP = { backgroundColor: '#3b0001', titleColor: '#D4BF82', bodyColor: '#F0E7C4' };

type ClasseChart = typeof import('chart.js/auto').default;

// Monta o gráfico no canvas e destrói ao sair/atualizar. O Chart.js só baixa quando o Painel desenha.
function useGrafico(criar: (C: ClasseChart, canvas: HTMLCanvasElement) => Chart | null, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let grafico: Chart | null = null;
    let vivo = true;
    import('chart.js/auto').then(({ default: C }) => {
      if (vivo && ref.current) grafico = criar(C, ref.current);
    });
    return () => {
      vivo = false;
      grafico?.destroy();
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

export function Painel() {
  const [stats, setStats] = useState<Resp<Stats> | null>(null);
  const [atrasos, setAtrasos] = useState<Resp<Atraso[]> | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  const carregar = useCallback(() => {
    apiQuery<Stats>('dashboardStats').then(setStats);
    apiQuery<Atraso[]>('dashboardAtrasos').then(setAtrasos);
    apiQuery<Categoria[]>('dashboardCategorias').then(({ data }) => setCategorias(data ?? []));
  }, []);
  useEffect(carregar, [carregar]);
  // Devolução feita pelo botão da tabela (modal global) atualiza números e lista.
  useEvento('lume:emprestimos-mudaram', carregar);

  const s = stats?.data;
  const totalEx = Number(s?.exemplares || 0);
  const dispEx = Number(s?.exemplares_disponiveis || 0);
  // O resto (total - disponíveis - emprestados) são exemplares baixados ou em manutenção.
  const empEx = Number(s?.emprestimosAtivos || 0);
  const foraEx = Math.max(0, totalEx - dispEx - empEx);
  const fatias = [
    { cor: '#034601', rotulo: 'Disponíveis', n: dispEx },
    { cor: '#810102', rotulo: 'Emprestados', n: empEx },
    { cor: '#D4BF82', rotulo: 'Fora de circulação', n: foraEx },
  ];

  const donut = useGrafico(
    (C, canvas) =>
      s
        ? new C(canvas, {
            type: 'doughnut',
            data: {
              labels: fatias.map((f) => f.rotulo),
              datasets: [
                {
                  data: fatias.map((f) => f.n),
                  backgroundColor: fatias.map((f) => f.cor),
                  borderWidth: 0,
                  hoverOffset: 4,
                },
              ],
            },
            options: {
              cutout: '72%',
              plugins: {
                legend: { display: false },
                tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.label}: ${c.parsed}` } },
              },
            },
          })
        : null,
    [dispEx, empEx, foraEx, !!s],
  );

  const barras = useGrafico(
    (C, canvas) => {
      const cats = categorias.slice(0, 8);
      if (!cats.length) return null;
      return new C(canvas, {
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
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.parsed.x} livro(s)` } },
          },
          scales: {
            x: {
              grid: { color: 'rgba(212,191,130,.2)' },
              ticks: { font: { size: 11 }, color: '#5a3a30', precision: 0 },
            },
            y: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#5a3a30', autoSkip: false } },
          },
        },
      });
    },
    // O canvas só existe depois que as estatísticas chegam.
    [categorias, !!s],
  );

  const nome = usuarioEmail?.split('@')[0];
  const lista = atrasos?.data ?? [];
  const kpis = s && [
    { valor: s.usuarios ?? 0, rotulo: 'Leitores Ativos' },
    { valor: s.livros ?? 0, rotulo: 'Títulos no Acervo', cor: 'green' },
    {
      valor: dispEx,
      rotulo: 'Exemplares Disponíveis',
      cor: 'gold',
      sub: `${totalEx ? Math.round((dispEx / totalEx) * 100) : 0}% do total de ${totalEx}`,
    },
    { valor: s.emprestimosAtivos ?? 0, rotulo: 'Empréstimos Ativos', cor: 'teal' },
    { valor: s.reservasPendentes ?? 0, rotulo: 'Reservas Pendentes', cor: 'slate' },
    { valor: s.multasEmAberto ?? 0, rotulo: 'Multas em Aberto', cor: 'amber' },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Painel Geral</h2>
          <p className="page-subtitle">
            {nome
              ? `Bem-vindo de volta, ${nome}! Aqui está o resumo atual da biblioteca.`
              : 'Aqui está o resumo da situação atual da biblioteca.'}
          </p>
        </div>
      </div>

      {lista.length > 0 && (
        <div className="overdue-banner">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <strong>{lista.length}</strong> empréstimo(s) em atraso.
        </div>
      )}

      <div className="stats" aria-live="polite" aria-busy={!stats}>
        {!stats ? (
          Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="stat-card" aria-hidden="true">
              <span className="esqueleto" style={{ height: 28, width: '40%' }} />
              <span className="esqueleto" style={{ marginTop: 10 }} />
            </div>
          ))
        ) : stats.error ? (
          <div className="alert alert-error col-full">Erro ao carregar estatísticas: {stats.error.message}</div>
        ) : (
          kpis!.map((k) => (
            <div key={k.rotulo} className={'stat-card' + (k.cor ? ' ' + k.cor : '')}>
              <div className="kpi-value">{k.valor}</div>
              <div className="kpi-label">{k.rotulo}</div>
              {k.sub && <div className="kpi-sub">{k.sub}</div>}
            </div>
          ))
        )}
      </div>

      {s && (
        <div className="charts-row" style={{ display: 'grid' }}>
          <div className="chart-card">
            <h3 className="chart-title">Disponibilidade do Acervo</h3>
            <div className="chart-wrap-donut">
              <canvas ref={donut} role="img" aria-label={fatias.map((f) => `${f.rotulo}: ${f.n}`).join(', ')} />
            </div>
            <div className="chart-legend">
              {fatias
                .filter((f) => f.n > 0)
                .map((f) => (
                  <div key={f.rotulo} className="chart-legend-item">
                    <span className="chart-legend-dot" style={{ background: f.cor }} />
                    <span>
                      {f.rotulo} ({f.n})
                    </span>
                  </div>
                ))}
            </div>
          </div>
          <div className="chart-card">
            <h3 className="chart-title">Livros por Categoria</h3>
            {/* Altura cresce com o número de categorias para caber todos os rótulos. */}
            <div className="chart-wrap-bar" style={{ height: Math.max(175, Math.min(categorias.length, 8) * 28) }}>
              <canvas
                ref={barras}
                role="img"
                aria-label={categorias
                  .slice(0, 8)
                  .map((c) => `${c.nome || 'Sem cat.'}: ${c.total}`)
                  .join(', ')}
              />
            </div>
          </div>
        </div>
      )}

      <div className="dashboard-block">
        <h3 className="block-title">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          Empréstimos em Atraso
        </h3>
        <div className="table-wrap" aria-busy={!atrasos}>
          <table>
            <thead>
              <tr>
                <th scope="col">Livro</th>
                <th scope="col">Leitor</th>
                <th scope="col">Situação</th>
                <th scope="col">Dias</th>
                <th scope="col">Multa</th>
                <th scope="col">Ação</th>
              </tr>
            </thead>
            <tbody>
              {!atrasos ? (
                <LinhasCarregando colunas={6} linhas={3} />
              ) : atrasos.error ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    Erro: {atrasos.error.message}
                  </td>
                </tr>
              ) : !lista.length ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    Nenhum empréstimo em atraso.
                  </td>
                </tr>
              ) : (
                lista.map((e) => {
                  const dias = Number(e.dias_atraso || 0);
                  const muito = dias > 30;
                  return (
                    <tr key={e.emprestimo_id}>
                      <td data-label="Livro">
                        <strong>{e.titulo}</strong>
                      </td>
                      <td data-label="Leitor">{e.nome}</td>
                      <td data-label="Situação">
                        <span className={muito ? 'status-muito-atrasado' : 'status-atrasado'}>
                          <span className={`status-dot ${muito ? 'red' : 'orange'}`} />
                          {muito ? 'Muito atrasado' : 'Atrasado'}
                        </span>
                      </td>
                      <td data-label="Dias">
                        <span className={`badge badge-${muito ? 'overdue' : 'warning'}`}>{dias} dias</span>
                      </td>
                      <td data-label="Multa">{fmtMoeda(e.valor_multa)}</td>
                      <td className="td-actions">
                        {podeEscrever() ? (
                          <button
                            className="btn btn-success btn-sm"
                            onClick={() => abrirDevolucaoEmprestimo(e.emprestimo_id)}
                          >
                            Devolver
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
