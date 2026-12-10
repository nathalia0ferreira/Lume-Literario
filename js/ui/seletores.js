/* ===== CUSTOM SELECT (filtros livros) ===== */
function cselToggle(wrapId) {
  const wrap = document.getElementById(wrapId);
  const panel = wrap?.querySelector('.csel-panel');
  if (!wrap || !panel) return;
  const isOpen = wrap.classList.contains('csel-open');
  // Fecha todos os painéis abertos
  document.querySelectorAll('.csel-wrap.csel-open').forEach((w) => {
    w.querySelector('.csel-panel').style.display = 'none';
    w.classList.remove('csel-open');
    w.querySelector('.csel-trigger')?.setAttribute('aria-expanded', 'false');
  });
  if (isOpen) return;
  // Constrói lista de opções a partir do select oculto
  const sel = wrap.querySelector('select');
  panel.innerHTML = '';
  [...sel.options].forEach((o) => {
    const d = document.createElement('div');
    d.className = 'csel-option' + (sel.value === o.value ? ' csel-selected' : '');
    d.setAttribute('role', 'option');
    d.setAttribute('aria-selected', String(sel.value === o.value));
    d.textContent = o.text;
    d.onclick = () => cselSelect(wrapId, o.value, o.text);
    panel.appendChild(d);
  });
  panel.style.display = 'block';
  wrap.classList.add('csel-open');
  wrap.querySelector('.csel-trigger')?.setAttribute('aria-expanded', 'true');
}

function cselSelect(wrapId, value, text) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.querySelector('select').value = value;
  wrap.querySelector('.csel-label').textContent = text;
  wrap.querySelector('.csel-panel').style.display = 'none';
  wrap.classList.remove('csel-open');
  wrap.querySelector('.csel-trigger')?.setAttribute('aria-expanded', 'false');
  filterTable('livros');
}

function cselSyncFromHidden(wrapId) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  const sel = wrap.querySelector('select');
  const cur = [...sel.options].find((o) => o.value === sel.value) || sel.options[0];
  if (cur) wrap.querySelector('.csel-label').textContent = cur.text;
}

/* ===== CHIP SELECT — seletor de autores com busca e chips ===== */
let _autoresData = [];
const chipState = {};

function chipInit(key, preSelected) {
  chipState[key] = { selected: preSelected ? preSelected.map((s) => ({ id: String(s.id), nome: s.nome })) : [] };
  const inp = document.getElementById(key + 'Input');
  if (!inp) return;
  inp.value = '';
  if (!inp._chipBound) {
    inp._chipBound = true;
    inp.addEventListener('input', () => _chipRefreshDrop(key));
    inp.addEventListener('focus', () => {
      _chipRefreshDrop(key);
      _chipShowDrop(key, true);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') _chipShowDrop(key, false);
      if (e.key === 'Backspace' && !inp.value) {
        const sel = chipState[key]?.selected || [];
        if (sel.length) {
          sel.pop();
          _chipRenderChips(key);
          _chipSync(key);
        }
      }
    });
  }
  _chipRenderChips(key);
  _chipSync(key);
}

function _chipShowDrop(key, show) {
  const drop = document.getElementById(key + 'Drop');
  if (drop) drop.style.display = show ? 'block' : 'none';
}

