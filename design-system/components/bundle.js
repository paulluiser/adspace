/* @ds-bundle: {"format":4,"namespace":"InfoDotNet","components":[{"name":"Button"},{"name":"SegmentedControl"},{"name":"Switch"},{"name":"StatusPill"},{"name":"GroupedList"},{"name":"ListRow"},{"name":"TextField"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }
  function omit(o, keys) { var r = {}; for (var k in o) if (keys.indexOf(k) < 0) r[k] = o[k]; return r; }

  function Button(p) {
    var variant = p.variant || 'gray', size = p.size || 'md';
    return h('button', Object.assign({ type: 'button' }, omit(p, ['variant', 'size', 'className', 'icon', 'children']), {
      className: cx('ds-btn', 'ds-btn-' + variant, size !== 'md' && 'ds-btn-' + size, p.icon && !p.children && 'ds-btn-icon', p.className)
    }), p.icon || null, p.children);
  }

  function SegmentedControl(p) {
    return h('div', { className: 'ds-seg', role: 'group', 'aria-label': p.label }, p.options.map(function (o) {
      return h('button', { key: o.value, type: 'button', 'aria-pressed': o.value === p.value ? 'true' : 'false', onClick: function () { p.onChange && p.onChange(o.value); } }, o.label);
    }));
  }

  function Switch(p) {
    return h('label', { className: 'ds-switch' },
      h('input', { type: 'checkbox', role: 'switch', checked: !!p.checked, onChange: function (e) { p.onChange && p.onChange(e.target.checked); } }),
      p.label ? h('span', null, p.label) : null);
  }

  var STATUS_LABEL = { online: 'Online', warning: 'Warning', offline: 'Offline', idle: 'Not paired' };
  function StatusPill(p) {
    var s = p.status || 'idle';
    return h('span', { className: cx('ds-pill', 'ds-pill-' + s) }, p.children || STATUS_LABEL[s]);
  }

  function GroupedList(p) {
    return h('section', { className: 'ds-group' },
      p.header ? h('div', { className: 'ds-group-header' }, p.header) : null,
      h('div', { className: 'ds-group-body' }, p.children),
      p.footer ? h('div', { className: 'ds-group-footer' }, p.footer) : null);
  }

  var chevron = h('svg', { className: 'ds-row-chevron', viewBox: '0 0 8 14', fill: 'none', 'aria-hidden': 'true' },
    h('path', { d: 'M1.5 1.5 6.5 7l-5 5.5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }));

  function ListRow(p) {
    var tag = p.onClick ? 'button' : 'div';
    return h(tag, { className: 'ds-row', onClick: p.onClick, type: p.onClick ? 'button' : undefined },
      p.leading || null,
      h('div', { className: 'ds-row-main' },
        h('span', { className: 'ds-row-title' }, p.title),
        p.subtitle ? h('span', { className: 'ds-row-sub' }, p.subtitle) : null),
      p.detail != null ? h('span', { className: 'ds-row-detail' }, p.detail) : null,
      p.accessory || null,
      p.onClick ? chevron : null);
  }

  var fieldSeq = 0;
  function TextField(p) {
    var ref = React.useRef(null);
    if (!ref.current) ref.current = p.id || 'ds-field-' + (++fieldSeq);
    var rest = omit(p, ['label', 'multiline', 'id']);
    return h('div', { className: 'ds-field' },
      p.label ? h('label', { className: 'ds-field-label', htmlFor: ref.current }, p.label) : null,
      h(p.multiline ? 'textarea' : 'input', Object.assign({ id: ref.current, className: 'ds-input' }, rest)));
  }

  window.InfoDotNet = Object.assign(window.InfoDotNet || {}, {
    Button: Button, SegmentedControl: SegmentedControl, Switch: Switch, StatusPill: StatusPill,
    GroupedList: GroupedList, ListRow: ListRow, TextField: TextField
  });
})();
