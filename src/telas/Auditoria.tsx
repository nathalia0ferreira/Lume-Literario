import { useEffect, useState } from 'react';
import { lerPagina, PAGE_SIZE, type Pagina } from '../lib/api';
import { fmtData, fmtHora, hojeStr } from '../lib/formato';
import { Destaque } from '../componentes/Destaque';
import { Modal } from '../componentes/Modal';
import { LinhasCarregando } from '../componentes/LinhasCarregando';
import { Paginacao } from '../componentes/Paginacao';
import { Seletor, type Opcao } from '../componentes/Seletor';

// Rótulos em português para `acao` e `entidade` do log_auditoria.
const ACAO_PT: Record<string, string> = {
  'usuario.criar': 'Leitor cadastrado',
  'usuario.atualizar': 'Leitor atualizado',
  'usuario.inativar': 'Leitor inativado',
  'usuario.reativar': 'Leitor reativado',
  'livro.criar': 'Livro cadastrado',
  'livro.atualizar': 'Livro atualizado',
  'livro.excluir': 'Livro excluído',
  'exemplar.criar': 'Exemplar cadastrado',
  'exemplar.status': 'Status de exemplar atualizado',
  'exemplar.excluir': 'Exemplar excluído',
  'emprestimo.criar': 'Empréstimo registrado',
  'emprestimo.devolver': 'Livro devolvido',
  'reserva.criar': 'Reserva criada',
  'reserva.status': 'Reserva atualizada',
  'multa.pagar': 'Multa paga',
  'perfil.definir': 'Papel de acesso definido',
  'perfil.atualizar': 'Perfil próprio atualizado',
  'categoria.criar': 'Categoria cadastrada',
  'editora.criar': 'Editora cadastrada',
  'autor.criar': 'Autor cadastrado',
};
const ENTIDADE_PT: Record<string, string> = {
  usuario: 'Leitor',
  livro: 'Livro',
  exemplar: 'Exemplar',
  emprestimo: 'Empréstimo',
  reserva: 'Reserva',
  multa: 'Multa',
  app_perfil: 'Perfil de acesso',
  categoria: 'Categoria',
  editora: 'Editora',
  autor: 'Autor',
};

const PERIODOS: Opcao[] = [
  { valor: '', rotulo: 'Qualquer período' },
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'semana', rotulo: 'Esta semana' },
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'personalizado', rotulo: 'Personalizado' },
];
const ACOES: Opcao[] = [
  { valor: '', rotulo: 'Todas as ações' },
  ...Object.entries(ACAO_PT).map(([valor, rotulo]) => ({ valor, rotulo })),
];
const ENTIDADES: Opcao[] = [
  { valor: '', rotulo: 'Todas as entidades' },
  ...Object.entries(ENTIDADE_PT).map(([valor, rotulo]) => ({ valor, rotulo })),
];

type Alteracao = { campo: string; de?: string | null; para?: string | null };
type Registro = {
  id: number;
  criado_em: string | null;
  usuario_email: string | null;
  acao: string;
  entidade: string | null;
  registro_id: string | null;
  detalhe: ({ alteracoes?: Alteracao[] } & Record<string, unknown>) | null;
};

// Período escolhido -> limites de/até para os filtros gte/lte da API.
function intervalo(periodo: string, de: string, ate: string) {
  const hoje = hojeStr();
  const fimHoje = `${hoje}T23:59:59`;
  if (periodo === 'hoje') return { de: `${hoje}T00:00:00`, ate: fimHoje };
  if (periodo === 'semana') {
    const seg = new Date();
    seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
    return { de: `${seg.toISOString().split('T')[0]}T00:00:00`, ate: fimHoje };
  }
  if (periodo === 'mes') return { de: `${hoje.slice(0, 7)}-01T00:00:00`, ate: fimHoje };
  if (periodo === 'personalizado') return { de: de ? `${de}T00:00:00` : '', ate: ate ? `${ate}T23:59:59` : '' };
  return { de: '', ate: '' };
}