// "+ Criar" (17/07/2026, criação rápida de dados auxiliares): quando o termo
// digitado não bate exatamente com nenhum autor já cadastrado, mostra uma
// linha de ação abrindo o mini-modal "Novo Autor" — o bibliotecário nunca
// precisa sair do cadastro do livro. Se já existe um autor com esse nome
// exato, a linha de criação some (evita duplicar).
function _chipRefreshDrop(key) {
  const inp = document.getElementById(key + 'Input');
  const drop = document.getElementById(key + 'Drop');
  if (!drop) return;
  const termoOriginal = (inp?.value || '').trim();
  const term = termoOriginal.toLowerCase();
  const selIds = (chipState[key]?.selected || []).map((s) => s.id);
  const filtered = _autoresData.filter((a) => !term || a.nome_autor.toLowerCase().includes(term)).slice(0, 30);
  const TICK =
    '<svg viewBox="0 0 10 7" fill="none" class="chip-tick"><polyline stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="1,3.5 3.5,6 9,1"/></svg>';
  const listaHTML = !filtered.length
    ? '<div class="chip-empty">Nenhum autor encontrado.</div>'
    : filtered
        .map((a) => {
          const id = String(a.autor_id);
          const isSel = selIds.includes(id);
          const nome = sanitize(a.nome_autor);
          return `<div class="chip-option${isSel ? ' selected' : ''}" onclick="chipToggle('${key}','${id}','${jsAttr(a.nome_autor)}')">
                <span class="chip-check">${isSel ? TICK : ''}</span>${nome}</div>`;
        })
        .join('');
  const existeExato = _autoresData.some((a) => a.nome_autor.toLowerCase() === term);
  const criarLabel = termoOriginal ? `+ Criar "${sanitize(termoOriginal)}"` : '+ Novo Autor';
  const criarHTML = existeExato
    ? ''
    : `<div class="chip-option-divider"></div><div class="chip-option chip-option-criar" onclick="_chipAbrirCriarAutor('${key}')">${criarLabel}</div>`;
  drop.innerHTML = listaHTML + criarHTML;
  drop.style.display = 'block';
}

function _chipAbrirCriarAutor(key) {
  const inp = document.getElementById(key + 'Input');
  const termo = (inp?.value || '').trim();
  _chipShowDrop(key, false);
  abrirNovoAutor(termo, key);
}

function chipToggle(key, id, nome) {
  const sel = chipState[key]?.selected || [];
  const idx = sel.findIndex((s) => s.id === String(id));
  if (idx >= 0) sel.splice(idx, 1);
  else sel.push({ id: String(id), nome });
  _chipRenderChips(key);
  _chipSync(key);
  _chipRefreshDrop(key);
}

function chipRemove(key, id) {
  const sel = chipState[key]?.selected || [];
  const idx = sel.findIndex((s) => s.id === String(id));
  if (idx >= 0) {
    sel.splice(idx, 1);
    _chipRenderChips(key);
    _chipSync(key);
  }
}

function _chipRenderChips(key) {
  const el = document.getElementById(key + 'Chips');
  if (!el) return;
  const sel = chipState[key]?.selected || [];
  el.innerHTML = sel
    .map(
      (s) =>
        `<span class="chip-tag">${sanitize(s.nome)}<button type="button" class="chip-tag-remove" onclick="chipRemove('${key}','${sanitize(String(s.id))}')" aria-label="Remover ${sanitize(s.nome)}">&#215;</button></span>`,
    )
    .join('');
}

// Chaves corrigidas em 17/07/2026: eram 'novo'/'edit', mas os elementos reais
// no HTML são novoAutoresInput/novoAutoresChips/novoAutoresDrop (e
// editAutores*) — document.getElementById(key + 'Input') nunca resolvia
// 'novoInput'/'editInput' (que não existem), então o dropdown de busca de
// autor nunca inicializava (nenhum listener era ligado ao campo real). Bug
// pré-existente, encontrado ao mexer nesta função para a criação rápida.
function _chipSync(key) {
  const map = { novoAutores: 'livroAutores', editAutores: 'editLivroAutores' };
  const sel = document.getElementById(map[key]);
  if (!sel) return;
  const ids = (chipState[key]?.selected || []).map((s) => String(s.id));
  Array.from(sel.options).forEach((opt) => {
    opt.selected = ids.includes(String(opt.value));
  });
}

function chipGetIds(key) {
  return (chipState[key]?.selected || []).map((s) => s.id);
}

