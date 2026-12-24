import { useEffect, useState } from 'react';
import { escrever } from '../../lib/api';
import { avisar } from '../../lib/eventos';
import { Modal } from '../../componentes/Modal';
import { BuscaSelecao, type Item } from '../../componentes/BuscaSelecao';
import { useAlerta } from '../../componentes/useAlerta';
import { CriarRapido, type Tipo } from './CriarRapido';
import { normalizarISBN } from '../../../shared/regras.mjs';

type Edicao = {
  livro_id: string;
  titulo: string;
  isbn: string;
  ano_publicacao: number | null;
  categoria_id: string;
  editora_id: string;
  livro_autor: { autor_id: string }[] | null;
};

const comoItens = (dados: Record<string, unknown>[] | null, id: string, nome: string): Item[] =>
  (dados ?? []).map((d) => ({ id: String(d[id]), nome: String(d[nome]) }));

// Cadastro (sem id) ou edição de livro. Aberto pela tela e pelo Detalhe do Livro.
export function FormLivro({
  id,
  aoFechar,
  aoSalvar,
}: {
  id?: string;
  aoFechar: () => void;
  aoSalvar: (msg: string) => void;
}) {
  const [autores, setAutores] = useState<Item[]>([]);
  const [categorias, setCategorias] = useState<Item[]>([]);
  const [editoras, setEditoras] = useState<Item[]>([]);
  const [titulo, setTitulo] = useState('');
  const [isbn, setIsbn] = useState('');
  const [ano, setAno] = useState('');
  const [autoresIds, setAutoresIds] = useState<string[]>([]);
  const [categoria, setCategoria] = useState('');
  const [editora, setEditora] = useState('');
  const [pronto, setPronto] = useState(!id);
  const [criando, setCriando] = useState<{ tipo: Tipo; termo: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [alerta, mostrarAlerta] = useAlerta();

  useEffect(() => {
    type Linhas = Record<string, unknown>[];
    apiQuery<Linhas>('catalogoAutores').then(({ data }) => setAutores(comoItens(data, 'autor_id', 'nome_autor')));
    apiQuery<Linhas>('catalogoCategorias').then(({ data }) =>
      setCategorias(comoItens(data, 'categoria_id', 'nome_categoria')),
    );
    apiQuery<Linhas>('catalogoEditoras').then(({ data }) => setEditoras(comoItens(data, 'editora_id', 'nome_editora')));
    if (!id) return;
    apiQuery<Edicao>('livroParaEdicao', { id }).then(({ data, error }) => {
      if (error || !data) return mostrarAlerta('Erro ao carregar livro.', false);
      setTitulo(data.titulo ?? '');
      setIsbn(data.isbn ?? '');
      setAno(data.ano_publicacao ? String(data.ano_publicacao) : '');
      setCategoria(data.categoria_id ? String(data.categoria_id) : '');
      setEditora(data.editora_id ? String(data.editora_id) : '');
      setAutoresIds((data.livro_autor ?? []).map((a) => String(a.autor_id)));
      setPronto(true);
    });
    // mostrarAlerta muda a cada render; só o id deve recarregar.
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    if (ocupado) return;
    if (isbn.trim() && !normalizarISBN(isbn)) return mostrarAlerta('ISBN inválido. Verifique os dígitos.', false);
    const dados = {
      titulo: titulo.trim(),
      isbn: isbn.trim(),
      ano: parseInt(ano) || null,
      categoria_id: categoria,
      editora_id: editora,
      autoresIds,
    };
    setOcupado(true);
    const res = await escrever(id ? 'livroAtualizar' : 'livroCriar', id ? { id, ...dados } : dados);
    setOcupado(false);
    if (!res.ok) return mostrarAlerta(res.message, false);
    avisar('lume:livros-mudaram');
    aoSalvar(res.message);
  }

  function criado(item: Item) {
    const tipo = criando!.tipo;
    const ordenar = (l: Item[]) => [...l, item].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (tipo === 'autor') {
      setAutores(ordenar);
      setAutoresIds((ids) => [...ids, item.id]);
    } else if (tipo === 'categoria') {
      setCategorias(ordenar);
      setCategoria(item.id);
    } else {
      setEditoras(ordenar);
      setEditora(item.id);
    }
    setCriando(null);
  }

  return (
    <>
      <Modal titulo={id ? 'Editar Livro' : 'Novo Livro'} aoFechar={aoFechar}>
        {pronto ? (
          <div className="form-grid">
            <div className="form-group col-full">
              <label htmlFor="formLivroTitulo">Título *</label>
              <input id="formLivroTitulo" type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            </div>
            <div className="form-group col-full">
              <label>Autor(es) *</label>
              <BuscaSelecao
                multiplo
                itens={autores}
                selecionados={autoresIds}
                aoMudar={setAutoresIds}
                rotulo="Autor"
                aoCriar={(termo) => setCriando({ tipo: 'autor', termo })}
              />
            </div>
            <div className="form-group">
              <label>Categoria *</label>
              <BuscaSelecao
                itens={categorias}
                selecionados={categoria ? [categoria] : []}
                aoMudar={(ids) => setCategoria(ids[0] ?? '')}
                rotulo="Categoria"
                aoCriar={(termo) => setCriando({ tipo: 'categoria', termo })}
              />
            </div>
            <div className="form-group">
              <label>Editora *</label>
              <BuscaSelecao
                itens={editoras}
                selecionados={editora ? [editora] : []}
                aoMudar={(ids) => setEditora(ids[0] ?? '')}
                rotulo="Editora"
                aoCriar={(termo) => setCriando({ tipo: 'editora', termo })}
              />
            </div>
            <div className="form-group">
              <label htmlFor="formLivroAno">Ano de Publicação</label>
              <input
                id="formLivroAno"
                type="number"
                min="1000"
                max="2100"
                value={ano}
                onChange={(e) => setAno(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="formLivroIsbn">ISBN *</label>
              <input id="formLivroIsbn" type="text" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            </div>
          </div>
        ) : (
          <p className="loading">Carregando livro...</p>
        )}
        {alerta}
        <div className="modal-actions">
          <button className="btn btn-danger btn-sm" onClick={aoFechar}>
            Cancelar
          </button>
          <button className="btn btn-primary btn-sm" onClick={salvar} disabled={ocupado || !pronto}>
            {id ? 'Salvar Alterações' : 'Cadastrar Livro'}
          </button>
        </div>
      </Modal>
      {criando && (
        <CriarRapido tipo={criando.tipo} termo={criando.termo} aoFechar={() => setCriando(null)} aoCriar={criado} />
      )}
    </>
  );
}
