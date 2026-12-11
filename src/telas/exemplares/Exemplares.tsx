import { useCallback, useEffect, useState } from 'react';
import { lerPagina, PAGE_SIZE, podeEscrever, type Pagina } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { fmtData } from '../../lib/formato';
import { Destaque } from '../../componentes/Destaque';
import { LinhasCarregando } from '../../componentes/LinhasCarregando';
import { Paginacao } from '../../componentes/Paginacao';
import { Seletor, type Opcao } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import { NovoExemplar } from './NovoExemplar';

type Linha = {
  exemplar_id: string;
  codigo_patrimonial: string;
  livro_id: string | null;
  titulo: string | null;
  status: 'Disponivel' | 'Emprestado' | 'Manutencao' | 'Baixado';
  usuario_nome: string | null;
  data_prevista: string | null;
  atrasado: boolean | null;
  dias_atraso: number | null;
  motivo_baixa: string | null;
  updated_at: string | null;
};

export const STATUS_PT = {
  Disponivel: 'Disponível',
  Emprestado: 'Emprestado',
  Manutencao: 'Manutenção',
  Baixado: 'Baixado',
};
const BADGE = { Disponivel: 'success', Emprestado: 'warning', Manutencao: 'neutro', Baixado: 'danger' };
const STATUS: Opcao[] = [
  { valor: '', rotulo: 'Todos os status' },
  ...Object.entries(STATUS_PT).map(([valor, rotulo]) => ({ valor, rotulo })),
];

// Coluna Detalhe: o que está acontecendo com a cópia agora (até duas linhas).
function detalhe(e: Linha): string[] {
  const data = e.updated_at ? fmtData(e.updated_at.split('T')[0]) : null;
  if (e.status === 'Baixado') {
    const l = [data && `Baixado em ${data}`, e.motivo_baixa && `Motivo: ${e.motivo_baixa}`].filter(Boolean) as string[];
    return l.length ? l : ['Baixado'];
  }
  if (e.status === 'Manutencao') return [data ? `Em manutenção desde ${data}` : 'Em manutenção'];
  if (e.status === 'Emprestado') {
    const nome = e.usuario_nome || 'Leitor';
    if (e.atrasado && e.dias_atraso) return [nome, `${e.dias_atraso} dia${e.dias_atraso === 1 ? '' : 's'} de atraso`];
    return e.data_prevista ? [nome, `devolução ${fmtData(e.data_prevista)}`] : [nome];
  }
  return ['Disponível para empréstimo'];
}