/* ---------- Novo Autor (criação rápida, 17/07/2026) ---------- */
let _novoAutorChipKey = null;
function abrirNovoAutor(termo, chipKey) {
  _novoAutorChipKey = chipKey;
  const nomeEl = document.getElementById('novoAutorNome');
  if (nomeEl) nomeEl.value = termo || '';
  const a = document.getElementById('novoAutorAlert');
  if (a) a.innerHTML = '';
  abrirModal('modalNovoAutor');
  setTimeout(() => nomeEl?.focus(), 60);
}
async function criarAutorRapido() {
  if (pendingOp) return;
  const nome = val('novoAutorNome');
  if (!nome) {
    showAlert('novoAutorAlert', 'Informe o nome do autor.', 'error');
    return;
  }
  pendingOp = true;
  const btn = document.getElementById('btnCriarAutor');
  if (btn) btn.disabled = true;
  const res = await CatalogoService.criarAutor(nome);
  if (btn) btn.disabled = false;
  pendingOp = false;
  if (!res.ok) {
    showAlert('novoAutorAlert', res.message, 'error');
    return;
  }
  const novo = { autor_id: res.data.autor_id, nome_autor: res.data.nome_autor };
  _autoresData.push(novo);
  _autoresData.sort((a, b) => a.nome_autor.localeCompare(b.nome_autor, 'pt-BR'));
  fecharModal('modalNovoAutor');
  if (_novoAutorChipKey) {
    const inp = document.getElementById(_novoAutorChipKey + 'Input');
    if (inp) inp.value = '';
    chipToggle(_novoAutorChipKey, novo.autor_id, novo.nome_autor);
  }
}

/* ---------- Combo select pesquisável com criação rápida (Categoria/Editora, 17/07/2026) ----------
   Diferente do chip-select (autor, multi-seleção com "chips" removíveis),
   Categoria e Editora são seleção única: digitar filtra a lista, clicar
   seleciona e escreve o nome no campo. Um <select> nativo oculto (o mesmo
   que já existia antes) continua sendo a fonte de verdade lida por
   createLivro()/updateLivro() via raw() — este componente só cuida da
   parte visual/pesquisável por cima dele. Igual ao chip-select, mostra
   "+ Criar" quando o termo digitado não bate com nenhum item existente. */
let _categoriasData = [];
let _editorasData = [];
const COMBO_FONTES = {
  categoria: {
    dados: () => _categoriasData,
    idKey: 'categoria_id',
    labelKey: 'nome_categoria',
    rotulo: 'Categoria',
    artigo: 'Nova',
    abrirCriar: (termo, comboKey) => abrirNovaCategoria(termo, comboKey),
  },
  editora: {
    dados: () => _editorasData,
    idKey: 'editora_id',
    labelKey: 'nome_editora',
    rotulo: 'Editora',
    artigo: 'Nova',
    abrirCriar: (termo, comboKey) => abrirNovaEditora(termo, comboKey),
  },
};
// key -> { fonte: 'categoria'|'editora', hiddenSelectId, id, label }
const comboState = {};

function comboInit(key, fonteNome, hiddenSelectId, valorId, valorLabel) {
  comboState[key] = { fonte: fonteNome, hiddenSelectId, id: valorId ? String(valorId) : '', label: valorLabel || '' };
  const inp = document.getElementById(key + 'Input');
  if (!inp) return;
  inp.value = valorLabel || '';
  _comboSyncHidden(key);
  if (!inp._comboBound) {
    inp._comboBound = true;
    inp.addEventListener('input', () => {
      comboState[key].id = '';
      comboState[key].label = inp.value;
      _comboSyncHidden(key);
      _comboRefreshDrop(key);
    });
    inp.addEventListener('focus', () => _comboRefreshDrop(key));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') _comboShowDrop(key, false);
    });
  }
}

function _comboShowDrop(key, show) {
  const drop = document.getElementById(key + 'Drop');
  if (drop) drop.style.display = show ? 'block' : 'none';
}

