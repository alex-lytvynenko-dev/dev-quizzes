// Turns a text area into a small editor: line numbers, and Enter keeps the indentation.
export function editor(area, onChange, { step = '  ', opens = /[:{[(]\s*$/ } = {}) {
  const lines = document.createElement('div');
  lines.className = 'lines';
  lines.setAttribute('aria-hidden', 'true');
  area.before(lines);
  const refresh = () => {
    lines.textContent = area.value.split('\n').map((_, i) => i + 1).join('\n');
    lines.scrollTop = area.scrollTop;
  };
  area.addEventListener('input', () => { refresh(); onChange(area.value); });
  area.addEventListener('scroll', () => { lines.scrollTop = area.scrollTop; });
  area.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const before = area.value.slice(0, area.selectionStart).split('\n').at(-1);
    const indent = before.match(/^ */)[0] + (opens.test(before) ? step : '');
    if (!indent) return;
    e.preventDefault();
    // execCommand keeps the browser's undo working.
    if (!document.execCommand('insertText', false, `\n${indent}`)) {
      area.setRangeText(`\n${indent}`, area.selectionStart, area.selectionEnd, 'end');
      area.dispatchEvent(new Event('input'));
    }
  });
  refresh();
  return { refresh };
}
