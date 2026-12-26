/* Utilitários do front antigo que restou (login e cabeçalho). */
function sanitize(v) {
  if (v == null) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showAlert(id, msg, type = 'success') {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = `<div class="alert alert-${type}" role="alert">${sanitize(msg)}</div>`;
  setTimeout(() => {
    if (el) el.innerHTML = '';
  }, 5000);
}
