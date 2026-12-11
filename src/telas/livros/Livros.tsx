import { useCallback, useEffect, useState } from 'react';
import { escrever, lerPagina, PAGE_SIZE, podeEscrever, type Pagina } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { Destaque } from '../../componentes/Destaque';
import { LinhasCarregando } from '../../componentes/LinhasCarregando';
import { Modal } from '../../componentes/Modal';
import { Paginacao } from '../../componentes/Paginacao';
import { Seletor, type Opcao } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import { FormLivro } from './FormLivro';

type Linha = {
  livro_id: string;
  titulo: string;
  autores: string | null;
  categoria_id: string | null;
  nome_categoria: string | null;
  editora_id: string | null;
  nome_editora: string | null;
  total_ex: number | null;
  disp: number | null;
  reservas_ativas: number | null;
};

const DISPONIBILIDADE: Opcao[] = [
  { valor: '', rotulo: 'Disponibilidade' },
  { valor: 'disponiveis', rotulo: 'Com exemplares disponíveis' },
  { valor: 'sem_exemplares', rotulo: 'Sem exemplares' },
];

// Um formato só ("X/Y"); a cor diz o estado.
function Disponibilidade({ disp, total }: { disp: number; total: number }) {
  if (!total)
    return (
      <span className="badge badge-neutro" title="Sem exemplares cadastrados">
        0/0
      </span>
    );
  const classe = disp === 0 ? 'danger' : disp === total ? 'success' : 'warning';
  const titulo =
    disp === 0
      ? 'Indisponível'
      : disp === total
        ? 'Todos os exemplares disponíveis'
        : `${disp} de ${total} exemplares disponíveis`;
  return (
    <span className={`badge badge-${classe}`} title={titulo}>
      {disp}/{total}
    </span>
  );
}

