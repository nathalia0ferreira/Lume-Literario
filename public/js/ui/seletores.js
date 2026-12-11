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
