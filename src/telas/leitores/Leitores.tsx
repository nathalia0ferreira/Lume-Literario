import { useCallback, useEffect, useState } from 'react';
import { escrever, lerPagina, PAGE_SIZE, podeEscrever, type Pagina } from '../../lib/api';
import { useEvento } from '../../lib/eventos';
import { fmtCPF, fmtTelefone } from '../../lib/formato';
import { Destaque } from '../../componentes/Destaque';
import { LinhasCarregando } from '../../componentes/LinhasCarregando';
import { Modal } from '../../componentes/Modal';
import { Paginacao } from '../../componentes/Paginacao';
import { Seletor, type Opcao } from '../../componentes/Seletor';
import { useAlerta } from '../../componentes/useAlerta';
import { FormLeitor } from './FormLeitor';

type Linha = { usuario_id: string; nome: string; email: string; telefone: string | null; cpf: string; ativo: boolean };
type Stats = { total: number; ativos: number; comEmprestimosAtivos: number; comMultasPendentes: number };

const STATUS: Opcao[] = [
  { valor: '', rotulo: 'Todos os status' },
  { valor: 'ativo', rotulo: 'Ativos' },
  { valor: 'inativo', rotulo: 'Inativos' },
];
const ORDEM: Opcao[] = [
  { valor: 'nome', rotulo: 'Nome A–Z' },
  { valor: 'recentes', rotulo: 'Mais recentes' },
];

