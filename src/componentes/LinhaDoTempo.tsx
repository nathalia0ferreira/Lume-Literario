import { useState } from 'react';
import { fmtData, fmtHora, fmtMoeda, hojeStr } from '../lib/formato';
import { STATUS_PT } from '../telas/exemplares/Exemplares';

// Evento de histórico como vem de usuarioDetalhe / livroDetalhe / exemplarDetalhe.
export type EventoHistorico = {
  tipo: string;
  quando: string;
  responsavel?: string | null;
  usuario_nome?: string | null;
  livro?: string | null;
  exemplar?: string | null;
  exemplares?: (string | null)[];
  dias_atraso?: number | null;
  multa_valor?: number | null;
  valor?: number | null;
  fila?: number | null;
  isbn?: string | null;
  de?: string | null;
  para?: string | null;
  motivo?: string | null;
  status?: string | null;
  situacao?: string | null;
  titulo?: string | null;
  alteracoes?: { campo: string; de: string | null; para: string | null }[];
  data_retirada?: string | null;
  data_prevista?: string | null;
  data_devolucao?: string | null;
  data_reserva?: string | null;
  data_geracao?: string | null;
  data_pagamento?: string | null;
};
type Contexto = 'leitor' | 'livro';
type Linha = { rotulo: string; valor: string; meta?: boolean };

const LIVRO =
  '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>';
const CHECK = '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>';
const MOEDA = '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>';
const RELOGIO = '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>';
const MAIS =
  '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>';
const ICONES: Record<string, string> = {
  emprestimo: LIVRO,
  devolucao: CHECK,
  multa: MOEDA,
  multa_paga: MOEDA,
  reserva: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  reserva_atendida: CHECK,
  reserva_cancelada: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  cadastro: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  prazo_expirado: RELOGIO,
  pendente: RELOGIO,
  livro_cadastro: LIVRO,
  exemplar_cadastro: MAIS,
  exemplar_cadastro_lote: MAIS,
  status_alterado:
    '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
};

export function IconeEvento({ tipo }: { tipo: string }) {
  return (
    <span className={`leitor-evento-icone leitor-evento-icone--${tipo}`}>
      {/* Só ícones fixos do mapa acima, nada vindo do servidor. */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: ICONES[tipo] || LIVRO }}
      />
    </span>
  );
}

