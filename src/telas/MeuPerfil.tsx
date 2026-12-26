import { useEffect, useRef, useState } from 'react';
import { escrever } from '../lib/api';
import { fmtCPF, fmtData, mascaraTelefone } from '../lib/formato';
import { useAlerta } from '../componentes/useAlerta';

type Dados = {
  nome: string | null;
  email: string | null;
  telefone: string | null;
  cpf: string | null;
  ativo: boolean | null;
  data_cadastro: string | null;
};

const PAPEL = {
  admin: { texto: 'Administrador', classe: 'danger' },
  bibliotecario: { texto: 'Bibliotecário', classe: 'warning' },
  consulta: { texto: 'Consulta', classe: 'info' },
};

export function MeuPerfil({ foco }: { foco?: 'security' }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [senha, setSenha] = useState({ atual: '', nova: '', confirmar: '' });
  const [salvando, setSalvando] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();
  const [alertaSenha, mostrarAlertaSenha] = useAlerta();
  const seguranca = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiQuery<Dados>('meusDados').then(({ data, error }) => {
      if (error) return mostrarAlerta('Não foi possível carregar seus dados.', false);
      setDados(data ?? ({} as Dados));
      setNome(data?.nome ?? '');
      setTelefone(mascaraTelefone(data?.telefone ?? ''));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Atalho "Segurança" do menu do usuário.
  useEffect(() => {
    if (foco === 'security' && dados) seguranca.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [foco, dados]);

  async function salvar() {
    if (salvando) return;
    const n = nome.trim();
    if (!n) return mostrarAlerta('Nome é obrigatório.', false);
    setSalvando(true);
    const res = await escrever('perfilAtualizar', { nome: n, telefone: telefone.replace(/\D/g, '') || null });
    setSalvando(false);
    mostrarAlerta(res.message || (res.ok ? 'Perfil atualizado!' : 'Erro ao salvar.'), res.ok);
    if (!res.ok) return;
    // Cabeçalho e menu lateral ainda são do front antigo.
    const nomeCurto = document.getElementById('userDisplayName');
    if (nomeCurto) nomeCurto.textContent = n.split(' ')[0];
    const avatar = document.getElementById('userAvatar');
    if (avatar) avatar.textContent = n[0].toUpperCase();
  }

  async function trocarSenha() {
    if (trocando) return;
    const { atual, nova, confirmar } = senha;
    if (!atual || !nova || !confirmar) return mostrarAlertaSenha('Preencha todos os campos.', false);
    if (nova.length < 8) return mostrarAlertaSenha('A nova senha deve ter pelo menos 8 caracteres.', false);
    if (nova !== confirmar) return mostrarAlertaSenha('As senhas não coincidem.', false);
    setTrocando(true);
    const email = dados?.email || usuarioEmail;
    // Confirma a senha atual antes de trocar (o Supabase não exige).
    const { error: errAtual } = await sb.auth.signInWithPassword({ email, password: atual });
    if (errAtual) {
      setTrocando(false);
      return mostrarAlertaSenha('Senha atual incorreta.', false);
    }
    const { error } = await sb.auth.updateUser({ password: nova });
    setTrocando(false);
    if (error) {
      const motivos: Record<string, string> = {
        same_password: 'A nova senha deve ser diferente da atual.',
        weak_password: 'Senha fraca. Use uma senha mais longa, com letras, números e símbolos.',
      };
      return mostrarAlertaSenha(
        motivos[error.code ?? ''] ?? 'Não foi possível alterar a senha. Tente novamente.',
        false,
      );
    }
    mostrarAlertaSenha('Senha alterada com sucesso!', true);
    setSenha({ atual: '', nova: '', confirmar: '' });
  }

  const papel = PAPEL[papelAtual] ?? { texto: papelAtual, classe: 'info' };
  const campoSenha = (chave: keyof typeof senha, rotulo: string, auto: string, dica?: string) => (
    <div className="form-group">
      <label htmlFor={`senha-${chave}`}>{rotulo}</label>
      <input
        id={`senha-${chave}`}
        type="password"
        autoComplete={auto}
        value={senha[chave]}
        onChange={(e) => setSenha({ ...senha, [chave]: e.target.value })}
      />
      {dica && <small>{dica}</small>}
    </div>
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Meu Perfil</h2>
        </div>
      </div>
      {alerta}

      <div className="perfil-layout">
        <div className="perfil-main">
          <div className="form-card">
            <h3>Informações Pessoais</h3>
            <div className="perfil-avatar-row">
              <div className="perfil-avatar-large">{(nome || usuarioEmail || 'U')[0].toUpperCase()}</div>
              <div>
                <p className="perfil-foto-titulo">Foto de perfil</p>
                <p className="text-muted text-sm">Upload de foto estará disponível em breve.</p>
              </div>
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="meuPerfilNome">Nome</label>
                <input
                  id="meuPerfilNome"
                  type="text"
                  autoComplete="name"
                  placeholder="Seu nome completo"
                  value={nome}
                  disabled={!dados}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="meuPerfilEmail">Email</label>
                <input
                  id="meuPerfilEmail"
                  type="email"
                  disabled
                  className="input-readonly"
                  value={dados?.email || usuarioEmail || ''}
                />
                <small>Vinculado à conta de acesso — não pode ser alterado.</small>
              </div>
              <div className="form-group">
                <label htmlFor="meuPerfilTelefone">Telefone</label>
                <input
                  id="meuPerfilTelefone"
                  type="text"
                  autoComplete="tel"
                  maxLength={15}
                  placeholder="(71) 99999-9999"
                  value={telefone}
                  disabled={!dados}
                  onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="meuPerfilCPF">CPF</label>
                <input id="meuPerfilCPF" type="text" disabled className="input-readonly" value={fmtCPF(dados?.cpf)} />
                <small>Registrado no sistema — não pode ser alterado.</small>
              </div>
            </div>
            <button className="btn btn-primary" onClick={salvar} disabled={salvando || !dados}>
              Salvar Alterações
            </button>
          </div>

          {papelAtual === 'admin' && (
            <div className="form-card" ref={seguranca}>
              <h3>Segurança</h3>
              {alertaSenha}
              <div className="form-grid form-grid-1col">
                {campoSenha('atual', 'Senha Atual', 'current-password')}
                {campoSenha('nova', 'Nova Senha', 'new-password', 'Mínimo de 8 caracteres.')}
                {campoSenha('confirmar', 'Confirmar Nova Senha', 'new-password')}
              </div>
              <button className="btn btn-primary" onClick={trocarSenha} disabled={trocando}>
                Alterar Senha
              </button>
            </div>
          )}
        </div>

        <div className="perfil-aside">
          <div className="form-card">
            <h3>Informações da Conta</h3>
            <dl className="perfil-info-list">
              <div className="perfil-info-item">
                <dt>Perfil de acesso</dt>
                <dd>
                  <span className={`badge badge-${papel.classe}`}>{papel.texto}</span>
                </dd>
              </div>
              <div className="perfil-info-item">
                <dt>Status</dt>
                <dd>
                  {dados &&
                    (dados.ativo !== false ? (
                      <span className="badge badge-success">Ativo</span>
                    ) : (
                      <span className="badge badge-danger">Inativo</span>
                    ))}
                </dd>
              </div>
              <div className="perfil-info-item">
                <dt>Conta criada em</dt>
                <dd>{fmtData(dados?.data_cadastro)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </>
  );
}
