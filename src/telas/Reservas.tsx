import { useEffect, useState } from 'react';
import { escrever, lerPagina, PAGE_SIZE, podeEscrever, type Pagina } from '../lib/api';
import { fmtData } from '../lib/formato';
import { Destaque } from '../componentes/Destaque';
import { Modal } from '../componentes/Modal';
import { LinhasCarregando } from '../componentes/LinhasCarregando';
import { Paginacao } from '../componentes/Paginacao';
import { Seletor, type Opcao } from '../componentes/Seletor';
import { useAlerta } from '../componentes/useAlerta';
import { useConfirmacao } from '../componentes/useConfirmacao';

type Status = 'Ativa' | 'Atendida' | 'Cancelada';
type Reserva = {
  reserva_id: string;
  livro_id: string | null;
  livro_titulo: string | null;
  usuario_nome: string | null;
  fila: number | null;
  status: Status;
  data_reserva: string | null;
};
type Stats = { ativas: number; atendidas: number; livroMaisReservado: { titulo: string; total: number } | null };
type Resumo = {
  disponiveis: number;
  emprestados: number;
  reservas: number;
  proximaDevolucao: string | null;
  fila: { reserva_id: string; usuario_nome: string | null }[];
};

// Atalhos "Nova Reserva" da Central do Leitor e do Detalhe do Livro chegam com um dos dois já escolhido.
export type ReservasProps = { leitor?: { id: string; nome: string }; livroId?: string };

const COR_STATUS: Record<Status, string> = { Ativa: 'success', Atendida: 'info', Cancelada: 'danger' };
const BadgeStatus = ({ status }: { status: Status }) => (
  <span className={`badge badge-${COR_STATUS[status] || 'danger'}`}>{status}</span>
);
// 1ª posição em dourado (é a próxima a ser atendida); as demais neutras.
const BadgeFila = ({ fila }: { fila: number | null }) =>
  fila == null ? <>—</> : <span className={`badge ${fila === 1 ? 'badge-warning' : 'badge-info'}`}>{fila}ª</span>;

const SELECIONE: Opcao = { valor: '', rotulo: 'Selecione...' };

