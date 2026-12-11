import { useCallback, useEffect, useState } from 'react';
import { lerPagina, PAGE_SIZE, podeEscrever, type Pagina } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { fmtData } from '../../lib/formato';
import { Destaque } from '../../componentes/Destaque';
import { LinhasCarregando } from '../../componentes/LinhasCarregando';
import { Paginacao } from '../../componentes/Paginacao';
import { Seletor, type Opcao } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import { NovoEmprestimo } from './NovoEmprestimo';
import type { NovoInicial } from './tipos';

type Linha = {
  emprestimo_id: string;
  usuario_id: string;
  usuario_nome: string | null;
  livro_id: string;
  livro_titulo: string | null;
  exemplar_id: string;
  codigo_patrimonial: string | null;
  data_retirada: string;
  data_prevista: string;
  data_devolucao: string | null;
  situacao: 'Devolvido' | 'Atrasado' | 'Ativo';
  dias_atraso: number | null;
  dias_restantes: number | null;
};

const STATUS: Opcao[] = [
  { valor: '', rotulo: 'Todos os status' },
  { valor: 'Ativo', rotulo: 'Em andamento' },
  { valor: 'Atrasado', rotulo: 'Atrasado' },
  { valor: 'Devolvido', rotulo: 'Devolvido' },
];
const VENCIMENTOS: Opcao[] = [
  { valor: '', rotulo: 'Todos os vencimentos' },
  { valor: 'hoje', rotulo: 'Vence hoje' },
  { valor: 'semana', rotulo: 'Vence esta semana' },
  { valor: 'atrasados', rotulo: 'Atrasados' },
];

// Três estados fixos na coluna Situação; "vence hoje/amanhã" fica só na coluna Detalhe.
function badge(e: Linha) {
  if (e.situacao === 'Devolvido') return { texto: 'Devolvido', classe: 'success' };
  if (e.situacao === 'Atrasado') return { texto: 'Atrasado', classe: 'danger' };
  return { texto: 'Em andamento', classe: 'info' };
}
function detalhe(e: Linha) {
  if (e.situacao === 'Devolvido') return e.data_devolucao ? `Devolvido em ${fmtData(e.data_devolucao)}` : '';
  if (e.situacao === 'Atrasado') {
    const n = e.dias_atraso || 0;
    return `${n} dia${n === 1 ? '' : 's'} em atraso`;
  }
  if (e.dias_restantes === 0) return 'Vence hoje';
  if (e.dias_restantes === 1) return 'Vence amanhã';
  if (e.dias_restantes != null) return `Vence em ${e.dias_restantes} dias`;
  return '';
}