export function Exemplares() {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [status, setStatus] = useState('');
  const [livro, setLivro] = useState('');
  const [leitor, setLeitor] = useState('');
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Linha> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [livros, setLivros] = useState<Opcao[]>([]);
  const [leitores, setLeitores] = useState<Opcao[]>([]);
  const [modalNovo, setModalNovo] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();

  const carregarListas = useCallback(() => {
    apiQuery<{ livro_id: string; titulo: string }[]>('livrosBasico').then(({ data }) =>
      setLivros((data ?? []).map((l) => ({ valor: l.livro_id, rotulo: l.titulo }))),
    );
    // Só quem está com algum exemplar agora ("quais livros a Carla está com").
    apiQuery<{ usuario_id: string; nome: string }[]>('exemplarLeitoresComEmprestimo').then(({ data }) =>
      setLeitores((data ?? []).map((u) => ({ valor: u.usuario_id, rotulo: u.nome }))),
    );
  }, []);
  useEffect(carregarListas, [carregarListas]);

  // Alterar status / excluir ainda são do front antigo (compartilhados com Livros) e avisam por evento.
  useEvento(
    'lume:exemplares-mudaram',
    useCallback(() => {
      setRecarga((n) => n + 1);
      carregarListas();
    }, [carregarListas]),
  );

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
    lerPagina<Linha>('exemplaresPagina', {
      page: pagina,
      pageSize: PAGE_SIZE,
      q: termo,
      status,
      livro_id: livro,
      usuario_id: leitor,
    }).then((r) => atual && (setResultado(r), setCarregando(false)));
    return () => {
      atual = false;
    };
  }, [termo, pagina, status, livro, leitor, recarga]);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => !(e.target as Element).closest('.action-menu-wrap') && setMenu(null);
    document.addEventListener('click', fora);
    return () => document.removeEventListener('click', fora);
  }, [menu]);

  const filtro = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPagina(1);
  };
  const acao = (fn: () => void) => () => {
    setMenu(null);
    fn();
  };
  const linhas = resultado?.data ?? [];
  const total = Number(resultado?.count) || 0;
  const escreve = podeEscrever();

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Exemplares</h2>
          <p className="page-subtitle">Gerencie as cópias físicas do acervo.</p>
        </div>
        {escreve && (
          <button className="btn btn-primary" onClick={() => setModalNovo(true)}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="icon-16"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Novo Exemplar
          </button>
        )}
      </div>
      {alerta}
      {/* Mensagens de excluir/abrir detalhe, escritas pelo front antigo (public/js/ui/exemplares.js). */}
      <div id="exemplarAlert" aria-live="polite" />

      <div className="livros-toolbar">
        <div className="search-row livros-search-row">
          <input
            type="search"
            placeholder="Buscar por código, livro ou leitor..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar exemplar"
          />
          <span className="search-hint" aria-live="polite">
            {resultado &&
              !resultado.error &&
              (termo ? `${total} resultado(s) para "${termo}"` : `${total} exemplar(es) cadastrado(s)`)}
          </span>
        </div>
        <div className="livros-filters">
          <Seletor opcoes={STATUS} valor={status} aoMudar={filtro(setStatus)} rotulo="Filtrar por status" />
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Todos os livros' }, ...livros]}
            valor={livro}
            aoMudar={filtro(setLivro)}
            rotulo="Filtrar por livro"
          />
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Todos os leitores' }, ...leitores]}
            valor={leitor}
            aoMudar={filtro(setLeitor)}
            rotulo="Filtrar por leitor"
          />
        </div>
      </div>

      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">Livro</th>
              <th scope="col">Situação</th>
              <th scope="col">Detalhe</th>
              <th scope="col">Ações</th>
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
                  Nenhum exemplar encontrado.
                </td>
              </tr>
            ) : (
              linhas.map((e) => (
                <tr
                  key={e.exemplar_id}
                  className="livro-row"
                  tabIndex={0}
                  onClick={() => abrirDetalheExemplar(e.exemplar_id)}
                  onKeyDown={(ev) =>
                    ev.target === ev.currentTarget && ev.key === 'Enter' && abrirDetalheExemplar(e.exemplar_id)
                  }
                >
                  <td data-label="Código">
                    <span className="exemplar-codigo-destaque codigo-patrimonial">
                      <Destaque texto={e.codigo_patrimonial} termo={termo} />
                    </span>
                  </td>
                  <td data-label="Livro">
                    {e.livro_id ? (
                      <button
                        type="button"
                        className="btn-link"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          abrirDetalhesLivro(e.livro_id!);
                        }}
                      >
                        <Destaque texto={e.titulo || 'N/A'} termo={termo} />
                      </button>
                    ) : (
                      <Destaque texto={e.titulo || 'N/A'} termo={termo} />
                    )}
                  </td>
                  <td data-label="Situação">
                    <span className={`badge badge-${BADGE[e.status] || 'info'}`}>
                      {STATUS_PT[e.status] || e.status}
                    </span>
                  </td>
                  <td data-label="Detalhe">
                    <span className="dias-info">
                      {detalhe(e).map((l, i) => (
                        <span key={i}>
                          {i > 0 && <br />}
                          {l}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="td-actions" onClick={(ev) => ev.stopPropagation()}>
                    {escreve ? (
                      <div className="action-menu-wrap">
                        <button
                          className="btn-icon"
                          title="Ações"
                          aria-haspopup="true"
                          aria-expanded={menu === e.exemplar_id}
                          aria-label="Ações"
                          onClick={() => setMenu(menu === e.exemplar_id ? null : e.exemplar_id)}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            <circle cx="12" cy="5" r="1" />
                            <circle cx="12" cy="12" r="1" />
                            <circle cx="12" cy="19" r="1" />
                          </svg>
                        </button>
                        <div className={'action-menu' + (menu === e.exemplar_id ? ' open' : '')} role="menu">
                          <button role="menuitem" onClick={acao(() => abrirDetalheExemplar(e.exemplar_id))}>
                            Ver detalhes
                          </button>
                          <div className="action-menu-divider" />
                          {e.status === 'Emprestado' ? (
                            <button
                              role="menuitem"
                              disabled
                              title="Registre a devolução antes de alterar o status ou excluir"
                            >
                              Excluir
                            </button>
                          ) : (
                            <>
                              <button
                                role="menuitem"
                                onClick={acao(() =>
                                  abrirAlterarStatusExemplar(e.exemplar_id, e.codigo_patrimonial, e.status, () =>
                                    setRecarga((n) => n + 1),
                                  ),
                                )}
                              >
                                Alterar status
                              </button>
                              <div className="action-menu-divider" />
                              <button
                                role="menuitem"
                                className="action-menu-item--danger"
                                onClick={acao(() => deleteExemplar(e.exemplar_id))}
                              >
                                Excluir
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ) : (
                      '—'
                    )}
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
              document.getElementById('exemplares')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>

      {modalNovo && (
        <NovoExemplar
          livros={livros}
          aoFechar={() => setModalNovo(false)}
          aoCriar={(msg) => {
            setModalNovo(false);
            mostrarAlerta(msg, true);
            setPagina(1);
            setRecarga((n) => n + 1);
          }}
        />
      )}
    </>
  );
}
