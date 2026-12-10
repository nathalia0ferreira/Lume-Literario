import { useEffect, useRef, useState } from 'react';
import { escrever, podeEscrever } from '../lib/api';
import { fmtData } from '../lib/formato';
import { Modal } from '../componentes/Modal';
import { Seletor, type Opcao } from '../componentes/Seletor';
import { useAlerta } from '../componentes/useAlerta';

type Papel = 'admin' | 'bibliotecario' | 'consulta';
type Filtro = Papel | 'pendente' | null;
type Perfil = {
  email: string;
  papel: Papel;
  user_id: string | null;
  ultimo_acesso: string | null;
  created_at: string | null;
  criado_por: string | null;
};

const PAPEL_LABEL: Record<Papel, string> = {
  admin: 'Administrador',
  bibliotecario: 'Bibliotecário',
  consulta: 'Consulta',
};
const PAPEL_DESCRICAO: Record<Papel, string> = {
  admin: 'Acesso completo ao sistema.',
  bibliotecario: 'Gerencia livros, empréstimos, reservas e multas.',
  consulta: 'Apenas visualização, sem permissão para alterar dados.',
};
const PAPEL_COR: Record<Papel, string> = { admin: 'danger', bibliotecario: 'info', consulta: 'warning' };
const PAPEIS: Opcao[] = [
  { valor: 'consulta', rotulo: 'Consulta' },
  { valor: 'bibliotecario', rotulo: 'Bibliotecário' },
  { valor: 'admin', rotulo: 'Administrador' },
];

const BadgePapel = ({ papel }: { papel: Papel }) => (
  <span className={`badge badge-${PAPEL_COR[papel] || 'info'}`}>{PAPEL_LABEL[papel] || papel}</span>
);
const BadgeStatus = ({ vinculado }: { vinculado: boolean }) =>
  vinculado ? (
    <span className="badge badge-success">Vinculado</span>
  ) : (
    <span className="badge badge-warning">Pendente</span>
  );

