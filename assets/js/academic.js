// Publication topics enhance the server-rendered list; all entries remain readable without JavaScript.
document.querySelectorAll('[data-publication-filters]').forEach(bar => {
  const container = document.querySelector('[data-publication-groups]');
  if (!container) return;
  bar.hidden = false;
  bar.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
    const topic = button.dataset.topic;
    bar.querySelectorAll('button').forEach(other => {
      const active = other === button;
      other.classList.toggle('active', active);
      other.setAttribute('aria-pressed', String(active));
    });
    container.querySelectorAll('[data-publication-id]').forEach(item => {
      item.hidden = topic !== 'all' && item.dataset.topic !== topic;
    });
    container.querySelectorAll('.publication-group').forEach(group => {
      group.hidden = !Array.from(group.querySelectorAll('[data-publication-id]')).some(item => !item.hidden);
    });
  }));
});
