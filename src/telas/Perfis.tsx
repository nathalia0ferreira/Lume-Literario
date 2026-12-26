import { useEffect, useRef, useState } from 'react';
import { escrever, podeEscrever } from '../lib/api';
import { fmtData } from '../lib/formato';
import { LinhasCarregando } from '../componentes/LinhasCarregando';
import { Modal } from '../componentes/Modal';
import { Seletor, type Opcao } from '../componentes/Seletor';
import { useAlerta } from '../componentes/useAlerta';
import { useConfirmacao } from '../componentes/useConfirmacao';

type Papel = 'admin' | 'bibliotecario' | 'consulta';
type Status = 'liberado' | 'aguardando' | 'sem_conta';
type Filtro = Papel | 'aguardando' | null;
type Perfil = {
  email: string;
  papel: Papel | null;
  status: Status;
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

const BadgePapel = ({ papel }: { papel: Papel | null }) =>
  papel ? <span className={`badge badge-${PAPEL_COR[papel]}`}>{PAPEL_LABEL[papel]}</span> : <>—</>;
const STATUS: Record<Status, [string, string]> = {
  liberado: ['Liberado', 'success'],
  aguardando: ['Aguardando liberação', 'warning'],
  sem_conta: ['Sem conta', 'info'],
};
const BadgeStatus = ({ status }: { status: Status }) => (
  <span className={`badge badge-${STATUS[status][1]}`}>{STATUS[status][0]}</span>
);

export function Perfis() {
  const [perfis, setPerfis] = useState<Perfil[] | null>(null);
  const [erro, setErro] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [filtro, setFiltro] = useState<Filtro>(null);
  const [papel, setPapel] = useState<Papel>('consulta');
  const [ocupado, setOcupado] = useState(false);
  const [aberto, setAberto] = useState<Perfil | null>(null);
  const [alerta, mostrarAlerta] = useAlerta();
  const [confirmacao, confirmar] = useConfirmacao();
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
  const contagem = { admin: 0, bibliotecario: 0, consulta: 0, aguardando: 0 };
  for (const pf of lista) {
    if (pf.status === 'liberado' && pf.papel) contagem[pf.papel]++;
    if (pf.status === 'aguardando') contagem.aguardando++;
  }
  const visiveis = filtro
    ? lista.filter((pf) =>
        filtro === 'aguardando' ? pf.status === filtro : pf.status === 'liberado' && pf.papel === filtro,
      )
    : lista;

  function filtrar(tipo: Filtro) {
    const novo = filtro === tipo ? null : tipo;
    setFiltro(novo);
    // Em telas pequenas a tabela fica fora da vista; sem rolar, o filtro parece não fazer nada.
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

  function abrir(pf: Perfil) {
    setPapel(pf.papel ?? 'consulta');
    setAberto(pf);
  }

  async function liberar(e: string) {
    const res = await executar(() => escrever('perfilDefinir', { email: e, papel }));
    if (!res) return;
    setAberto(null);
    if (res.ok) setRecarga((n) => n + 1);
  }

  async function copiar(e: string) {
    try {
      await navigator.clipboard.writeText(e);
      mostrarAlerta(`E-mail ${e} copiado.`, true);
    } catch {
      mostrarAlerta('Não foi possível copiar o e-mail.', false);
    }
  }

  async function remover({ email: e, status }: Perfil) {
    const efeito =
      status === 'sem_conta' ? 'Este perfil ainda não tem conta.' : 'A conta é apagada e a pessoa perde o acesso.';
    if (!(await confirmar('Remover perfil', `Remover ${e}? ${efeito} Isso não pode ser desfeito.`, 'Remover'))) return;
    const res = await executar(() => escrever('perfilRemover', { email: e }));
    if (!res) return;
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
        </div>
      </div>
      {!aberto && alerta}

      <div className="usuarios-kpis">
        {card('admin', 'Administradores')}
        {card('bibliotecario', 'Bibliotecários')}
        {card('consulta', 'Consulta')}
        {card('aguardando', 'Aguardando liberação', ' usuarios-kpi-muted')}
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
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {!perfis ? (
              <LinhasCarregando colunas={5} />
            ) : erro ? (
              <tr>
                <td colSpan={5} className="empty-state">
                  Erro: {erro}
                </td>
              </tr>
            ) : !visiveis.length ? (
              <tr>
                <td colSpan={5} className="empty-state">
                  {lista.length ? 'Nenhum perfil encontrado para este filtro.' : 'Nenhum perfil cadastrado.'}
                </td>
              </tr>
            ) : (
              visiveis.map((pf) => (
                <tr
                  key={pf.email}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => abrir(pf)}
                  onKeyDown={(e) => e.key === 'Enter' && abrir(pf)}
                >
                  <td data-label="Email">
                    {pf.email.split('@')[0]}
                    <wbr />@{pf.email.split('@')[1]}
                  </td>
                  <td data-label="Papel">
                    <BadgePapel papel={pf.papel} />
                  </td>
                  <td data-label="Status">
                    <BadgeStatus status={pf.status} />
                  </td>
                  <td data-label="Último acesso">
                    {pf.ultimo_acesso ? fmtData(pf.ultimo_acesso) : <span className="text-muted">Nunca acessou</span>}
                  </td>
                  <td
                    className="td-actions"
                    data-label="Ações"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <div className="acoes-perfil">
                      {pf.status === 'aguardando' && (
                        <button className="btn btn-primary btn-sm" disabled={ocupado} onClick={() => abrir(pf)}>
                          Liberar
                        </button>
                      )}
                      {pf.email === usuarioEmail ? (
                        <button className="btn btn-outline btn-sm" onClick={() => showMeuPerfil('security')}>
                          Alterar senha
                        </button>
                      ) : (
                        <button className="btn btn-danger btn-sm" disabled={ocupado} onClick={() => remover(pf)}>
                          Remover
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {aberto && (
        <Modal titulo="Detalhes do Perfil" aoFechar={() => setAberto(null)}>
          {alerta}
          {aberto.status === 'sem_conta' ? (
            <p>
              {aberto.email.endsWith('@lume.local')
                ? 'Esta pessoa ainda não criou a conta. Peça para usar "Criar conta" na tela de login.'
                : 'Este perfil antigo não tem conta. Remova-o e peça para a pessoa usar "Criar conta" na tela de login.'}
            </p>
          ) : (
            <div className="form-group">
              <label>Papel de acesso</label>
              <Seletor opcoes={PAPEIS} valor={papel} aoMudar={(v) => setPapel(v as Papel)} rotulo="Papel de acesso" />
              <small>{PAPEL_DESCRICAO[papel]}</small>
            </div>
          )}
          <div className="detalhe-grid">
            <div className="detalhe-item">
              <span className="detalhe-label">Email</span>
              <span className="detalhe-valor">{aberto.email || '—'}</span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Papel</span>
              <span className="detalhe-valor">
                <BadgePapel papel={aberto.papel} />
              </span>
            </div>
            <div className="detalhe-item">
              <span className="detalhe-label">Status</span>
              <span className="detalhe-valor">
                <BadgeStatus status={aberto.status} />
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
                {aberto.status !== 'sem_conta' && (
                  <button className="btn btn-primary btn-sm" disabled={ocupado} onClick={() => liberar(aberto.email)}>
                    {aberto.status === 'liberado' ? 'Salvar papel' : 'Liberar acesso'}
                  </button>
                )}
                <button className="btn btn-outline btn-sm" onClick={() => copiar(aberto.email)}>
                  Copiar e-mail
                </button>
                <button className="btn btn-danger btn-sm" disabled={ocupado} onClick={() => remover(aberto)}>
                  Remover
                </button>
              </>
            )}
            <button className="btn btn-danger btn-sm" onClick={() => setAberto(null)}>
              Fechar
            </button>
          </div>
        </Modal>
      )}
      {confirmacao}
    </>
  );
}