export function Perfis() {
  const [perfis, setPerfis] = useState<Perfil[] | null>(null);
  const [erro, setErro] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [filtro, setFiltro] = useState<Filtro>(null);
  const [email, setEmail] = useState('');
  const [papel, setPapel] = useState<Papel>('consulta');
  const [ocupado, setOcupado] = useState(false);
  const [aberto, setAberto] = useState<Perfil | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();
  const campoEmail = useRef<HTMLInputElement>(null);
  const tabela = useRef<HTMLTableElement>(null);

  useEffect(() => {
    let atual = true;
    apiQuery<Perfil[]>('perfisListar').then(({ data, error }) => {
      if (!atual) return;
      setErro(error?.message ?? '');
      setPerfis(data ?? []);
    });
    return () => {
      atual = false;
    };
  }, [recarga]);

  const lista = perfis ?? [];
  const contagem = { admin: 0, bibliotecario: 0, consulta: 0, pendente: 0 };
  for (const pf of lista) {
    if (pf.papel in contagem) contagem[pf.papel]++;
    if (!pf.user_id) contagem.pendente++;
  }
  const visiveis = filtro ? lista.filter((pf) => (filtro === 'pendente' ? !pf.user_id : pf.papel === filtro)) : lista;

  function filtrar(tipo: Filtro) {
    const novo = filtro === tipo ? null : tipo;
    setFiltro(novo);
    // A tabela fica abaixo do formulário; sem rolar, o filtro parece não fazer nada.
    if (novo) setTimeout(() => tabela.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  async function executar(acao: () => Promise<{ ok: boolean; message: string }>) {
    if (ocupado) return null;
    setOcupado(true);
    const res = await acao();
    setOcupado(false);
    mostrarAlerta(res.message, res.ok);
    return res;
  }

  async function conceder() {
    const e = email.trim();
    if (!e) return mostrarAlerta('Informe o e-mail do usuário.', false);
    const res = await executar(() => escrever('perfilDefinir', { email: e, papel }));
    if (!res?.ok) return;
    setEmail('');
    setRecarga((n) => n + 1);
  }

  // O definir faz upsert por e-mail: reenviar o formulário troca o papel do perfil existente.
  function alterarPapel(pf: Perfil) {
    setAberto(null);
    setEmail(pf.email);
    setPapel(pf.papel);
    setTimeout(() => campoEmail.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  async function copiar(e: string) {
    try {
      await navigator.clipboard.writeText(e);
      mostrarAlerta(`E-mail ${e} copiado.`, true);
    } catch {
      mostrarAlerta('Não foi possível copiar o e-mail.', false);
    }
  }

  async function remover(e: string) {
    if (!confirm(`Remover o perfil de ${e}? A conta perde o acesso ao sistema.`)) return;
    const res = await executar(() => escrever('perfilRemover', { email: e }));
    if (!res?.ok) return;
    setAberto(null);
    setRecarga((n) => n + 1);
  }

  const card = (tipo: Exclude<Filtro, null>, rotulo: string, extra = '') => (
    <button
      type="button"
      className={
        'usuarios-kpi-card usuarios-kpi-clicavel' + extra + (filtro === tipo ? ' usuarios-kpi-selecionado' : '')
      }
      aria-pressed={filtro === tipo}
      onClick={() => filtrar(tipo)}
    >
      <span className="usuarios-kpi-num">{perfis ? contagem[tipo] : '—'}</span>
      <span className="usuarios-kpi-label">{rotulo}</span>
    </button>
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Perfis e Permissões</h2>
          <p className="page-subtitle">Gerencie os acessos ao sistema.</p>
        </div>
      </div>
      {alerta}

      <div className="usuarios-kpis">
        {card('admin', 'Administradores')}
        {card('bibliotecario', 'Bibliotecários')}
        {card('consulta', 'Consulta')}
        {card('pendente', 'Convites pendentes', ' usuarios-kpi-muted')}
      </div>

      <div className="form-card">
        <h3>Conceder acesso</h3>
        <div className="form-grid">
          <div className="form-group">
            <label htmlFor="perfilEmail">E-mail do usuário *</label>
            <input
              type="email"
              id="perfilEmail"
              ref={campoEmail}
              autoComplete="off"
              placeholder="pessoa@lume.local"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <small>Se ainda não existir perfil, ele é criado; o vínculo é feito no próximo login.</small>
          </div>
          <div className="form-group">
            <label>Papel *</label>
            <Seletor opcoes={PAPEIS} valor={papel} aoMudar={(v) => setPapel(v as Papel)} rotulo="Papel" />
            <small>{PAPEL_DESCRICAO[papel]}</small>
          </div>
        </div>
        <button className="btn btn-primary" onClick={conceder} disabled={ocupado}>
          Conceder acesso
        </button>
      </div>

      <h3>Perfis Cadastrados</h3>
      <div className="table-wrap">
        <table ref={tabela}>
          <thead>
            <tr>
              <th scope="col">Email</th>
              <th scope="col">Papel</th>
              <th scope="col">Status</th>
              <th scope="col">Último acesso</th>
            </tr>
          </thead>
          <tbody>
            {!perfis ? (
              <tr>
                <td colSpan={4} className="loading">
                  Carregando...
                </td>
              </tr>
            ) : erro ? (
              <tr>
                <td colSpan={4} className="empty-state">
                  Erro: {erro}
                </td>
              </tr>
            ) : !visiveis.length ? (
              <tr>
                <td colSpan={4} className="empty-state">
                  {lista.length ? 'Nenhum perfil encontrado para este filtro.' : 'Nenhum perfil cadastrado.'}
                </td>
              </tr>
            ) : (
              visiveis.map((pf) => (
                <tr
                  key={pf.email}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => setAberto(pf)}
                  onKeyDown={(e) => e.key === 'Enter' && setAberto(pf)}
                >
                  <td data-label="Email">{pf.email || '—'}</td>
                  <td data-label="Papel">
                    <BadgePapel papel={pf.papel} />
                  </td>
                  <td data-label="Status">
                    <BadgeStatus vinculado={!!pf.user_id} />
                  </td>
                  <td data-label="Último acesso">
                    {pf.ultimo_acesso ? fmtData(pf.ultimo_acesso) : <span className="text-muted">Nunca acessou</span>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {aberto && (
        <Modal titulo="Detalhes do Perfil" aoFechar={() => setAberto(null)}>
          <div className="detalhe-grid">
            <div className="detalhe-item">
              <span className="detalhe-label">Email</span>
              <span className="detalhe-valor">{aberto.email || '—'}</span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Papel</span>
              <span className="detalhe-valor">
                <BadgePapel papel={aberto.papel} />
                {PAPEL_DESCRICAO[aberto.papel] && (
                  <>
                    <br />
                    <small>{PAPEL_DESCRICAO[aberto.papel]}</small>
                  </>
                )}
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Status</span>
              <span className="detalhe-valor">
                <BadgeStatus vinculado={!!aberto.user_id} />
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Último acesso</span>
              <span className="detalhe-valor">
                {aberto.ultimo_acesso ? fmtData(aberto.ultimo_acesso) : 'Nunca acessou'}
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Criado em</span>
              <span className="detalhe-valor">{aberto.created_at ? fmtData(aberto.created_at) : '—'}</span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Criado por</span>
              <span className="detalhe-valor">{aberto.criado_por || '—'}</span>
            </div>
          </div>
          <div className="modal-actions">
            {podeEscrever() && (
              <>
                <button className="btn btn-outline btn-sm" onClick={() => alterarPapel(aberto)}>
                  Alterar papel
                </button>
                <button className="btn btn-outline btn-sm" onClick={() => copiar(aberto.email)}>
                  Copiar e-mail
                </button>
                {!aberto.user_id && (
                  <button
                    className="btn btn-outline btn-sm"
                    disabled={ocupado}
                    onClick={() => executar(() => escrever('perfilReenviarConvite', { email: aberto.email }))}
                  >
                    Reenviar convite
                  </button>
                )}
                <button className="btn btn-danger btn-sm" disabled={ocupado} onClick={() => remover(aberto.email)}>
                  Remover perfil
                </button>
              </>
            )}
            <button className="btn btn-danger btn-sm" onClick={() => setAberto(null)}>
              Fechar
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