function _comboRefreshDrop(key) {
  const st = comboState[key];
  const fonte = COMBO_FONTES[st?.fonte];
  const inp = document.getElementById(key + 'Input');
  const drop = document.getElementById(key + 'Drop');
  if (!st || !fonte || !drop) return;
  const dados = fonte.dados();
  const termoOriginal = (inp?.value || '').trim();
  const term = termoOriginal.toLowerCase();
  const filtrados = dados.filter((d) => !term || String(d[fonte.labelKey]).toLowerCase().includes(term)).slice(0, 30);
  const TICK =
    '<svg viewBox="0 0 10 7" fill="none" class="chip-tick"><polyline stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="1,3.5 3.5,6 9,1"/></svg>';
  const listaHTML = !filtrados.length
    ? `<div class="chip-empty">Nenhuma ${fonte.rotulo.toLowerCase()} encontrada.</div>`
    : filtrados
        .map((d) => {
          const id = String(d[fonte.idKey]);
          const nome = sanitize(d[fonte.labelKey]);
          const isSel = st.id === id;
          return `<div class="chip-option${isSel ? ' selected' : ''}" onclick="comboSelecionar('${key}','${id}','${jsAttr(d[fonte.labelKey])}')">
                <span class="chip-check">${isSel ? TICK : ''}</span>${nome}</div>`;
        })
        .join('');
  const existeExato = dados.some((d) => String(d[fonte.labelKey]).toLowerCase() === term);
  const criarLabel = termoOriginal ? `+ Criar "${sanitize(termoOriginal)}"` : `+ ${fonte.artigo} ${fonte.rotulo}`;
  const criarHTML = existeExato
    ? ''
    : `<div class="chip-option-divider"></div><div class="chip-option chip-option-criar" onclick="_comboAbrirCriar('${key}')">${criarLabel}</div>`;
  drop.innerHTML = listaHTML + criarHTML;
  drop.style.display = 'block';
}

function comboSelecionar(key, id, nome) {
  const st = comboState[key];
  if (!st) return;
  st.id = String(id);
  st.label = nome;
  const inp = document.getElementById(key + 'Input');
  if (inp) inp.value = nome;
  _comboSyncHidden(key);
  _comboShowDrop(key, false);
}

function _comboSyncHidden(key) {
  const st = comboState[key];
  if (!st) return;
  const sel = document.getElementById(st.hiddenSelectId);
  if (!sel) return;
  sel.value = st.id || '';
}

function _comboAbrirCriar(key) {
  const st = comboState[key];
  const fonte = COMBO_FONTES[st?.fonte];
  if (!st || !fonte) return;
  const inp = document.getElementById(key + 'Input');
  const termo = (inp?.value || '').trim();
  _comboShowDrop(key, false);
  fonte.abrirCriar(termo, key);
}

