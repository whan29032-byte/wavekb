/* Accessible grouped interval picker; only the preference is kept on this device. */
(() => {
  'use strict';
  const storageKey = 'wavekb-chart-period-favorites-v1';
  function mount(onChoose) {
    const { groups, get } = window.WaveKBPeriods;
    const trigger = document.getElementById('period');
    const panel = document.getElementById('period-menu');
    const shortcut = document.getElementById('period-favorites');
    const list = document.getElementById('period-options');
    const sourceNote = document.getElementById('period-source-note');
    const items = new Map(), ordered = groups.flatMap(({ rows }) => rows);
    let favorite = new Set(), active = '1m', supported = () => true;
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
      if (Array.isArray(stored)) favorite = new Set(stored.filter((id) => get(id)));
    } catch (_) { /* preference unavailable in a private/embedded context */ }
    const button = (text, className) => {
      const item = document.createElement('button'); item.type = 'button'; item.className = className; item.textContent = text;
      return item;
    };
    function shortcuts() {
      shortcut.replaceChildren(...ordered.filter(({ id }) => favorite.has(id) && supported(id)).map(({ id, label, short }) => {
        const quick = button(short, 'period-favorite');
        quick.setAttribute('aria-label', label); quick.setAttribute('aria-pressed', String(id === active));
        quick.dataset.period = id;
        quick.addEventListener('click', () => choose(id, false));
        return quick;
      }));
      shortcut.hidden = shortcut.children.length === 0;
    }
    function markStar(row, star) {
      const checked = favorite.has(row.id);
      star.textContent = checked ? '★' : '☆';
      star.setAttribute('aria-pressed', String(checked));
      star.setAttribute('aria-label', (checked ? '取消收藏 ' : '收藏 ') + row.label);
    }
    function close(restoreFocus = false) {
      if (panel.hidden) return;
      panel.hidden = true; trigger.setAttribute('aria-expanded','false');
      if (restoreFocus) trigger.focus();
    }
    function focus(id) {
      const control = items.get(id)?.pick;
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function open() {
      panel.hidden = false; trigger.setAttribute('aria-expanded','true');
      focus(active);
    }
    function choose(id, restoreFocus) { if (!supported(id)) return; close(restoreFocus); onChoose(id); }
    for (const group of groups) {
      const section = document.createElement('div'); section.className = 'period-group'; section.setAttribute('role','group');
      section.setAttribute('aria-label', group.label);
      const label = document.createElement('h3'); label.textContent = group.label; section.append(label);
      for (const row of group.rows) {
        const shell = document.createElement('div'); shell.className = 'period-row';
        const pick = button(row.label, 'period-choice'), star = button('', 'period-star');
        pick.dataset.period = row.id; markStar(row, star);
        pick.addEventListener('click', () => choose(row.id, true));
        star.addEventListener('click', () => {
          if (favorite.has(row.id)) favorite.delete(row.id); else favorite.add(row.id);
          try { window.localStorage.setItem(storageKey, JSON.stringify([...favorite])); } catch (_) { /* keep for this visit */ }
          markStar(row, star); shortcuts();
        });
        items.set(row.id, { pick, shell, star }); shell.append(pick, star); section.append(shell);
      }
      list.append(section);
    }
    function setActive(id) {
      const row = get(id); if (!row) return;
      active = id;
      trigger.querySelector('span').textContent = row.short;
      trigger.setAttribute('aria-label', '周期：' + row.label);
      items.forEach(({ pick }, key) => pick.setAttribute('aria-pressed', String(key === id)));
      for (const quick of shortcut.children) quick.setAttribute('aria-pressed', String(quick.dataset.period === id));
    }
    function setSupported(check) {
      supported = check;
      let missing = false;
      items.forEach(({ pick, star }, id) => {
        pick.disabled = star.disabled = !supported(id);
        missing ||= pick.disabled;
      });
      sourceNote.hidden = !missing;
      shortcuts();
    }
    trigger.addEventListener('click', () => panel.hidden ? open() : close(true));
    trigger.addEventListener('keydown', (event) => {
      if (!panel.hidden || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
      event.preventDefault(); open();
    });
    panel.addEventListener('keydown', (event) => {
      const available = ordered.filter(({ id }) => supported(id));
      const index = available.findIndex(({ id }) => items.get(id).shell.contains(event.target));
      if (index < 0) return;
      const next = { ArrowDown: (index + 1) % available.length, ArrowUp: (index - 1 + available.length) % available.length,
        Home: 0, End: available.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault(); focus(available[next].id);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); close(true); }
    });
    document.addEventListener('pointerdown', (event) => {
      if (!trigger.contains(event.target) && !panel.contains(event.target)) close();
    });
    shortcuts(); setActive(active);
    return { get active() { return active; }, setActive, setSupported };
  }
  window.WaveKBPeriodMenu = { mount };
})();
