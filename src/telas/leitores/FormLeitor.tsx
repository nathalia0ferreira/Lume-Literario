import { useEffect, useState } from 'react';
import { validarCPF } from '../../../shared/regras.mjs';
import { escrever } from '../../lib/api';
import { avisar } from '../../lib/eventos';
import { mascaraCPF, mascaraTelefone } from '../../lib/formato';
import { Modal } from '../../componentes/Modal';
import { useAlerta } from '../../componentes/useAlerta';

type Leitor = { usuario_id: string; nome: string; email: string; telefone: string | null };

// Cadastro (sem id) ou edição de leitor. CPF não muda depois do cadastro.
export function FormLeitor({
  id,
  aoFechar,
  aoSalvar,
}: {
  id?: string;
  aoFechar: () => void;
  aoSalvar: (msg: string) => void;
}) {
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [pronto, setPronto] = useState(!id);
  const [ocupado, setOcupado] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();

  useEffect(() => {
    if (!id) return;
    apiQuery<Leitor>('usuarioObter', { id }).then(({ data, error }) => {
      if (error || !data) return mostrarAlerta('Erro ao carregar leitor.', false);
      setNome(data.nome);
      setEmail(data.email);
      setTelefone(mascaraTelefone(data.telefone ?? ''));
      setPronto(true);
    });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    if (ocupado) return;
    const tel = telefone.replace(/\D/g, '') || null;
    if (!id && !validarCPF(cpf)) return mostrarAlerta('CPF inválido. Verifique os dígitos digitados.', false);
    setOcupado(true);
    const res = id
      ? await escrever('usuarioAtualizar', { id, nome: nome.trim(), email: email.trim(), telefone: tel })
      : await escrever('usuarioCriar', {
          nome: nome.trim(),
          email: email.trim(),
          cpf: cpf.replace(/\D/g, ''),
          telefone: tel,
        });
    setOcupado(false);
    if (!res.ok) return mostrarAlerta(res.message, false);
    avisar('lume:leitores-mudaram');
    aoSalvar(res.message);
  }

  return (
    <Modal titulo={id ? 'Editar Leitor' : 'Novo Leitor'} aoFechar={aoFechar}>
      {pronto ? (
        <div className="form-grid">
          <div className="form-group">
            <label htmlFor="formLeitorNome">Nome *</label>
            <input
              id="formLeitorNome"
              type="text"
              autoComplete="name"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          {!id && (
            <div className="form-group">
              <label htmlFor="formLeitorCpf">CPF *</label>
              <input
                id="formLeitorCpf"
                type="text"
                inputMode="numeric"
                maxLength={14}
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(e) => setCpf(mascaraCPF(e.target.value))}
              />
            </div>
          )}
          <div className="form-group">
            <label htmlFor="formLeitorEmail">Email *</label>
            <input
              id="formLeitorEmail"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="formLeitorTelefone">Telefone</label>
            <input
              id="formLeitorTelefone"
              type="text"
              maxLength={15}
              placeholder="(71) 99999-0000"
              autoComplete="tel"
              value={telefone}
              onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
            />
          </div>
        </div>
      ) : (
        <p className="loading">Carregando leitor...</p>
      )}
      {alerta}
      <div className="modal-actions">
        <button className="btn btn-danger btn-sm" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primary btn-sm" onClick={salvar} disabled={ocupado || !pronto}>
          {id ? 'Salvar Alterações' : 'Cadastrar'}
        </button>
      </div>
    </Modal>
  );
}