/* ---------- Nova Categoria (criação rápida, 17/07/2026) ---------- */
let _novaCategoriaComboKey = null;
function abrirNovaCategoria(termo, comboKey) {
  _novaCategoriaComboKey = comboKey;
  document.getElementById('novaCategoriaNome').value = termo || '';
  document.getElementById('novaCategoriaDescricao').value = '';
  const a = document.getElementById('novaCategoriaAlert');
  if (a) a.innerHTML = '';
  abrirModal('modalNovaCategoria');
  setTimeout(() => document.getElementById('novaCategoriaNome')?.focus(), 60);
}
async function criarCategoriaRapida() {
  if (pendingOp) return;
  const nome = val('novaCategoriaNome');
  if (!nome) {
    showAlert('novaCategoriaAlert', 'Informe o nome da categoria.', 'error');
    return;
  }
  const descricao = val('novaCategoriaDescricao') || null;
  pendingOp = true;
  const btn = document.getElementById('btnCriarCategoria');
  btn.disabled = true;
  const res = await CatalogoService.criarCategoria(nome, descricao);
  btn.disabled = false;
  pendingOp = false;
  if (!res.ok) {
    showAlert('novaCategoriaAlert', res.message, 'error');
    return;
  }
  const nova = { categoria_id: res.data.categoria_id, nome_categoria: res.data.nome_categoria };
  _categoriasData.push(nova);
  _categoriasData.sort((a, b) => a.nome_categoria.localeCompare(b.nome_categoria, 'pt-BR'));
  fecharModal('modalNovaCategoria');
  if (_novaCategoriaComboKey) comboSelecionar(_novaCategoriaComboKey, nova.categoria_id, nova.nome_categoria);
  // Mantém o filtro de Categoria da tela de Livros em sincronia.
  const filtCatEl = document.getElementById('livroFiltroCategoria');
  if (filtCatEl) {
    filtCatEl.innerHTML =
      '<option value="">Categoria</option>' +
      _categoriasData.map((c) => `<option value="${c.categoria_id}">${sanitize(c.nome_categoria)}</option>`).join('');
    cselSyncFromHidden('cselLivroCategoria');
  }
}

/* ---------- Nova Editora (criação rápida, 17/07/2026) ---------- */
let _novaEditoraComboKey = null;
function abrirNovaEditora(termo, comboKey) {
  _novaEditoraComboKey = comboKey;
  document.getElementById('novaEditoraNome').value = termo || '';
  document.getElementById('novaEditoraSite').value = '';
  document.getElementById('novaEditoraCidade').value = '';
  const a = document.getElementById('novaEditoraAlert');
  if (a) a.innerHTML = '';
  abrirModal('modalNovaEditora');
  setTimeout(() => document.getElementById('novaEditoraNome')?.focus(), 60);
}
async function criarEditoraRapida() {
  if (pendingOp) return;
  const nome = val('novaEditoraNome');
  if (!nome) {
    showAlert('novaEditoraAlert', 'Informe o nome da editora.', 'error');
    return;
  }
  const site = val('novaEditoraSite') || null;
  const cidade = val('novaEditoraCidade') || null;
  pendingOp = true;
  const btn = document.getElementById('btnCriarEditora');
  btn.disabled = true;
  const res = await CatalogoService.criarEditora(nome, site, cidade);
  btn.disabled = false;
  pendingOp = false;
  if (!res.ok) {
    showAlert('novaEditoraAlert', res.message, 'error');
    return;
  }
  const nova = { editora_id: res.data.editora_id, nome_editora: res.data.nome_editora };
  _editorasData.push(nova);
  _editorasData.sort((a, b) => a.nome_editora.localeCompare(b.nome_editora, 'pt-BR'));
  fecharModal('modalNovaEditora');
  if (_novaEditoraComboKey) comboSelecionar(_novaEditoraComboKey, nova.editora_id, nova.nome_editora);
  // Mantém o filtro de Editora da tela de Livros em sincronia.
  const filtEdEl = document.getElementById('livroFiltroEditora');
  if (filtEdEl) {
    filtEdEl.innerHTML =
      '<option value="">Editora</option>' +
      _editorasData.map((e) => `<option value="${e.editora_id}">${sanitize(e.nome_editora)}</option>`).join('');
    cselSyncFromHidden('cselLivroEditora');
  }
}

/* ===== SELECT ESTILIZADO — troca a lista nativa do sistema em todos os <select> =====
 * O <select> continua no DOM (valor, onchange, disabled e display seguem valendo para o
 * resto do código); só a aparência e a lista aberta passam a ser do tema. */
