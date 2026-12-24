// Testes da regra de validação de CPF (mesma usada na API e no front).
// Importa a implementação real de shared/regras.mjs: antes este arquivo mantinha sua própria cópia colada do
// algoritmo, então um bug corrigido em shared/regras.mjs podia continuar
// "passando" no teste. Agora o teste exercita o código real.
// ATENÇÃO: js/util.js:validarCPF e supabase/functions/api/index.ts:validarCPF
// continuam com cópias próprias (fronteiras de runtime — ver comentário em
// shared/regras.mjs) e devem seguir espelhando este algoritmo.
// Executar com:  npm test   (ou)   node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarISBN, validarCPF } from '../shared/regras.mjs';

test('aceita um CPF válido', () => {
  assert.equal(validarCPF('529.982.247-25'), true);
  assert.equal(validarCPF('52998224725'), true);
});

test('rejeita CPF com dígito verificador errado', () => {
  assert.equal(validarCPF('52998224724'), false);
});

test('rejeita sequências repetidas', () => {
  assert.equal(validarCPF('11111111111'), false);
  assert.equal(validarCPF('00000000000'), false);
});

test('rejeita tamanho inválido', () => {
  assert.equal(validarCPF('123'), false);
  assert.equal(validarCPF(''), false);
});

test('ISBN: aceita 13 e 10 dígitos e remove hífens', () => {
  assert.equal(normalizarISBN('978-85-359-0277-8'), '9788535902778');
  assert.equal(normalizarISBN('0-306-40615-2'), '0306406152');
  assert.equal(normalizarISBN('080442957x'), '080442957X');
});

test('ISBN: rejeita texto, dígito errado e vazio', () => {
  for (const ruim of ['TESTE-ISBN-0001', '9788535902779', '0306406153', '1234567890128', '', null])
    assert.equal(normalizarISBN(ruim), null);
});
