import type { EventoHistorico } from '../../componentes/LinhaDoTempo';

export type ExemplarDoLivro = {
  exemplar_id: string;
  codigo_patrimonial: string;
  status: string;
  usuario_nome: string | null;
  atrasado: boolean | null;
  dias_atraso: number | null;
  data_prevista: string | null;
  motivo_baixa: string | null;
  updated_at: string | null;
};

// Resposta de 'livroDetalhe' (Detalhe do Livro e Controle de Exemplares).
export type LivroDetalhe = {
  titulo: string | null;
  autores: string | null;
  categoria_nome: string | null;
  editora_nome: string | null;
  isbn: string | null;
  ano_publicacao: number | null;
  estatisticas: { totalExemplares: number; disponiveis: number; reservasAtivas: number } | null;
  exemplares: ExemplarDoLivro[] | null;
  reservas: { usuario_nome: string | null; fila: number; data_reserva: string }[] | null;
  eventos: EventoHistorico[] | null;
};
