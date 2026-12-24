// Regra única do valor da multa (espelhada em supabase/functions/api/comum.ts e no banco).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { valorMultaAtual } from '../shared/regras.mjs';

const pendente = { valor_dia: 2, valor_total: 62, pago: false };

test('multa em aberto usa os dias de hoje, não o valor gravado', () => {
  assert.equal(valorMultaAtual(pendente, false, 244, 2), 488);
});

test('atraso sem multa gravada usa o valor por dia da configuração', () => {
  assert.equal(valorMultaAtual(null, false, 14, 2), 28);
});

test('multa paga ou de livro devolvido mantém o valor gravado', () => {
  assert.equal(valorMultaAtual({ ...pendente, pago: true }, false, 244, 2), 62);
  assert.equal(valorMultaAtual(pendente, true, 31, 2), 62);
});

test('sem atraso não há multa', () => {
  assert.equal(valorMultaAtual(null, false, 0, 2), null);
  assert.equal(valorMultaAtual(null, true, 0, 2), null);
});
