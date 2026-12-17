// 화면 위 창 (HTML). 사용자 글은 반드시 esc()로 — 다른 사람이 올린 글이 스크립트로 돌면 안 됨.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);

let onClose = null;
export function showModal(html, { wide = false, closable = true, close } = {}) {
  const m = $('modal');
  m.querySelector('.body').innerHTML = html;
  m.querySelector('.card').classList.toggle('wide', wide);
  m.querySelector('.close').classList.toggle('hidden', !closable);
  m.dataset.closable = closable ? '1' : '';
  onClose = close || null;
  m.classList.remove('hidden');
  return m.querySelector('.body');
}
export function hideModal() {
  const m = $('modal'); m.classList.add('hidden'); m.querySelector('.body').innerHTML = '';
  const f = onClose; onClose = null; if (f) f();
}
export const modalOpen = () => !$('modal').classList.contains('hidden');
if ($('modal')) {  // 카페 화면에만 있음 (관리자 화면은 esc만 씀)
  document.querySelector('#modal .close').onclick = hideModal;
  $('modal').onclick = e => { if (e.target.id === 'modal' && $('modal').dataset.closable) hideModal(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalOpen() && $('modal').dataset.closable) hideModal(); });
}

// 폼 하나 짜기: fields = [{name,label,type,placeholder,value,max}]
export function form(fields, submitLabel) {
  return `<form class="f">${fields.map(f => `<label>${esc(f.label)}${f.type === 'textarea'
    ? `<textarea name="${f.name}" rows="3" maxlength="${f.max || 500}" placeholder="${esc(f.placeholder || '')}">${esc(f.value || '')}</textarea>`
    : `<input name="${f.name}" type="${f.type || 'text'}" maxlength="${f.max || 200}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} placeholder="${esc(f.placeholder || '')}" value="${esc(f.value || '')}" ${f.required ? 'required' : ''}>`}</label>`).join('')}
    <div class="err"></div><button class="px" type="submit">${esc(submitLabel)}</button></form>`;
}
export function bindForm(root, handler) {
  const f = root.querySelector('form.f'), err = f.querySelector('.err'), btn = f.querySelector('button[type=submit]');
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try { await handler(Object.fromEntries(new FormData(f))); }
    catch (x) { err.textContent = x.message.replace(/^.*?:\s*/, '') || '잠깐 문제가 생겼어요'; }
    finally { btn.disabled = false; }
  };
  f.querySelector('input,textarea')?.focus();
}