export function Auditoria() {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [usuario, setUsuario] = useState('');
  const [acao, setAcao] = useState('');
  const [entidade, setEntidade] = useState('');
  const [pagina, setPagina] = useState(1);
  const [usuarios, setUsuarios] = useState<Opcao[]>([{ valor: '', rotulo: 'Todos os usuários' }]);
  const [resultado, setResultado] = useState<Pagina<Registro> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [aberto, setAberto] = useState<Registro | null>(null);

  useEffect(() => {
    apiQuery<string[]>('auditoriaUsuarios').then(({ data }) =>
      setUsuarios([{ valor: '', rotulo: 'Todos os usuários' }, ...(data ?? []).map((e) => ({ valor: e, rotulo: e }))]),
    );
  }, []);

  // Espera 300 ms sem digitar antes de buscar.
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
    lerPagina<Registro>('auditoriaPagina', {
      page: pagina,
      pageSize: PAGE_SIZE,
      q: termo,
      usuario,
      acao,
      entidade,
      ...intervalo(periodo, de, ate),
    }).then((r) => atual && (setResultado(r), setCarregando(false)));
    return () => {
      atual = false;
    };
  }, [termo, pagina, periodo, de, ate, usuario, acao, entidade]);

  // Todo filtro novo volta para a página 1.
  const filtro = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPagina(1);
  };

  const linhas = resultado?.data ?? [];
  const total = Number(resultado?.count) || 0;
  const alteracoes = aberto?.detalhe?.alteracoes;

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Auditoria</h2>
          <p className="page-subtitle">Histórico completo de ações realizadas no sistema, com quem, quando e o quê.</p>
        </div>
      </div>

      <div className="livros-toolbar">
        <div className="search-row livros-search-row">
          <input
            type="search"
            placeholder="Buscar por usuário, ação, entidade ou código..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar na auditoria"
          />
          <span className="search-hint" aria-live="polite">
            {resultado &&
              !resultado.error &&
              (termo ? `${total} resultado(s) para "${termo}"` : `${total} registro(s)`)}
          </span>
        </div>
        <div className="livros-filters">
          <Seletor opcoes={PERIODOS} valor={periodo} aoMudar={filtro(setPeriodo)} rotulo="Filtrar por período" />
          {periodo === 'personalizado' && (
            <>
              <input type="date" aria-label="Período — de" value={de} onChange={(e) => filtro(setDe)(e.target.value)} />
              <input
                type="date"
                aria-label="Período — até"
                value={ate}
                onChange={(e) => filtro(setAte)(e.target.value)}
              />
            </>
          )}
          <Seletor opcoes={usuarios} valor={usuario} aoMudar={filtro(setUsuario)} rotulo="Filtrar por usuário" />
          <Seletor opcoes={ACOES} valor={acao} aoMudar={filtro(setAcao)} rotulo="Filtrar por ação" />
          <Seletor opcoes={ENTIDADES} valor={entidade} aoMudar={filtro(setEntidade)} rotulo="Filtrar por entidade" />
        </div>
      </div>

      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Data/Hora</th>
              <th scope="col">Usuário</th>
              <th scope="col">Ação</th>
              <th scope="col">Entidade</th>
              <th scope="col">Código</th>
            </tr>
          </thead>
          <tbody>
            {!resultado ? (
              <LinhasCarregando colunas={5} />
            ) : resultado.error ? (
              <tr>
                <td colSpan={5} className="empty-state">
                  Erro: {resultado.error.message}
                </td>
              </tr>
            ) : !linhas.length ? (
              <tr>
                <td colSpan={5} className="empty-state">
                  Nenhum registro de auditoria encontrado.
                </td>
              </tr>
            ) : (
              linhas.map((r) => (
                <tr
                  key={r.id}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => setAberto(r)}
                  onKeyDown={(e) => e.key === 'Enter' && setAberto(r)}
                >
                  <td data-label="Data/Hora">
                    {r.criado_em ? `${fmtData(r.criado_em)} ${fmtHora(r.criado_em)}` : '—'}
                  </td>
                  <td data-label="Usuário">{(r.usuario_email || '').split('@')[0] || '—'}</td>
                  <td data-label="Ação">
                    <Destaque texto={ACAO_PT[r.acao] || r.acao} termo={termo} />
                  </td>
                  <td data-label="Entidade">{(r.entidade && ENTIDADE_PT[r.entidade]) || r.entidade || '—'}</td>
                  <td data-label="Código" title={r.registro_id || ''}>
                    {r.registro_id ? r.registro_id.slice(0, 8) : '—'}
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
              document.getElementById('auditoria')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>

      {aberto && (
        <Modal titulo="Detalhes da Ação" aoFechar={() => setAberto(null)}>
          <div className="detalhe-grid">
            <div className="detalhe-item">
              <span className="detalhe-label">Usuário</span>
              <span className="detalhe-valor">{aberto.usuario_email || '—'}</span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Data</span>
              <span className="detalhe-valor">
                {aberto.criado_em ? `${fmtData(aberto.criado_em)} às ${fmtHora(aberto.criado_em)}` : '—'}
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Entidade</span>
              <span className="detalhe-valor">
                {(aberto.entidade && ENTIDADE_PT[aberto.entidade]) || aberto.entidade || '—'}
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Código</span>
              <span className="detalhe-valor">{aberto.registro_id || '—'}</span>
            </div>
          </div>
          <div>
            {Array.isArray(alteracoes) && alteracoes.length ? (
              <>
                <h4 className="livro-detalhe-subtitulo">O que mudou</h4>
                <div className="auditoria-alteracoes">
                  {alteracoes.map((a, i) => (
                    <div className="auditoria-alteracao-item" key={i}>
                      <span className="auditoria-alteracao-campo">{a.campo}</span>
                      <span className="auditoria-alteracao-de">{a.de ?? '—'}</span>
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className="auditoria-alteracao-seta"
                      >
                        <line x1="5" y1="12" x2="19" y2="12" />
                        <polyline points="12 5 19 12 12 19" />
                      </svg>
                      <span className="auditoria-alteracao-para">{a.para ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : aberto.detalhe && Object.keys(aberto.detalhe).length ? (
              // Ações sem antes/depois estruturado mostram o que foi registrado, campo a campo.
              <>
                <h4 className="livro-detalhe-subtitulo">Detalhes registrados</h4>
                <div className="detalhe-grid">
                  {Object.entries(aberto.detalhe).map(([k, v]) => (
                    <div className="detalhe-item" key={k}>
                      <span className="detalhe-label">{k}</span>
                      <span className="detalhe-valor">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="leitor-timeline-vazia">Nenhum detalhe adicional registrado para esta ação.</p>
            )}
          </div>
          <div className="modal-actions">
            <button className="btn btn-danger btn-sm" onClick={() => setAberto(null)}>
              Fechar
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
