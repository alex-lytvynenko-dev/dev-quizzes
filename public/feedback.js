// Opens the feedback box from the link in the footer and sends what is written there.
// Without this script the link writes an email.
addEventListener('click', (e) => {
  const dialog = document.getElementById('feedback');
  if (!dialog?.showModal) return;
  if (e.target.closest?.('.feedback-close')) return dialog.close();
  if (!e.target.closest?.('.feedback-open')) return;
  e.preventDefault();
  dialog.querySelectorAll('[data-status]').forEach((el) => { el.hidden = true; });
  dialog.showModal();
});

addEventListener('submit', async (e) => {
  const form = e.target;
  if (!form.matches('#feedback form')) return;
  e.preventDefault();
  const send = form.querySelector('[type="submit"]');
  const show = (status) => form.querySelectorAll('[data-status]').forEach((el) => { el.hidden = el.dataset.status !== status; });
  show('');
  send.disabled = true;
  let status = 'failed';
  try {
    const response = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), page: location.pathname }),
    });
    if (response.ok) status = 'sent';
    else if (response.status === 429) status = 'wait';
  } catch { /* offline: failed */ }
  // The message stays in the box unless it arrived.
  if (status === 'sent') form.reset();
  show(status);
  send.disabled = false;
});