export function Leitores() {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [status, setStatus] = useState('');
  const [ordem, setOrdem] = useState('nome');
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina<Linha> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [form, setForm] = useState(false);
  const [desativar, setDesativar] = useState<Linha | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();

  useEffect(() => {
    apiQuery<Stats>('usuariosStats').then(({ data }) => data && setStats(data));
  }, [recarga]);

  // Edição pela Central do Leitor (camada global) também recarrega.
  useEvento(
    'lume:leitores-mudaram',
    useCallback(() => setRecarga((n) => n + 1), []),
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
    lerPagina<Linha>('usuariosPagina', { page: pagina, pageSize: PAGE_SIZE, q: termo, status, sort: ordem }).then(
      (r) => {
        if (!atual) return;
        setResultado(r);
        setCarregando(false);
      },
    );
    return () => {
      atual = false;
    };
  }, [termo, pagina, status, ordem, recarga]);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => !(e.target as Element).closest('.action-menu-wrap') && setMenu(null);
    document.addEventListener('click', fora);
    return () => document.removeEventListener('click', fora);
  }, [menu]);

  async function mudarAtivo(l: Linha) {
    if (ocupado) return;
    setOcupado(true);
    const res = await escrever(l.ativo ? 'usuarioInativar' : 'usuarioReativar', { id: l.usuario_id });
    setOcupado(false);
    setDesativar(null);
    mostrarAlerta(res.message, res.ok);
    if (res.ok) setRecarga((n) => n + 1);
  }

  const filtro = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPagina(1);
  };
  const linhas = resultado?.data ?? [];
  const total = Number(resultado?.count) || 0;
  const escreve = podeEscrever();
  const kpi = (v: number | undefined) => (stats ? (v ?? '—') : '—');

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Leitores</h2>
          <p className="page-subtitle">Gerencie todos os leitores cadastrados na biblioteca.</p>
        </div>
        {escreve && (
          <button className="btn btn-primary" onClick={() => setForm(true)}>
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
            Novo Leitor
          </button>
        )}
      </div>
      {alerta}
      {/* Mensagens escritas pela Central do Leitor (front antigo). */}
      <div id="usuarioAlert" aria-live="polite" />

      <div className="usuarios-kpis">
        <div className="usuarios-kpi-card">
          <span className="usuarios-kpi-num">{kpi(stats?.total)}</span>
          <span className="usuarios-kpi-label">Leitores</span>
        </div>
        <div className="usuarios-kpi-card usuarios-kpi-verde">
          <span className="usuarios-kpi-num">{kpi(stats?.ativos)}</span>
          <span className="usuarios-kpi-label">Ativos</span>
        </div>
        <div className="usuarios-kpi-card">
          <span className="usuarios-kpi-num">{kpi(stats?.comEmprestimosAtivos)}</span>
          <span className="usuarios-kpi-label">Com empréstimos ativos</span>
        </div>
        <div className="usuarios-kpi-card usuarios-kpi-muted">
          <span className="usuarios-kpi-num">{kpi(stats?.comMultasPendentes)}</span>
          <span className="usuarios-kpi-label">Com multas pendentes</span>
        </div>
      </div>

      <div className="search-row usuarios-search-row">
        <input
          type="search"
          placeholder="Buscar por nome, CPF, email ou telefone..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar leitor"
        />
        <div className="filter-group">
          <Seletor opcoes={STATUS} valor={status} aoMudar={filtro(setStatus)} rotulo="Filtrar por status" />
          <Seletor opcoes={ORDEM} valor={ordem} aoMudar={filtro(setOrdem)} rotulo="Ordenar" />
        </div>
      </div>
      <p className="section-hint" aria-live="polite">
        {resultado &&
          !resultado.error &&
          (termo ? `${total} resultado(s) para "${termo}"` : `${total} leitor(es) encontrado(s)`)}
      </p>

      <div className={'table-wrap' + (carregando && resultado ? ' atualizando' : '')} aria-busy={carregando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Contato</th>
              <th scope="col">CPF</th>
              <th scope="col">Status</th>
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
                  <strong>Nenhum leitor encontrado.</strong>
                  <br />
                  <span className="text-sm">Tente ajustar os filtros ou cadastre um novo leitor.</span>
                </td>
              </tr>
            ) : (
              linhas.map((u) => (
                <tr
                  key={u.usuario_id}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => abrirDetalhesLeitor(u.usuario_id)}
                  onKeyDown={(ev) =>
                    ev.target === ev.currentTarget && ev.key === 'Enter' && abrirDetalhesLeitor(u.usuario_id)
                  }
                >
                  <td data-label="Nome">
                    <strong>
                      <Destaque texto={u.nome} termo={termo} />
                    </strong>
                  </td>
                  <td data-label="Contato">
                    <div className="contact-cell">
                      <span>{u.email}</span>
                      <span>{fmtTelefone(u.telefone)}</span>
                    </div>
                  </td>
                  <td data-label="CPF">{fmtCPF(u.cpf)}</td>
                  <td data-label="Status">
                    <span className={`badge badge-${u.ativo ? 'success' : 'danger'}`}>
                      {u.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="td-actions" data-label="Ações" onClick={(ev) => ev.stopPropagation()}>
                    {escreve ? (
                      <div className="action-menu-wrap">
                        <button
                          className="btn-icon"
                          title="Mais ações"
                          aria-haspopup="true"
                          aria-expanded={menu === u.usuario_id}
                          aria-label="Mais ações"
                          onClick={() => setMenu(menu === u.usuario_id ? null : u.usuario_id)}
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
                        <div className={'action-menu' + (menu === u.usuario_id ? ' open' : '')} role="menu">
                          {u.ativo ? (
                            <button
                              role="menuitem"
                              className="action-menu-item--danger"
                              onClick={() => {
                                setMenu(null);
                                setDesativar(u);
                              }}
                            >
                              Desativar
                            </button>
                          ) : (
                            <button
                              role="menuitem"
                              className="action-menu-item--success"
                              onClick={() => {
                                setMenu(null);
                                mudarAtivo(u);
                              }}
                            >
                              Reativar
                            </button>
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
              document.getElementById('usuarios')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
      </div>

      {form && (
        <FormLeitor
          aoFechar={() => setForm(false)}
          aoSalvar={(msg) => {
            setForm(false);
            mostrarAlerta(msg, true);
            setPagina(1);
          }}
        />
      )}
      {desativar && (
        <Modal titulo="Desativar leitor" aoFechar={() => setDesativar(null)} classe="modal-confirm">
          <p>
            Desativar <strong>{desativar.nome}</strong>? O histórico será preservado e o leitor pode ser reativado
            depois.
          </p>
          <div className="modal-actions">
            <button className="btn btn-outline btn-sm" onClick={() => setDesativar(null)}>
              Cancelar
            </button>
            <button className="btn btn-danger btn-sm" onClick={() => mudarAtivo(desativar)} disabled={ocupado}>
              Desativar
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