function estilizarSelect(sel) {
  const wrap = document.createElement('div');
  wrap.className = 'csel-wrap csel-auto';
  sel.parentNode.insertBefore(wrap, sel);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'csel-trigger';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML =
    '<span class="csel-label"></span><svg class="csel-arrow" viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1,1 6,7 11,1" /></svg>';
  const panel = document.createElement('div');
  panel.className = 'csel-panel';
  panel.setAttribute('role', 'listbox');
  panel.style.display = 'none';
  wrap.append(btn, panel, sel);
  sel.classList.add('csel-nativo');
  sel.tabIndex = -1;
  const lbl = sel.id ? document.querySelector(`label[for="${sel.id}"]`) : null;
  const nome = sel.getAttribute('aria-label') || lbl?.textContent?.trim();
  if (nome) btn.setAttribute('aria-label', nome);

  let ativo = -1;
  const label = btn.querySelector('.csel-label');
  const sync = () => {
    label.textContent = sel.options[sel.selectedIndex]?.text || '';
    btn.disabled = sel.disabled;
    wrap.style.display = sel.style.display === 'none' ? 'none' : '';
  };
  const fechar = () => {
    panel.style.display = 'none';
    wrap.classList.remove('csel-open');
    btn.setAttribute('aria-expanded', 'false');
  };
  const escolher = (i) => {
    fechar();
    btn.focus();
    if (i === sel.selectedIndex) return;
    sel.selectedIndex = i;
    sync();
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const marcarAtivo = (i) => {
    ativo = i;
    [...panel.children].forEach((d, j) => d.classList.toggle('csel-ativo', j === i));
    panel.children[i]?.scrollIntoView({ block: 'nearest' });
  };
  const abrir = () => {
    document.querySelectorAll('.csel-wrap.csel-open').forEach((w) => {
      w.querySelector('.csel-panel').style.display = 'none';
      w.classList.remove('csel-open');
      w.querySelector('.csel-trigger')?.setAttribute('aria-expanded', 'false');
    });
    panel.innerHTML = '';
    [...sel.options].forEach((o, i) => {
      const d = document.createElement('div');
      d.className = 'csel-option' + (i === sel.selectedIndex ? ' csel-selected' : '');
      d.setAttribute('role', 'option');
      d.setAttribute('aria-selected', String(i === sel.selectedIndex));
      if (o.disabled) d.setAttribute('aria-disabled', 'true');
      else d.onclick = () => escolher(i);
      d.textContent = o.text;
      panel.appendChild(d);
    });
    panel.style.display = 'block';
    wrap.classList.add('csel-open');
    btn.setAttribute('aria-expanded', 'true');
    marcarAtivo(Math.max(sel.selectedIndex, 0));
  };
  btn.onclick = () => (wrap.classList.contains('csel-open') ? fechar() : abrir());
  btn.addEventListener('keydown', (e) => {
    const aberto = wrap.classList.contains('csel-open');
    const n = sel.options.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      if (aberto) marcarAtivo(Math.min(n - 1, Math.max(0, ativo + passo)));
      else if (n) escolher(Math.min(n - 1, Math.max(0, sel.selectedIndex + passo)));
    } else if ((e.key === 'Enter' || e.key === ' ') && aberto) {
      e.preventDefault();
      if (ativo >= 0 && !sel.options[ativo]?.disabled) escolher(ativo);
    } else if (e.key === 'Escape' && aberto) {
      e.preventDefault();
      e.stopPropagation();
      fechar();
    } else if (e.key === 'Tab' && aberto) fechar();
  });

  // O código atribui sel.value / selectedIndex direto (sem evento); o rótulo precisa acompanhar.
  for (const prop of ['value', 'selectedIndex']) {
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
    Object.defineProperty(sel, prop, {
      get: () => d.get.call(sel),
      set: (v) => {
        d.set.call(sel, v);
        sync();
      },
    });
  }
  sel.focus = () => btn.focus();
  sel.addEventListener('change', sync);
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true });
  sync();
}

function estilizarSelects(raiz = document) {
  raiz.querySelectorAll('select:not([multiple])').forEach((sel) => {
    if (sel.closest('.csel-wrap') || sel.style.display === 'none') return;
    estilizarSelect(sel);
  });
}