export function Livros() {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [categoria, setCategoria] = useState('');
  const [editora, setEditora] = useState('');
  const [disponibilidade, setDisponibilidade] = useState('');
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Linha> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [categorias, setCategorias] = useState<Opcao[]>([]);
  const [editoras, setEditoras] = useState<Opcao[]>([]);
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [excluir, setExcluir] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();

  const carregarFiltros = useCallback(() => {
    type L = Record<string, string>[];
    apiQuery<L>('catalogoCategorias').then(({ data }) =>
      setCategorias((data ?? []).map((c) => ({ valor: String(c.categoria_id), rotulo: c.nome_categoria }))),
    );
    apiQuery<L>('catalogoEditoras').then(({ data }) =>
      setEditoras((data ?? []).map((e) => ({ valor: String(e.editora_id), rotulo: e.nome_editora }))),
    );
  }, []);
  useEffect(carregarFiltros, [carregarFiltros]);

  // Cadastro/edição (também pelo Detalhe do Livro) e mudanças de exemplares recarregam a lista.
  useEvento(
    'lume:livros-mudaram',
    useCallback(() => {
      setRecarga((n) => n + 1);
      carregarFiltros();
    }, [carregarFiltros]),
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
    lerPagina<Linha>('livrosPagina', { page: pagina, pageSize: PAGE_SIZE, q: termo }).then((r) => {
      if (!atual) return;
      setResultado(r);
      setCarregando(false);
    });
    return () => {
      atual = false;
    };
  }, [termo, pagina, recarga]);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => !(e.target as Element).closest('.action-menu-wrap') && setMenu(null);
    document.addEventListener('click', fora);
    return () => document.removeEventListener('click', fora);
  }, [menu]);

  // shortcut: os filtros valem só para a página carregada (como no front antigo); mover para livrosPagina no servidor.
  const linhas = (resultado?.data ?? []).filter(
    (l) =>
      (!categoria || String(l.categoria_id) === categoria) &&
      (!editora || String(l.editora_id) === editora) &&
      (disponibilidade !== 'disponiveis' || (l.disp || 0) > 0) &&
      (disponibilidade !== 'sem_exemplares' || (l.total_ex || 0) === 0),
  );
  const temFiltros = termo || categoria || editora || disponibilidade;
  const total = Number(resultado?.count) || 0;
  const escreve = podeEscrever();
  const acao = (fn: () => void) => () => {
    setMenu(null);
    fn();
  };

  async function confirmarExclusao() {
    if (!excluir || ocupado) return;
    setOcupado(true);
    const res = await escrever('livroExcluir', { id: excluir });
    setOcupado(false);
    setExcluir(null);
    mostrarAlerta(res.message, res.ok);
    if (res.ok) {
      setPagina(1);
      setRecarga((n) => n + 1);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Livros</h2>
          <p className="page-subtitle">Gerencie o acervo bibliográfico da biblioteca.</p>
        </div>
        {escreve && (
          <button className="btn btn-primary" onClick={() => setForm({})}>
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
            Novo Livro
          </button>
        )}
      </div>
      {alerta}
      {/* Mensagens escritas pelo front antigo (Detalhe do Livro / exemplares). */}
      <div id="livroAlert" aria-live="polite" />

      <div className="livros-toolbar">
        <div className="search-row livros-search-row">
          <input
            type="search"
            placeholder="Buscar por título, autor, ISBN ou editora..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar livro"
          />
        </div>
        <div className="livros-filters">
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Categoria' }, ...categorias]}
            valor={categoria}
            aoMudar={setCategoria}
            rotulo="Filtrar por categoria"
          />
          <Seletor
            opcoes={[{ valor: '', rotulo: 'Editora' }, ...editoras]}
            valor={editora}
            aoMudar={setEditora}
            rotulo="Filtrar por editora"
          />
          <Seletor
            opcoes={DISPONIBILIDADE}
            valor={disponibilidade}
            aoMudar={setDisponibilidade}
            rotulo="Filtrar por disponibilidade"
          />
        </div>
      </div>

      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Livro</th>
              <th scope="col">Categoria</th>
              <th scope="col">Editora</th>
              <th scope="col">Disponibilidade</th>
              <th scope="col">Reservas</th>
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
                <td colSpan={6}>
                  <div className="livros-empty-inner">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    </svg>
                    <p>{temFiltros ? 'Nenhum livro encontrado.' : 'Nenhum livro cadastrado.'}</p>
                    <small>
                      {temFiltros ? (
                        'Tente outros termos ou remova os filtros.'
                      ) : (
                        <>
                          Clique em <strong>Novo Livro</strong> para adicionar o primeiro livro ao acervo.
                        </>
                      )}
                    </small>
                  </div>
                </td>
              </tr>
            ) : (
              linhas.map((l) => {
                const reservas = l.reservas_ativas || 0;
                return (
                  <tr
                    key={l.livro_id}
                    className="livro-row"
                    tabIndex={0}
                    onClick={() => abrirDetalhesLivro(l.livro_id)}
                    onKeyDown={(ev) =>
                      ev.target === ev.currentTarget && ev.key === 'Enter' && abrirDetalhesLivro(l.livro_id)
                    }
                  >
                    <td data-label="Livro">
                      <span className="livro-titulo-cell">
                        <Destaque texto={l.titulo} termo={termo} />
                      </span>
                      <br />
                      <span className="livro-autor-cell">
                        <Destaque texto={l.autores || ''} termo={termo} />
                      </span>
                    </td>
                    <td data-label="Categoria">
                      {l.nome_categoria ? <span className="chip chip-categoria">{l.nome_categoria}</span> : '—'}
                    </td>
                    <td data-label="Editora">
                      <span className="livro-editora-cell">{l.nome_editora || '—'}</span>
                    </td>
                    <td data-label="Disponibilidade">
                      <Disponibilidade disp={l.disp || 0} total={l.total_ex || 0} />
                    </td>
                    <td data-label="Reservas">
                      {reservas ? (
                        <span
                          className="badge-reserva-count"
                          title={`${reservas} reserva${reservas === 1 ? '' : 's'} ativa${reservas === 1 ? '' : 's'}`}
                        >
                          {reservas}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="td-actions" onClick={(ev) => ev.stopPropagation()}>
                      {escreve ? (
                        <div className="action-menu-wrap">
                          <button
                            className="btn-icon"
                            title="Ações"
                            aria-haspopup="true"
                            aria-expanded={menu === l.livro_id}
                            aria-label="Ações"
                            onClick={() => setMenu(menu === l.livro_id ? null : l.livro_id)}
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
                          <div className={'action-menu' + (menu === l.livro_id ? ' open' : '')} role="menu">
                            <button role="menuitem" onClick={acao(() => setForm({ id: l.livro_id }))}>
                              Editar
                            </button>
                            <button role="menuitem" onClick={acao(() => abrirGerenciarExemplares(l.livro_id))}>
                              Controle de Exemplares
                            </button>
                            <div className="action-menu-divider" />
                            <button
                              role="menuitem"
                              className="action-menu-item--danger"
                              onClick={acao(() => setExcluir(l.livro_id))}
                            >
                              Excluir
                            </button>
                          </div>
                        </div>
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
      <div>
        {resultado && !resultado.error && linhas.length > 0 && (
          <Paginacao
            total={total}
            pagina={pagina}
            irPara={(p) => {
              setPagina(p);
              document.getElementById('livros')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>

      {form && (
        <FormLivro
          id={form.id}
          aoFechar={() => setForm(null)}
          aoSalvar={(msg) => {
            setForm(null);
            mostrarAlerta(msg, true);
          }}
        />
      )}
      {excluir && (
        <Modal titulo="Confirmar Exclusão" aoFechar={() => setExcluir(null)} classe="modal-confirm">
          <p>
            Tem certeza que deseja excluir este livro? Esta ação <strong>não pode ser desfeita</strong> e removerá todos
            os dados associados.
          </p>
          <div className="modal-actions">
            <button className="btn btn-danger btn-sm" onClick={() => setExcluir(null)}>
              Cancelar
            </button>
            <button className="btn btn-primary btn-sm" onClick={confirmarExclusao} disabled={ocupado}>
              Excluir permanentemente
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