export function Reservas({ leitor, livroId }: ReservasProps) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [livros, setLivros] = useState<Opcao[]>([SELECIONE]);
  const [leitores, setLeitores] = useState<Opcao[]>([SELECIONE]);
  const [livro, setLivro] = useState(livroId ?? '');
  const [usuario, setUsuario] = useState(leitor?.id ?? '');
  const [leitorFixo, setLeitorFixo] = useState(leitor?.nome ?? '');
  const [resumo, setResumo] = useState<Resumo | 'carregando' | null>(null);
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [filtro, setFiltro] = useState<Status | null>(null);
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Reserva> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [aberta, setAberta] = useState<Reserva | null>(null);
  const [filaAberta, setFilaAberta] = useState<Resumo['fila'] | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();
  const [confirmacao, confirmar] = useConfirmacao();

  useEffect(() => {
    apiQuery<{ livro_id: string; titulo: string }[]>('livrosBasico').then(({ data }) =>
      setLivros([SELECIONE, ...(data ?? []).map((l) => ({ valor: l.livro_id, rotulo: l.titulo }))]),
    );
    apiQuery<{ usuario_id: string; nome: string }[]>('usuariosAtivosBasico').then(({ data }) =>
      setLeitores([SELECIONE, ...(data ?? []).map((u) => ({ valor: u.usuario_id, rotulo: u.nome }))]),
    );
  }, []);

  useEffect(() => {
    apiQuery<Stats>('reservasStats').then(({ data }) => data && setStats(data));
  }, [recarga]);

  // Resumo de disponibilidade do livro escolhido (a nova reserva já conta depois de criada).
  useEffect(() => {
    if (!livro) return setResumo(null);
    let atual = true;
    setResumo('carregando');
    apiQuery<Resumo>('livroResumoDisponibilidade', { livro_id: livro }).then(({ data, error }) => {
      if (atual) setResumo(error || !data ? null : data);
    });
    return () => {
      atual = false;
    };
  }, [livro, recarga]);

  useEffect(() => {
    const t = setTimeout(() => {
      setTermo(busca.trim());
      setPagina(1);
    }, 300);
    return () => clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    let atual = true;
    setCarregando(true);
    lerPagina<Reserva>('reservasPagina', { page: pagina, pageSize: PAGE_SIZE, q: termo, status: filtro }).then(
      (r) => atual && (setResultado(r), setCarregando(false)),
    );
    return () => {
      atual = false;
    };
  }, [termo, pagina, filtro, recarga]);

  // A fila completa só aparece no detalhe de uma reserva ativa.
  useEffect(() => {
    setFilaAberta(null);
    if (!aberta || aberta.status !== 'Ativa' || !aberta.livro_id) return;
    let atual = true;
    apiQuery<Resumo>('livroResumoDisponibilidade', { livro_id: aberta.livro_id }).then(
      ({ data }) => atual && setFilaAberta(data?.fila ?? []),
    );
    return () => {
      atual = false;
    };
  }, [aberta]);

  async function executar(acao: string, payload: object) {
    if (ocupado) return false;
    setOcupado(true);
    const res = await escrever(acao, payload);
    setOcupado(false);
    mostrarAlerta(res.message, res.ok);
    if (res.ok) setRecarga((n) => n + 1);
    return res.ok;
  }

  async function criar() {
    if (await executar('reservaCriar', { usuario_id: usuario, livro_id: livro })) setPagina(1);
  }

  const mudarStatus = async (r: Reserva, status: Status) => {
    const quem = r.usuario_nome || 'este leitor';
    const texto = `Cancelar a reserva de ${quem}? A posição na fila será perdida.`;
    if (status === 'Cancelada' && !(await confirmar('Cancelar reserva', texto, 'Cancelar reserva'))) return;
    setAberta(null);
    executar('reservaAtualizarStatus', { id: r.reserva_id, status });
  };

  function filtrar(status: Status) {
    setFiltro(filtro === status ? null : status);
    setPagina(1);
  }

  const linhas = resultado?.data ?? [];
  const total = Number(resultado?.count) || 0;
  const escreve = podeEscrever();
  const top = stats?.livroMaisReservado;

  const card = (status: Status, rotulo: string, numero: number | undefined, extra = '') => (
    <button
      type="button"
      className={
        'usuarios-kpi-card usuarios-kpi-clicavel' + extra + (filtro === status ? ' usuarios-kpi-selecionado' : '')
      }
      aria-pressed={filtro === status}
      onClick={() => filtrar(status)}
    >
      <span className="usuarios-kpi-num">{numero ?? '—'}</span>
      <span className="usuarios-kpi-label">{rotulo}</span>
    </button>
  );

  const acoes = (r: Reserva) =>
    escreve && r.status === 'Ativa' ? (
      <>
        <button className="btn btn-success btn-sm" disabled={ocupado} onClick={() => mudarStatus(r, 'Atendida')}>
          Marcar como atendida
        </button>
        <button className="btn btn-danger btn-sm" disabled={ocupado} onClick={() => mudarStatus(r, 'Cancelada')}>
          Cancelar
        </button>
      </>
    ) : null;

  return (
    <>
      <div className="page-header">
        <h2>Reservas</h2>
      </div>
      {alerta}

      <div className="usuarios-kpis">
        {card('Ativa', 'Reservas ativas', stats?.ativas)}
        {card('Atendida', 'Atendidas', stats?.atendidas, ' usuarios-kpi-verde')}
        <div className="usuarios-kpi-card usuarios-kpi-muted">
          <span className="usuarios-kpi-num usuarios-kpi-num-texto">{top ? top.titulo : '—'}</span>
          <span className="usuarios-kpi-subtexto">
            {top ? `${top.total} reserva${top.total === 1 ? '' : 's'}` : ''}
          </span>
          <span className="usuarios-kpi-label">Livro mais reservado</span>
        </div>
      </div>

      <div className="form-card">
        <h3>Nova Reserva</h3>
        <div className="form-grid">
          {/* Livro antes de Leitor: o pedido costuma chegar pelo título. */}
          <div className="form-group">
            <label>Livro *</label>
            <Seletor opcoes={livros} valor={livro} aoMudar={setLivro} rotulo="Livro" />
          </div>
          {resumo && (
            <div className="emprestimo-resumo-livro col-full">
              {resumo === 'carregando' ? (
                <span className="emprestimo-resumo-carregando">Carregando disponibilidade...</span>
              ) : (
                <>
                  <span className="emprestimo-resumo-item">
                    <strong>{resumo.disponiveis}</strong> disponível(is)
                  </span>
                  <span className="emprestimo-resumo-item">
                    <strong>{resumo.emprestados}</strong> emprestado(s)
                  </span>
                  <span className="emprestimo-resumo-item">
                    <strong>{resumo.reservas}</strong> reserva(s) ativa(s)
                  </span>
                  {resumo.disponiveis === 0 && resumo.proximaDevolucao && (
                    <span className="emprestimo-resumo-item emprestimo-resumo-linha-cheia">
                      Última devolução prevista: <strong>{fmtData(resumo.proximaDevolucao)}</strong>
                    </span>
                  )}
                  {resumo.fila.length > 0 && (
                    <div className="emprestimo-resumo-linha-cheia">
                      <span className="emprestimo-resumo-item">
                        <strong>Fila atual</strong>
                      </span>
                      <ol className="reserva-fila-lista">
                        {resumo.fila.map((f) => (
                          <li key={f.reserva_id}>{f.usuario_nome || '—'}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <div className="form-group">
            <label>Leitor *</label>
            {leitorFixo ? (
              <div className="leitor-fixo">
                <span className="leitor-fixo-nome">{leitorFixo}</span>
                <button type="button" className="leitor-fixo-alterar" onClick={() => setLeitorFixo('')}>
                  Alterar
                </button>
              </div>
            ) : (
              <Seletor opcoes={leitores} valor={usuario} aoMudar={setUsuario} rotulo="Leitor" />
            )}
          </div>
        </div>
        <button className="btn btn-primary" onClick={criar} disabled={ocupado}>
          Criar Reserva
        </button>
      </div>

      <h3>Lista de Reservas</h3>
      <div className="search-row">
        <input
          type="search"
          placeholder="Buscar por livro ou leitor..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar reserva"
        />
        <span className="search-hint" aria-live="polite">
          {resultado &&
            !resultado.error &&
            (termo
              ? `${total} resultado(s) para "${termo}"`
              : filtro
                ? `${total} reserva(s) — filtrando por "${filtro}"`
                : `${total} reserva(s)`)}
        </span>
      </div>
      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Livro</th>
              <th scope="col">Leitor</th>
              <th scope="col">Fila</th>
              <th scope="col">Status</th>
              <th scope="col">Reserva em</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {!resultado ? (
              <LinhasCarregando colunas={6} />
            ) : resultado.error ? (
              <tr>
                <td colSpan={6} className="empty-state">
                  Erro: {resultado.error.message}
                </td>
              </tr>
            ) : !linhas.length ? (
              <tr>
                <td colSpan={6} className="empty-state">
                  Nenhuma reserva encontrada.
                </td>
              </tr>
            ) : (
              linhas.map((r) => (
                <tr
                  key={r.reserva_id}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => setAberta(r)}
                  onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setAberta(r)}
                >
                  <td data-label="Livro">
                    <Destaque texto={r.livro_titulo} termo={termo} />
                  </td>
                  <td data-label="Leitor">
                    <Destaque texto={r.usuario_nome} termo={termo} />
                  </td>
                  <td data-label="Fila">{r.status === 'Ativa' ? <BadgeFila fila={r.fila} /> : '—'}</td>
                  <td data-label="Status">
                    <BadgeStatus status={r.status} />
                  </td>
                  <td data-label="Reserva em">{fmtData(r.data_reserva)}</td>
                  <td className="td-actions" onClick={(e) => e.stopPropagation()}>
                    {acoes(r) ?? '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div>
        {resultado && !resultado.error && linhas.length > 0 && (
          <Paginacao
            total={total}
            pagina={pagina}
            irPara={(p) => {
              setPagina(p);
              document.getElementById('reservas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>

      {aberta && (
        <Modal titulo="Detalhes da Reserva" aoFechar={() => setAberta(null)}>
          <div className="detalhe-grid">
            <div className="detalhe-item">
              <span className="detalhe-label">Livro</span>
              <span className="detalhe-valor">{aberta.livro_titulo || '—'}</span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Leitor</span>
              <span className="detalhe-valor">{aberta.usuario_nome || '—'}</span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Status</span>
              <span className="detalhe-valor">
                <BadgeStatus status={aberta.status} />
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Reserva em</span>
              <span className="detalhe-valor">{fmtData(aberta.data_reserva)}</span>
            </div>
          </div>
          {aberta.status === 'Ativa' && aberta.livro_id && (
            <div className="dashboard-block">
              <h4 className="livro-secao-titulo">Fila completa{filaAberta ? ` (${filaAberta.length})` : ''}</h4>
              <div className="livro-reservas-lista">
                {!filaAberta ? (
                  <p className="livro-lista-vazia">Carregando fila...</p>
                ) : !filaAberta.length ? (
                  <p className="livro-lista-vazia">Nenhuma reserva ativa para este livro.</p>
                ) : (
                  filaAberta.map((f, i) => (
                    <div
                      key={f.reserva_id}
                      className={
                        'livro-reserva-item' + (f.reserva_id === aberta.reserva_id ? ' livro-reserva-item-atual' : '')
                      }
                    >
                      <span className="livro-reserva-nome">{f.usuario_nome || '—'}</span>
                      <span className="livro-reserva-fila">{i + 1}ª posição</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
          <div className="modal-actions">
            {acoes(aberta)}
            <button className="btn btn-danger btn-sm" onClick={() => setAberta(null)}>
              Fechar
            </button>
          </div>
        </Modal>
      )}
      {confirmacao}
    </>
  );
}
