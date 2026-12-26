/* ============================================================
   NAVEGAÇÃO — troca a <section> ativa; o conteúdo é montado pelo React (src/main.tsx).
   ============================================================ */
// dados: valores iniciais para uma tela React (ex.: leitor já escolhido vindo de outra tela).
function showSection(id, btn, dados) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((t) => {
    t.classList.remove('active');
    t.removeAttribute('aria-current');
  });
  document.getElementById(id).classList.add('active');
  sessionStorage.setItem('lume:pagina', id);
  if (btn) {
    btn.classList.add('active');
    btn.setAttribute('aria-current', 'page');
  }
  window.scrollTo(0, 0);
  // Fecha sidebar no mobile após navegar
  if (window.innerWidth <= 900) {
    document.getElementById('sidebar').classList.add('collapsed');
  }
  // Todas as telas são React; a promise fica para quem aguarda a navegação.
  window.lumeReact?.montar(id, dados);
  return Promise.resolve();
}
