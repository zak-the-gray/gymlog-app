/* charts.js — small dependency-free SVG charts.
   Everything is inline SVG so the app still draws with no network. */
(function (w) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  function el(n, a) {
    var e = document.createElementNS(NS, n);
    for (var k in a) if (a[k] !== null && a[k] !== undefined) e.setAttribute(k, a[k]);
    return e;
  }

  function niceMax(v) {
    if (v <= 0) return 10;
    var mag = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / mag;
    var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return step * mag;
  }

  function fmt(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return String(Math.round(n));
  }

  /**
   * Area + line trend.
   * points: [{x: Date|number, y: number, label: string}]
   * opts: {height, accent, onPick(i)}
   */
  function trend(points, opts) {
    opts = opts || {};
    var W = 320, H = opts.height || 150;
    var padL = 34, padR = 8, padT = 12, padB = 22;
    var iw = W - padL - padR, ih = H - padT - padB;

    var svg = el('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      role: 'img',
      'aria-label': opts.label || 'Trend'
    });

    if (!points.length) {
      svg.appendChild(el('text', {
        x: W / 2, y: H / 2, 'text-anchor': 'middle',
        fill: '#8B95A2', 'font-size': 11, 'font-family': 'var(--sans)'
      })).textContent = 'No sessions in this window';
      return svg;
    }

    var max = niceMax(Math.max.apply(null, points.map(function (p) { return p.y; })));
    var n = points.length;
    var X = function (i) { return padL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw); };
    var Y = function (v) { return padT + ih - (v / max) * ih; };

    // grid + y labels
    [0, 0.5, 1].forEach(function (t) {
      var y = padT + ih - t * ih;
      svg.appendChild(el('line', {
        x1: padL, y1: y, x2: W - padR, y2: y,
        stroke: '#E4E8ED', 'stroke-width': 1,
        'stroke-dasharray': t === 0 ? null : '2 4'
      }));
      var tx = el('text', {
        x: padL - 7, y: y + 3.5, 'text-anchor': 'end',
        fill: '#8B95A2', 'font-size': 9,
        'font-family': 'ui-monospace, Menlo, monospace'
      });
      tx.textContent = fmt(max * t);
      svg.appendChild(tx);
    });

    var accent = opts.accent || '#D93B22';
    var gid = 'ga' + Math.random().toString(36).slice(2, 8);
    var defs = el('defs');
    var lg = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
    lg.appendChild(el('stop', { offset: '0', 'stop-color': accent, 'stop-opacity': '.30' }));
    lg.appendChild(el('stop', { offset: '1', 'stop-color': accent, 'stop-opacity': '0' }));
    defs.appendChild(lg);
    svg.appendChild(defs);

    var d = '', area = '';
    points.forEach(function (p, i) {
      d += (i ? ' L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1);
    });
    area = d + ' L' + X(n - 1).toFixed(1) + ' ' + (padT + ih) +
               ' L' + X(0).toFixed(1) + ' ' + (padT + ih) + ' Z';

    svg.appendChild(el('path', { d: area, fill: 'url(#' + gid + ')' }));
    svg.appendChild(el('path', {
      d: d, fill: 'none', stroke: accent, 'stroke-width': 2,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round'
    }));

    points.forEach(function (p, i) {
      var r = n > 40 ? 0 : n > 18 ? 1.8 : 3;
      if (r) svg.appendChild(el('circle', {
        cx: X(i), cy: Y(p.y), r: r, fill: '#FFFFFF',
        stroke: accent, 'stroke-width': 1.6
      }));
      // generous invisible hit target
      var hit = el('rect', {
        x: X(i) - iw / (2 * Math.max(n - 1, 1)) - 2, y: padT,
        width: Math.max(iw / Math.max(n - 1, 1), 14), height: ih,
        fill: 'transparent', style: 'cursor:pointer'
      });
      hit.addEventListener('click', function () { if (opts.onPick) opts.onPick(i, p); });
      svg.appendChild(hit);
    });

    // first / last x labels only — dense date axes are unreadable on a phone
    [[0, 'start'], [n - 1, 'end']].forEach(function (pair) {
      if (n === 1 && pair[1] === 'end') return;
      var t = el('text', {
        x: X(pair[0]) + (pair[1] === 'start' ? -2 : 2), y: H - 5,
        'text-anchor': pair[1], fill: '#8B95A2', 'font-size': 9,
        'font-family': 'ui-monospace, Menlo, monospace'
      });
      t.textContent = points[pair[0]].label || '';
      svg.appendChild(t);
    });

    return svg;
  }

  /** Horizontal ranked bars.
      items: [{name, value, note}] — `note` replaces the value label on rows
      that carry no load, so bodyweight and timed work still read as something
      rather than an empty bar. */
  /**
   * Column chart, same frame as trend(): one column per session.
   * The tallest column is drawn at full strength, the rest a little lighter.
   */
  function columns(points, opts) {
    opts = opts || {};
    var W = 320, H = opts.height || 150;
    var padL = 34, padR = 8, padT = 12, padB = 22;
    var iw = W - padL - padR, ih = H - padT - padB;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': opts.label || 'Columns' });
    if (!points.length) {
      svg.appendChild(el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', fill: '#8B95A2', 'font-size': 11 }))
        .textContent = 'No sessions in this window';
      return svg;
    }
    var top = Math.max.apply(null, points.map(function (p) { return p.y; }));
    var max = niceMax(top), n = points.length;
    var slot = iw / n, bw = Math.max(2, Math.min(18, slot * 0.68));
    var Y = function (v) { return padT + ih - (v / max) * ih; };
    [0, 0.5, 1].forEach(function (t) {
      var y = padT + ih - t * ih;
      svg.appendChild(el('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: '#E4E8ED', 'stroke-width': 1, 'stroke-dasharray': t === 0 ? null : '2 4' }));
      var tx = el('text', { x: padL - 7, y: y + 3.5, 'text-anchor': 'end', fill: '#8B95A2', 'font-size': 9, 'font-family': 'ui-monospace, Menlo, monospace' });
      tx.textContent = fmt(max * t);
      svg.appendChild(tx);
    });
    var accent = opts.accent || '#D93B22';
    points.forEach(function (p, i) {
      var x = padL + slot * i + (slot - bw) / 2, y = Y(p.y);
      svg.appendChild(el('rect', { x: x, y: y, width: bw, height: Math.max(0, padT + ih - y), rx: Math.min(2, bw / 3),
        fill: accent, 'fill-opacity': p.y === top ? 0.95 : 0.55 }));
      var hit = el('rect', { x: padL + slot * i, y: padT, width: slot, height: ih, fill: 'transparent', style: 'cursor:pointer' });
      hit.addEventListener('click', function () { if (opts.onPick) opts.onPick(i, p); });
      svg.appendChild(hit);
    });
    [[0, 'start'], [n - 1, 'end']].forEach(function (pair) {
      if (n === 1 && pair[1] === 'end') return;
      var t = el('text', { x: pair[1] === 'start' ? padL : W - padR, y: H - 5, 'text-anchor': pair[1], fill: '#8B95A2', 'font-size': 9, 'font-family': 'ui-monospace, Menlo, monospace' });
      t.textContent = points[pair[0]].label || '';
      svg.appendChild(t);
    });
    return svg;
  }

  function bars(items, opts) {
    opts = opts || {};
    var rowH = 19, W = 320;
    var H = Math.max(items.length * rowH + 4, 26);
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img' });
    if (!items.length) return svg;
    var max = Math.max.apply(null, items.map(function (i) { return i.value; })) || 1;
    var labelW = 150, valW = 44;
    var trackW = W - labelW - valW;

    items.forEach(function (it, i) {
      var y = i * rowH + 3;
      var t = el('text', {
        x: 0, y: y + 10, fill: '#3E4854', 'font-size': 8.5,
        'font-family': 'var(--sans)'
      });
      t.textContent = it.name.length > 32 ? it.name.slice(0, 31) + '\u2026' : it.name;
      svg.appendChild(t);
      var full = el('title');
      full.textContent = it.name;
      t.appendChild(full);

      svg.appendChild(el('rect', {
        x: labelW, y: y + 3, width: trackW, height: 8, rx: 2, fill: '#EDF0F4'
      }));
      if (it.value > 0) {
        svg.appendChild(el('rect', {
          x: labelW, y: y + 3, width: Math.max((it.value / max) * trackW, 2),
          height: 8, rx: 2, fill: opts.accent || '#D93B22', 'fill-opacity': 0.85
        }));
      }
      var v = el('text', {
        x: W, y: y + 10, 'text-anchor': 'end',
        fill: it.value > 0 ? '#6B7684' : '#9AA4B0', 'font-size': 8.5,
        'font-family': 'ui-monospace, Menlo, monospace'
      });
      v.textContent = it.value > 0 ? fmt(it.value) : (it.note || '');
      svg.appendChild(v);
      // the whole row is a tap target when the caller wants one
      if (opts.onPick) {
        var hit = el('rect', { x: 0, y: y - 1, width: W, height: rowH, fill: 'transparent', 'class': 'bar-hit' });
        hit.style.cursor = 'pointer';
        hit.addEventListener('click', function () { opts.onPick(i, it); });
        svg.appendChild(hit);
      }
    });
    return svg;
  }

  w.Charts = { columns: columns, trend: trend, bars: bars, fmt: fmt };
})(window);
