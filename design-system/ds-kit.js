// Static kit of the design system 2.3: draws the ds- tags of an HTML mock from their inputs, and
// shows the mock's states (section 7 of README.md). A mock declares its states in
// <meta name="mock-states" content="a b c">; an element with data-when="a c" shows only in those
// states; the URL hash names the state (#b), the first one by default; ?render hides the state
// bar. When done the kit sets <html data-ds-kit="ready">, and data-ds-kit-problems lists what it
// could not draw: an unknown ds- tag, a state used but not declared, a state declared but unused.
(function () {
  'use strict';
  var COMPONENTS = ['ds-page-layout', 'ds-button', 'ds-form-field', 'ds-table', 'ds-status-badge', 'ds-dialog'];
  var root = document.documentElement;
  var problems = [];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function attr(node, name) {
    return node.getAttribute(name);
  }
  function has(node, name) {
    return node.hasAttribute(name) && node.getAttribute(name) !== 'false';
  }
  function button(label, variant, extra) {
    var b = el('ds-button', null, label);
    if (variant) b.setAttribute('variant', variant);
    if (extra) b.setAttribute(extra, '');
    return b;
  }
  function slot(layout, name) {
    return layout.querySelector(':scope > [slot="' + name + '"]');
  }

  function drawPageLayout(layout) {
    var app = document.querySelector('meta[name="application-title"]');
    var header = el('header', 'ds-kit-header', app ? app.content : 'Application');
    var main = el('main', 'ds-kit-main');
    var crumbs = attr(layout, 'breadcrumbs');
    if (crumbs || has(layout, 'backlink')) {
      var nav = el('nav', 'ds-kit-crumbs', (has(layout, 'backlink') ? '‹ Back   ' : '') + (crumbs || ''));
      main.appendChild(nav);
    }
    var head = el('div', 'ds-kit-head');
    head.appendChild(el('h1', null, attr(layout, 'pagetitle') || ''));
    var actions = slot(layout, 'actions');
    if (actions) head.appendChild(actions);
    main.appendChild(head);
    ['filters', 'message', 'content'].forEach(function (name) {
      var part = slot(layout, name);
      if (part) main.appendChild(part);
    });
    layout.prepend(header, main);
  }

  function drawButton(b) {
    if (has(b, 'loading')) b.prepend(el('span', 'ds-kit-glyph', '◌'));
    else if (attr(b, 'icon')) b.prepend(el('span', 'ds-kit-glyph', '●'));
    if (b.textContent.trim() === '' && attr(b, 'arialabel')) b.title = attr(b, 'arialabel');
  }

  function drawFormField(field) {
    var type = attr(field, 'type') || 'text';
    var value = field.textContent.trim();
    field.textContent = '';
    var label = (attr(field, 'label') || '') + (has(field, 'required') ? ' (required)' : '');
    field.appendChild(el('span', 'ds-kit-label', label));
    var control = el('span', 'ds-kit-control');
    control.appendChild(el('span', 'ds-kit-value', value));
    if (type === 'amount' && attr(field, 'currency'))
      control.appendChild(el('span', 'ds-kit-suffix', attr(field, 'currency')));
    if (type === 'select' && !has(field, 'readonly')) control.appendChild(el('span', 'ds-kit-suffix', '▾'));
    if (type === 'date' && !has(field, 'readonly')) control.appendChild(el('span', 'ds-kit-suffix', '▦'));
    field.appendChild(control);
    if (attr(field, 'data-error')) field.appendChild(el('span', 'ds-kit-error', attr(field, 'data-error')));
    else if (attr(field, 'hint')) field.appendChild(el('span', 'ds-kit-hint', attr(field, 'hint')));
  }

  function drawTable(table) {
    var inner = table.querySelector('table');
    if (attr(table, 'caption')) table.prepend(el('span', 'ds-kit-caption', attr(table, 'caption')));
    if (attr(table, 'error')) {
      if (inner) inner.remove();
      var box = el('div', 'ds-kit-table-state ds-kit-table-error');
      box.appendChild(el('p', null, attr(table, 'error')));
      box.appendChild(el('p', null, (attr(table, 'caption') || 'The list') + ' could not be loaded.'));
      box.appendChild(button('Retry', 'secondary'));
      table.appendChild(box);
      return;
    }
    var body = inner && inner.tBodies[0];
    var columns = inner && inner.tHead ? inner.tHead.rows[0].cells.length : 1;
    if (has(table, 'loading') && inner) {
      var skeleton = inner.createTBody();
      for (var r = 0; r < 3; r++) {
        var row = skeleton.insertRow();
        row.className = 'ds-kit-skeleton';
        for (var c = 0; c < columns; c++) row.insertCell();
      }
      if (body) body.remove();
    } else if (!body || body.rows.length === 0) {
      table.appendChild(el('div', 'ds-kit-table-state', attr(table, 'emptymessage') || 'No items match'));
    }
    var total = Number(attr(table, 'totalitems'));
    if (total > 50) {
      var size = Number(attr(table, 'pagesize')) || 50;
      table.appendChild(
        el(
          'div',
          'ds-kit-paginator',
          'Items per page: ' + size + '    1 – ' + size + ' of ' + total.toLocaleString('en') + '    ‹  ›',
        ),
      );
    }
  }

  function drawDialog(dialog) {
    var box = el('div', 'ds-kit-dialog');
    box.appendChild(el('h2', null, attr(dialog, 'title') || ''));
    if (attr(dialog, 'message')) box.appendChild(el('p', null, attr(dialog, 'message')));
    while (dialog.firstChild) box.appendChild(dialog.firstChild);
    var processing = has(dialog, 'processing');
    var cancel = button(attr(dialog, 'cancellabel') || 'Cancel', 'secondary', processing ? 'disabled' : null);
    if (!processing && (attr(dialog, 'kind') || 'confirmation') === 'confirmation')
      cancel.setAttribute('data-focus', '');
    var confirm = button(
      attr(dialog, 'confirmlabel') || '',
      attr(dialog, 'confirmvariant') || 'primary',
      processing ? 'loading' : null,
    );
    drawButton(confirm);
    var actions = el('div', 'ds-kit-dialog-actions');
    actions.append(cancel, confirm);
    box.appendChild(actions);
    dialog.appendChild(box);
  }

  function checkTags() {
    var all = document.body.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var tag = all[i].localName;
      if (tag.indexOf('ds-') === 0 && COMPONENTS.indexOf(tag) === -1) {
        all[i].classList.add('ds-kit-unknown');
        all[i].setAttribute('data-ds-kit-tag', tag);
        problems.push('unknown tag ' + tag);
      }
    }
  }

  function states() {
    var meta = document.querySelector('meta[name="mock-states"]');
    var declared = meta ? meta.content.split(/\s+/).filter(Boolean) : [];
    var used = {};
    document.querySelectorAll('[data-when]').forEach(function (node) {
      node
        .getAttribute('data-when')
        .split(/\s+/)
        .filter(Boolean)
        .forEach(function (s) {
          used[s] = true;
          if (declared.indexOf(s) === -1) problems.push('state ' + s + ' is used but not declared');
        });
    });
    declared.forEach(function (s) {
      if (!used[s]) problems.push('state ' + s + ' is declared but unused');
    });
    return declared;
  }

  function showStates(declared) {
    if (new URLSearchParams(location.search).has('render')) root.classList.add('ds-kit-render');
    var bar = el('nav', 'ds-kit-bar');
    document.body.appendChild(bar);
    function apply() {
      var current = decodeURIComponent(location.hash.slice(1)) || declared[0];
      document.querySelectorAll('[data-when]').forEach(function (node) {
        node.classList.toggle('ds-kit-on', node.getAttribute('data-when').split(/\s+/).indexOf(current) !== -1);
      });
      bar.textContent = 'State: ';
      declared.forEach(function (s) {
        var link = el('a', null, s);
        link.href = '#' + s;
        if (s === current) link.setAttribute('aria-current', 'true');
        bar.appendChild(link);
      });
      root.setAttribute('data-ds-kit-state', current || '');
    }
    addEventListener('hashchange', apply);
    apply();
  }

  checkTags();
  document.querySelectorAll('ds-dialog').forEach(drawDialog);
  document.querySelectorAll('ds-page-layout').forEach(drawPageLayout);
  document.querySelectorAll('ds-form-field').forEach(drawFormField);
  document.querySelectorAll('ds-table').forEach(drawTable);
  document.querySelectorAll('ds-button').forEach(function (b) {
    if (!b.querySelector('.ds-kit-glyph')) drawButton(b);
  });
  showStates(states());
  if (problems.length > 0) root.setAttribute('data-ds-kit-problems', problems.join('; '));
  root.setAttribute('data-ds-kit', 'ready');
})();