export function Emprestimos({ novo }: { novo?: NovoInicial }) {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [status, setStatus] = useState('');
  const [leitor, setLeitor] = useState('');
  const [livro, setLivro] = useState('');
  const [vencimento, setVencimento] = useState('');
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Linha> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [leitores, setLeitores] = useState<Opcao[]>([]);
  const [livros, setLivros] = useState<Opcao[]>([]);
  const [modalNovo, setModalNovo] = useState<NovoInicial | null>(novo ?? null);
  const [menu, setMenu] = useState<string | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();

  const carregarListas = useCallback(() => {
    apiQuery<{ usuario_id: string; nome: string }[]>('usuariosAtivosBasico').then(({ data }) =>
      setLeitores((data ?? []).map((u) => ({ valor: u.usuario_id, rotulo: u.nome }))),
    );
    apiQuery<{ livro_id: string; titulo: string }[]>('livrosBasico').then(({ data }) =>
      setLivros((data ?? []).map((l) => ({ valor: l.livro_id, rotulo: l.titulo }))),
    );
  }, []);
  useEffect(carregarListas, [carregarListas]);

  // Devolução feita pelo modal global (aberto daqui ou de outra tela) recarrega a lista.
  useEvento(
    'lume:emprestimos-mudaram',
    useCallback(() => {
      setPagina(1);
      setRecarga((n) => n + 1);
    }, []),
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
    lerPagina<Linha>('emprestimosPagina', {
      page: pagina,
      pageSize: PAGE_SIZE,
      q: termo,
      status,
      usuario_id: leitor,
      livro_id: livro,
      vencimento,
    }).then((r) => atual && (setResultado(r), setCarregando(false)));
    return () => {
      atual = false;
    };
  }, [termo, pagina, status, leitor, livro, vencimento, recarga]);

  // Fecha o menu ⋮ com clique fora dele.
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
  const linhas = resultado?.data ?? [];
  const total = Number(resultado?.count) || 0;
  const escreve = podeEscrever();
  const pare = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Empréstimos</h2>
          <p className="page-subtitle">Gerencie todos os empréstimos da biblioteca.</p>
        </div>
        {escreve && (
          <button className="btn btn-primary" onClick={() => setModalNovo({})}>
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
            Novo Empréstimo
          </button>
        )}
      </div>
      {alerta}

      <div className="livros-toolbar">
        <div className="search-row livros-search-row">
          <input
            type="search"
            placeholder="Buscar por leitor, livro ou código do exemplar..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar empréstimo"
          />
          <span className="search-hint" aria-live="polite">
            {resultado &&
              !resultado.error &&
              (termo ? `${total} resultado(s) para "${termo}"` : `${total} registro(s)`)}
          </span>
        </div>
        <div className="livros-filters">
          <Seletor opcoes={STATUS} valor={status} aoMudar={filtro(setStatus)} rotulo="Filtrar por status" />
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Todos os leitores' }, ...leitores]}
            valor={leitor}
            aoMudar={filtro(setLeitor)}
            rotulo="Filtrar por leitor"
          />
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Todos os livros' }, ...livros]}
            valor={livro}
            aoMudar={filtro(setLivro)}
            rotulo="Filtrar por livro"
          />
          <Seletor
            opcoes={VENCIMENTOS}
            valor={vencimento}
            aoMudar={filtro(setVencimento)}
            rotulo="Filtrar por vencimento"
          />
        </div>
      </div>

      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Leitor</th>
              <th scope="col">Livro / Exemplar</th>
              <th scope="col">Retirada</th>
              <th scope="col">Prazo</th>
              <th scope="col">Situação</th>
              <th scope="col">Detalhe</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {!resultado ? (
              <LinhasCarregando colunas={7} />
            ) : resultado.error ? (
              <tr>
                <td colSpan={7} className="empty-state">
                  Erro: {resultado.error.message}
                </td>
              </tr>
            ) : !linhas.length ? (
              <tr>
                <td colSpan={7}>
                  <div className="livros-empty-inner">
                    <p>Nenhum empréstimo encontrado.</p>
                    <small>Os empréstimos registrados aparecerão aqui.</small>
                  </div>
                </td>
              </tr>
            ) : (
              linhas.map((e) => {
                const b = badge(e);
                const d = detalhe(e);
                return (
                  <tr
                    key={e.emprestimo_id}
                    className="clickable-row"
                    tabIndex={0}
                    onClick={() => abrirDetalhesEmprestimo(e.emprestimo_id)}
                    onKeyDown={(ev) =>
                      ev.target === ev.currentTarget && ev.key === 'Enter' && abrirDetalhesEmprestimo(e.emprestimo_id)
                    }
                  >
                    {/* Leitor, livro e exemplar abrem o detalhe de cada um; a linha abre o do empréstimo. */}
                    <td data-label="Leitor">
                      <button
                        type="button"
                        className="btn-link"
                        onClick={(ev) => {
                          pare(ev);
                          abrirDetalhesLeitor(e.usuario_id);
                        }}
                      >
                        <Destaque texto={e.usuario_nome} termo={termo} />
                      </button>
                    </td>
                    <td data-label="Livro / Exemplar">
                      <button
                        type="button"
                        className="btn-link emprestimo-livro-titulo"
                        onClick={(ev) => {
                          pare(ev);
                          abrirDetalhesLivro(e.livro_id);
                        }}
                      >
                        <Destaque texto={e.livro_titulo} termo={termo} />
                      </button>
                      <br />
                      <button
                        type="button"
                        className="btn-link emprestimo-exemplar-codigo"
                        onClick={(ev) => {
                          pare(ev);
                          abrirDetalheExemplar(e.exemplar_id);
                        }}
                      >
                        <Destaque texto={e.codigo_patrimonial} termo={termo} />
                      </button>
                    </td>
                    <td data-label="Retirada">{fmtData(e.data_retirada)}</td>
                    <td data-label="Prazo">{fmtData(e.data_prevista)}</td>
                    <td data-label="Situação">
                      <span className={`badge badge-${b.classe}`}>{b.texto}</span>
                    </td>
                    <td data-label="Detalhe">{d ? <span className="dias-info">{d}</span> : '—'}</td>
                    <td className="td-actions" onClick={pare}>
                      <div className="action-menu-wrap">
                        <button
                          className="btn-icon"
                          title="Ações"
                          aria-haspopup="true"
                          aria-expanded={menu === e.emprestimo_id}
                          aria-label="Ações"
                          onClick={() => setMenu(menu === e.emprestimo_id ? null : e.emprestimo_id)}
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
                        <div className={'action-menu' + (menu === e.emprestimo_id ? ' open' : '')} role="menu">
                          <button
                            role="menuitem"
                            onClick={() => {
                              setMenu(null);
                              abrirDetalhesEmprestimo(e.emprestimo_id);
                            }}
                          >
                            Ver detalhes
                          </button>
                          {escreve && !e.data_devolucao && (
                            <button
                              role="menuitem"
                              className="action-menu-item--success"
                              onClick={() => {
                                setMenu(null);
                                abrirDevolucaoEmprestimo(e.emprestimo_id);
                              }}
                            >
                              Devolver
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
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
              document.getElementById('emprestimos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>

      {modalNovo && (
        <NovoEmprestimo
          inicial={modalNovo}
          leitores={leitores}
          livros={livros}
          aoFechar={() => setModalNovo(null)}
          aoCriar={(msg) => {
            setModalNovo(null);
            mostrarAlerta(msg, true);
            setPagina(1);
            setRecarga((n) => n + 1);
            carregarListas();
          }}
        />
      )}
    </>
  );
}