// Abre/fecha um evento; o detalhe é uma lista rótulo/valor com divisor antes de Responsável/Horário.
export function EventoRecolhivel({
  tipo,
  titulo,
  subtitulo,
  linhas,
  aberto: inicial = false,
}: {
  tipo: string;
  titulo: string;
  subtitulo: string;
  linhas: Linha[];
  aberto?: boolean;
}) {
  const [aberto, setAberto] = useState(inicial);
  const divisor = linhas.findIndex((l) => l.meta);
  return (
    <div className={'leitor-evento' + (aberto ? ' expandido' : '')}>
      <button type="button" className="leitor-evento-resumo" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <IconeEvento tipo={tipo} />
        <span className="leitor-evento-textos">
          <span className="leitor-evento-titulo">{titulo}</span>
          <span className="leitor-evento-subtitulo">{subtitulo}</span>
        </span>
        <svg
          className="leitor-evento-chevron"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      <div className="leitor-evento-detalhe">
        {linhas.map((l, i) => (
          <div
            key={l.rotulo + i}
            className={'leitor-evento-detalhe-item' + (i === divisor ? ' leitor-evento-detalhe-item--divisor' : '')}
          >
            <span>{l.rotulo}</span>
            <strong>{l.valor}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

const status = (s?: string | null) => (s ? STATUS_PT[s as keyof typeof STATUS_PT] || s : null);
const dias = (n: number) => `${n} dia${n === 1 ? '' : 's'}`;

export function tituloEvento(ev: EventoHistorico) {
  if (ev.tipo === 'exemplar_cadastro_lote') return `${ev.exemplares?.length} exemplares cadastrados`;
  if (ev.tipo === 'status_alterado') {
    if (ev.para === 'Baixado') return 'Exemplar baixado';
    if (ev.de === 'Baixado') return 'Exemplar reativado';
    return 'Status alterado';
  }
  const titulos: Record<string, string> = {
    emprestimo: 'Empréstimo realizado',
    devolucao: 'Livro devolvido',
    multa: 'Multa gerada',
    multa_paga: 'Multa paga',
    reserva: 'Reserva criada',
    reserva_atendida: 'Reserva atendida',
    reserva_cancelada: 'Reserva cancelada',
    cadastro: ev.titulo || 'Cadastro atualizado',
    livro_cadastro: 'Livro cadastrado',
    exemplar_cadastro: 'Novo exemplar cadastrado',
  };
  return titulos[ev.tipo] || ev.tipo;
}

// Linha recolhida: o essencial do evento sem precisar abrir.
function resumoEvento(ev: EventoHistorico) {
  const nome = ev.usuario_nome || ev.livro || 'Livro';
  const juntar = (...p: (string | null | undefined | false)[]) => p.filter(Boolean).join(' · ');
  switch (ev.tipo) {
    case 'emprestimo':
      return juntar(nome, ev.exemplar);
    case 'devolucao':
      return juntar(
        nome,
        ev.exemplar,
        !!ev.dias_atraso && ev.dias_atraso > 0 && `${dias(ev.dias_atraso)} de atraso`,
        ev.multa_valor != null && `Multa ${fmtMoeda(ev.multa_valor)}`,
      );
    case 'reserva':
      return juntar(nome, ev.fila != null && `${ev.fila}ª posição da fila`);
    case 'reserva_atendida':
    case 'reserva_cancelada':
      return nome;
    case 'multa':
    case 'multa_paga':
      return `${ev.livro || 'Livro'} · ${fmtMoeda(ev.valor)}`;
    case 'cadastro':
      return (ev.alteracoes || []).map((a) => a.campo).join(', ');
    case 'livro_cadastro':
      return ev.isbn ? `ISBN ${ev.isbn}` : '';
    case 'exemplar_cadastro':
      return ev.exemplar || '';
    case 'exemplar_cadastro_lote':
      return (ev.exemplares || []).join(', ');
    case 'status_alterado':
      // Registros antigos de auditoria não têm o "de".
      return juntar(ev.de ? `${status(ev.de)} → ${status(ev.para) || '—'}` : status(ev.para) || '—', ev.motivo);
    default:
      return '';
  }
}

// Campos do evento aberto; esconde o que já está no cabeçalho da tela (o livro, no Detalhe do Livro).
function linhasEvento(ev: EventoHistorico, contexto: Contexto): Linha[] {
  const L = (rotulo: string, valor: string | null | undefined, meta = false) =>
    valor ? { rotulo, valor, meta } : null;
  const resp = L('Responsável', ev.responsavel?.split('@')[0], true);
  const livro = contexto === 'livro' ? null : L('Livro', ev.livro);
  const leitor = L('Leitor', ev.usuario_nome);
  const atraso = ev.dias_atraso && ev.dias_atraso > 0 ? dias(ev.dias_atraso) : null;
  let linhas: (Linha | null)[];
  switch (ev.tipo) {
    case 'emprestimo':
      linhas = [
        leitor,
        livro,
        L('Exemplar', ev.exemplar),
        L('Retirada', fmtData(ev.data_retirada)),
        L('Prazo', fmtData(ev.data_prevista)),
        L('Devolução', ev.data_devolucao ? fmtData(ev.data_devolucao) : 'Ainda não devolvido'),
        L('Situação', ev.situacao),
        L('Atraso', atraso),
        L('Multa gerada', ev.multa_valor != null ? fmtMoeda(ev.multa_valor) : null),
        resp,
      ];
      break;
    case 'devolucao':
      linhas = [
        leitor,
        livro,
        L('Exemplar', ev.exemplar),
        L('Data da devolução', fmtData(ev.data_devolucao)),
        L('Atraso', atraso || 'Sem atraso'),
        L('Valor da multa', ev.multa_valor != null ? fmtMoeda(ev.multa_valor) : 'Sem multa'),
        resp,
      ];
      break;
    case 'multa':
      linhas = [
        livro,
        L('Motivo', ev.motivo),
        L('Valor', fmtMoeda(ev.valor)),
        L('Data de geração', fmtData(ev.data_geracao)),
        L('Data de pagamento', ev.data_pagamento ? fmtData(ev.data_pagamento) : 'Ainda não paga'),
        L('Status', ev.status),
        resp,
      ];
      break;
    case 'multa_paga':
      linhas = [livro, L('Valor', fmtMoeda(ev.valor)), L('Data de pagamento', fmtData(ev.data_pagamento)), resp];
      break;
    case 'reserva':
      linhas = [
        leitor,
        livro,
        L('Data da reserva', fmtData(ev.data_reserva)),
        L('Situação', ev.status),
        L('Posição na fila', ev.fila != null ? `${ev.fila}º` : null),
        resp,
      ];
      break;
    case 'reserva_atendida':
    case 'reserva_cancelada':
      linhas = [leitor, livro, L('Status', ev.status), resp];
      break;
    case 'cadastro':
      linhas = [...(ev.alteracoes || []).map((a) => L(a.campo, `${a.de || '—'} → ${a.para || '—'}`)), resp];
      break;
    case 'exemplar_cadastro_lote':
      linhas = [L('Códigos', (ev.exemplares || []).join(', ')), resp];
      break;
    case 'status_alterado':
      linhas = [L('De', status(ev.de)), L('Para', status(ev.para)), L('Motivo', ev.motivo), resp];
      break;
    default:
      linhas = [resp];
  }
  if (ev.quando) linhas.push(L('Horário', fmtHora(ev.quando), true));
  return linhas.filter((l): l is Linha => !!l);
}

// Exemplares cadastrados em sequência viram um evento só ("3 exemplares cadastrados").
export function agruparLotes(eventos: EventoHistorico[]) {
  const saida: EventoHistorico[] = [];
  for (const ev of eventos) {
    const ultimo = saida[saida.length - 1];
    if (ev.tipo !== 'exemplar_cadastro' || !ultimo || !ultimo.tipo.startsWith('exemplar_cadastro')) {
      saida.push(ev);
    } else if (ultimo.tipo === 'exemplar_cadastro') {
      saida[saida.length - 1] = {
        tipo: 'exemplar_cadastro_lote',
        quando: ultimo.quando,
        responsavel: ultimo.responsavel,
        exemplares: [ultimo.exemplar ?? null, ev.exemplar ?? null],
      };
    } else {
      ultimo.exemplares!.push(ev.exemplar ?? null);
    }
  }
  return saida;
}

function tituloDia(dia: string) {
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  if (dia === hojeStr()) return 'Hoje';
  if (dia === ontem.toISOString().split('T')[0]) return 'Ontem';
  return fmtData(dia);
}

// Histórico agrupado por dia (o servidor já manda do mais recente para o mais antigo).
export function LinhaDoTempo({
  eventos,
  vazio,
  contexto,
  limite,
  expandido = false,
}: {
  eventos: EventoHistorico[];
  vazio: string;
  contexto: Contexto;
  limite?: number;
  expandido?: boolean;
}) {
  const [tudo, setTudo] = useState(false);
  if (!eventos.length) return <p className="leitor-timeline-vazia">{vazio}</p>;
  const todos = agruparLotes(eventos);
  const exibidos = limite && !tudo ? todos.slice(0, limite) : todos;
  const grupos: { dia: string; eventos: EventoHistorico[] }[] = [];
  for (const ev of exibidos) {
    const dia = String(ev.quando).split('T')[0];
    if (grupos[grupos.length - 1]?.dia !== dia) grupos.push({ dia, eventos: [] });
    grupos[grupos.length - 1].eventos.push(ev);
  }
  return (
    <>
      {grupos.map((g) => (
        <div key={g.dia} className="leitor-timeline-grupo">
          <div className="leitor-timeline-grupo-data">{tituloDia(g.dia)}</div>
          <div className="leitor-timeline-eventos">
            {g.eventos.map((ev, i) => (
              <EventoRecolhivel
                key={i}
                tipo={ev.tipo}
                titulo={tituloEvento(ev)}
                subtitulo={resumoEvento(ev)}
                linhas={linhasEvento(ev, contexto)}
                aberto={expandido}
              />
            ))}
          </div>
        </div>
      ))}
      {exibidos.length < todos.length && (
        <button type="button" className="leitor-timeline-expandir" onClick={() => setTudo(true)}>
          Ver histórico completo ({todos.length})
        </button>
      )}
    </>
  );
}
