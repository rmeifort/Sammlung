/*
 * Popup-Menüs im macOS-Stil als Ersatz für <select>.
 * Das <select> bleibt (unsichtbar) im DOM und ist weiterhin die Quelle der
 * Wahrheit: Auswahl im Menü setzt select.value und löst "change" aus;
 * Setzen von select.value per Skript aktualisiert die Schaltfläche.
 * Wie in macOS liegt der gewählte Eintrag beim Öffnen genau über der Schaltfläche.
 */
(function () {
  'use strict';
  var valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  var openMenu = null; // {menu, button, select, index, close}

  function enhance(select) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'popupButton';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    var label = document.createElement('span');
    label.className = 'popupLabel';
    button.appendChild(label);
    select.classList.add('nativeSelect');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.parentNode.insertBefore(button, select.nextSibling);

    function update() {
      var opt = select.options[select.selectedIndex];
      label.textContent = opt ? opt.textContent : '';
    }
    // Wertänderungen per Skript (z. B. Einstellungen laden) mitbekommen
    Object.defineProperty(select, 'value', {
      configurable: true,
      get: function () { return valueDesc.get.call(this); },
      set: function (v) { valueDesc.set.call(this, v); update(); }
    });
    select.addEventListener('change', update);
    update();

    button.addEventListener('click', function (e) {
      e.preventDefault();
      if (openMenu && openMenu.select === select) { closeMenu(); return; }
      show(select, button);
    });
    button.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        show(select, button);
      }
    });
    // Klick auf die Beschriftung der Zeile öffnet das Menü wie in den Systemeinstellungen
    var row = select.closest('label');
    if (row) row.addEventListener('click', function (e) {
      if (e.target === row || e.target.tagName === 'SPAN' && !button.contains(e.target)) {
        e.preventDefault();
        button.focus();
      }
    });
  }

  function show(select, button) {
    closeMenu();
    var menu = document.createElement('div');
    menu.className = 'macMenu';
    menu.setAttribute('role', 'listbox');
    var items = [];
    Array.prototype.forEach.call(select.options, function (opt, i) {
      var it = document.createElement('div');
      it.className = 'macMenuItem' + (i === select.selectedIndex ? ' checked' : '');
      it.setAttribute('role', 'option');
      it.setAttribute('aria-selected', i === select.selectedIndex ? 'true' : 'false');
      it.textContent = opt.textContent;
      it.addEventListener('pointerenter', function () { setActive(i); });
      it.addEventListener('pointerup', function () { choose(i); });
      menu.appendChild(it);
      items.push(it);
    });
    document.body.appendChild(menu);

    // Position: gewählter Eintrag deckungsgleich über der Schaltfläche
    var r = button.getBoundingClientRect();
    menu.style.minWidth = Math.max(r.width + 16, 120) + 'px';
    var sel = items[select.selectedIndex] || items[0];
    var left = r.left - 14;
    var top = r.top - sel.offsetTop - (sel.offsetHeight - r.height) / 2;
    var mw = menu.offsetWidth, mh = menu.offsetHeight;
    left = Math.max(6, Math.min(left, window.innerWidth - mw - 6));
    top = Math.max(6, Math.min(top, window.innerHeight - mh - 6));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    requestAnimationFrame(function () { menu.classList.add('visible'); });

    var state = { menu: menu, button: button, select: select, index: -1, items: items };
    function setActive(i) {
      if (state.index >= 0 && items[state.index]) items[state.index].classList.remove('active');
      state.index = i;
      if (i >= 0 && items[i]) items[i].classList.add('active');
    }
    var chosen = false;
    function choose(i) {
      if (chosen) return;
      chosen = true;
      var changed = i !== select.selectedIndex;
      // kurzes Aufblinken wie in macOS, dann schließen
      items[i].classList.add('flash');
      setTimeout(function () {
        closeMenu();
        button.focus();
        if (changed) {
          valueDesc.set.call(select, select.options[i].value);
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, 90);
    }
    state.setActive = setActive;
    state.choose = choose;
    openMenu = state;
    button.setAttribute('aria-expanded', 'true');
    button.classList.add('open');
    setActive(select.selectedIndex);
  }

  function closeMenu() {
    if (!openMenu) return;
    var m = openMenu;
    openMenu = null;
    m.button.setAttribute('aria-expanded', 'false');
    m.button.classList.remove('open');
    if (m.menu.parentNode) m.menu.parentNode.removeChild(m.menu);
  }

  // Tastatur im offenen Menü (vor allen anderen Tastenkürzeln abfangen)
  document.addEventListener('keydown', function (e) {
    if (!openMenu) return;
    var n = openMenu.items.length;
    if (e.key === 'ArrowDown') openMenu.setActive((openMenu.index + 1) % n);
    else if (e.key === 'ArrowUp') openMenu.setActive((openMenu.index - 1 + n) % n);
    else if (e.key === 'Home') openMenu.setActive(0);
    else if (e.key === 'End') openMenu.setActive(n - 1);
    else if (e.key === 'Enter' || e.key === ' ') { if (openMenu.index >= 0) openMenu.choose(openMenu.index); }
    else if (e.key === 'Escape' || e.key === 'Tab') { var b = openMenu.button; closeMenu(); b.focus(); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  document.addEventListener('pointerdown', function (e) {
    if (openMenu && !openMenu.menu.contains(e.target) && !openMenu.button.contains(e.target)) closeMenu();
  }, true);
  window.addEventListener('resize', closeMenu);
  window.addEventListener('blur', closeMenu);
  document.addEventListener('scroll', function (e) {
    if (openMenu && !openMenu.menu.contains(e.target)) closeMenu();
  }, true);

  window.MacPopup = {
    enhanceAll: function (root) {
      Array.prototype.forEach.call((root || document).querySelectorAll('select'), enhance);
    },
    close: closeMenu
  };
  window.MacPopup.enhanceAll(document.getElementById('sidebar'));
})();
