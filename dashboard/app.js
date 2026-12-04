// Token Radar's page: the board, its filters and its detail view, from window.RADAR.
// No network, no fetch: everything renders from the data script beside this page.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D || !Array.isArray(D.rows)) {
    document.getElementById('board').textContent = 'Token Radar: no radar data on this page.';
    return;
  }

  var root = document.getElementById('board');
  root.setAttribute('aria-busy', 'false');

  /** Escape text for an HTML string. */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** $1.23B / $456.7M / $89.2K / $512. */
  function money(n) {
    if (n == null || !isFinite(n)) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }

  /** +12.5% / -4.0% / —, with a class. */
  function change(p) {
    if (p == null || !isFinite(p)) return { t: '—', c: 'flat' };
    var v = (Math.round(p * 10) / 10).toFixed(1);
    return { t: (p > 0 ? '+' : '') + v + '%', c: p > 0 ? 'up' : p < 0 ? 'down' : 'flat' };
  }

  function ageText(days) {
    if (days == null) return '—';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }

  function moneyOf(v) { return money(v); }

  // ---- static chrome -------------------------------------------------------
  var cats = [];
  var catSeen = {};
  D.rows.forEach(function (r) {
    var c = r.category || 'Uncategorised';
    if (!catSeen[c]) { catSeen[c] = 1; cats.push(c); }
  });
  cats.sort();
  var chains = [];
  var chainSeen = {};
  D.rows.forEach(function (r) {
    r.chains.forEach(function (ch) { if (!chainSeen[ch]) { chainSeen[ch] = 1; chains.push(ch); } });
  });
  chains.sort();

  var watchSet = {};
  D.rows.forEach(function (r) { watchSet[r.slug] = 1; });

  root.innerHTML =
    '<div class="wrap">' +
    '<header class="hero"><div class="scope" aria-hidden="true"></div><div>' +
    '<h1>TOKEN <span class="thin">RADAR</span></h1>' +
    '<p class="sub">Protocols that record no token yet, ranked by what a token would be worth if ' +
    'their record stayed as it is — and what to do to farm each one before it launches.</p>' +
    '<div class="stats">' +
    '<span class="stat"><b>' + D.board_size + '</b>protocols ranked</span>' +
    '<span class="stat"><b>' + D.watchlist_size + '</b>on the watchlist</span>' +
    '<span class="stat"><b>' + D.early_size + '</b>early finds below the floor</span>' +
    '<span class="stat"><b>' + D.live_size + '</b>live tokens set aside</span>' +
    '<span class="stat"><b>' + esc(D.as_of) + '</b>snapshot date</span>' +
    '</div></div></header>' +
    '<details class="model"><summary>How the implied value is worked out (model ' + esc(D.model_version) + ')</summary>' +
    '<div class="body"><p>Implied value = TVL &times; category multiple &times; growth &times; maturity &times; breadth. ' +
    'Growth is the 7-day TVL change clamped to &minus;50&hellip;+150%, weighted ' + D.model.growth_weight +
    '. Maturity is ' + D.model.maturity_floor + ' + up to ' + D.model.maturity_range + ' for a run of up to ' +
    D.model.maturity_days + ' days with no token. Breadth adds ' + (D.model.breadth_per_chain * 100) +
    '% per extra chain, up to ' + D.model.breadth_max_chains + '. Nothing is hardcoded by name: the same ' +
    'formula scores every row.</p>' +
    '<table><tr><th>Category</th><th>Multiple</th></tr>' +
    D.category_multiples.map(function (m) {
      return '<tr><td>' + esc(m.match) + '</td><td>' + m.multiple.toFixed(2) + '&times; TVL</td></tr>';
    }).join('') +
    '</table></div></details>' +
    '<div class="tabs" role="tablist">' +
    '<button class="tab" id="tab-board" role="tab" aria-selected="true">Pre-token board</button>' +
    '<button class="tab" id="tab-live" role="tab" aria-selected="false">Live tokens (' + D.live_size + ')</button>' +
    '</div>' +
    '<div class="controls" id="controls">' +
    '<input type="search" id="q" placeholder="Search a protocol, slug or category&hellip;" aria-label="Search protocols">' +
    '<select id="cat" aria-label="Filter by category"><option value="">All categories</option>' +
    cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
    '<select id="chain" aria-label="Filter by chain"><option value="">All chains</option>' +
    chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
    '<label><input type="checkbox" id="wl"> Watchlist only</label>' +
    '<span class="count" id="count"></span>' +
    '</div>' +
    '<div id="tablewrap"></div>' +
    '<div id="detail"></div>' +
    '<div id="livewrap" hidden></div>' +
    '<footer><p>Snapshot: ' + esc(D.source) + '. Floor: ' + money(D.floor_usd) +
    ' of TVL. The watchlist is the floor, never the ceiling: ' + D.early_size +
    ' rows below it are ranked too.</p>' +
    '<p>An implied value is this radar&rsquo;s own claim, never a prediction: it says what a token ' +
    'would be worth if the protocol&rsquo;s record stayed as it is. A protocol that records no token ' +
    'may still have one its DefiLlama record does not carry.</p></footer>' +
    '</div>';

  var tableWrap = document.getElementById('tablewrap');
  var detailEl = document.getElementById('detail');
  var liveWrap = document.getElementById('livewrap');
  var countEl = document.getElementById('count');
  var qEl = document.getElementById('q');
  var catEl = document.getElementById('cat');
  var chainEl = document.getElementById('chain');
  var wlEl = document.getElementById('wl');
  var tabBoard = document.getElementById('tab-board');
  var tabLive = document.getElementById('tab-live');

  var sortKey = 'rank';
  var sortDir = 1;
  var selected = null;

  var SORTS = {
    rank: function (a, b) { return a.rank - b.rank; },
    implied_value_usd: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
    tvl_usd: function (a, b) { return b.tvl_usd - a.tvl_usd; },
    change_7d: function (a, b) { return (b.change_7d == null ? -1e9 : b.change_7d) - (a.change_7d == null ? -1e9 : a.change_7d); },
    age_days: function (a, b) { return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days); },
  };

  function filtered() {
    var q = qEl.value.trim().toLowerCase();
    var cat = catEl.value;
    var chain = chainEl.value;
    var wl = wlEl.checked;
    var rows = D.rows.filter(function (r) {
      if (wl && !watchSet[r.slug]) return false;
      if (cat && (r.category || 'Uncategorised') !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    rows.sort(function (a, b) {
      var d = SORTS[sortKey](a, b);
      return sortDir > 0 ? d : -d;
    });
    return rows;
  }

  function rowHtml(r) {
    var ch = change(r.change_7d);
    return '<tr data-slug="' + esc(r.slug) + '"' + (selected === r.slug ? ' class="sel"' : '') + '>' +
      '<td class="rank">' + r.rank + '</td>' +
      '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td>' +
      '<td class="cat">' + esc(r.category || '—') + '</td>' +
      '<td>' + r.chains.slice(0, 3).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') +
      (r.chains.length > 3 ? '<span class="chip">+' + (r.chains.length - 3) + '</span>' : '') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num ' + ch.c + '">' + ch.t + '</td>' +
      '<td class="num hide-sm">' + ageText(r.age_days) + '</td>' +
      '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td></tr>';
  }

  function renderTable() {
    var rows = filtered();
    countEl.textContent = rows.length + ' of ' + D.board_size + ' protocols';
    if (rows.length === 0) {
      tableWrap.innerHTML = '<div class="empty">No protocol matches those filters. Clear the search or pick another category.</div>';
      return;
    }
    var heads = [
      ['rank', 'Rank'], ['name', 'Protocol'], ['category', 'Category'], ['chains', 'Chains'],
      ['tvl_usd', 'TVL'], ['change_7d', '7d'], ['age_days', 'Age'], ['implied_value_usd', 'Implied value'],
    ];
    var html = '<table class="board"><thead><tr>' + heads.map(function (h) {
      var sortable = SORTS[h[0]] ? ' class="sortable num" data-sort="' + h[0] + '"' : (h[0] === 'tvl_usd' || h[0] === 'change_7d' || h[0] === 'age_days' || h[0] === 'implied_value_usd' ? ' class="num"' : '');
      var sortAttr = (sortKey === h[0]) ? ' aria-sort="' + (sortDir > 0 ? 'ascending' : 'descending') + '"' : '';
      return '<th' + sortable + sortAttr + '>' + h[1] + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(rowHtml).join('') + '</tbody></table>';
    tableWrap.innerHTML = html;
    tableWrap.querySelectorAll('th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === 'rank' ? 1 : 1; }
        renderTable();
      });
    });
    tableWrap.querySelectorAll('tbody tr').forEach(function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug'), true); });
    });
  }

  function stepParts(s) {
    var m = s.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
    if (!m) return { text: s, cost: '' };
    return { text: m[1], cost: 'Cost: ' + m[2] + ' · Time: ' + m[3] };
  }

  function openDetail(slug, pushHash) {
    var r = null;
    D.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) { detailEl.innerHTML = ''; selected = null; return; }
    selected = slug;
    if (pushHash) { try { history.replaceState(null, '', '#detail=' + slug); } catch (e) { /* hash stays */ } }
    var ch = change(r.change_7d);
    var base = r.tvl_usd * r.category_multiple;
    detailEl.innerHTML =
      '<section class="detail" aria-label="Protocol detail"><h2><span class="rank">#' + r.rank + '</span>' + esc(r.name) + '</h2>' +
      '<p class="meta">' + esc(r.slug) + ' · ' + esc(r.category || 'Uncategorised') + ' · ' +
      r.chains.map(esc).join(', ') + ' · tracked since ' + esc(r.listed_at || 'unknown') +
      ' · records no token (no market cap, no CoinGecko id, no symbol).</p>' +
      '<h3>How the value is built</h3>' +
      '<table class="factors"><tr><th>Factor</th><th>Value</th></tr>' +
      '<tr><td>TVL &times; category multiple (' + r.category_multiple.toFixed(2) + ')</td><td>' + money(base) + '</td></tr>' +
      '<tr><td>Growth &times;' + r.growth_multiplier.toFixed(2) + ' (' + ch.t + ' over 7 days)</td><td>&times;' + r.growth_multiplier.toFixed(2) + '</td></tr>' +
      '<tr><td>Maturity &times;' + r.maturity_multiplier.toFixed(2) + ' (' + ageText(r.age_days) + ' with no token)</td><td>&times;' + r.maturity_multiplier.toFixed(2) + '</td></tr>' +
      '<tr><td>Breadth &times;' + r.breadth_multiplier.toFixed(2) + ' (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')</td><td>&times;' + r.breadth_multiplier.toFixed(2) + '</td></tr>' +
      '<tr class="total"><td>Implied value</td><td>' + money(r.implied_value_usd) + '</td></tr></table>' +
      '<h3>How to farm it</h3><ol class="steps">' +
      r.farm_steps.map(function (s) {
        var p = stepParts(s);
        return '<li>' + esc(p.text) + (p.cost ? '<span class="cost">' + esc(p.cost) + '</span>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<p class="note">Farm plans are generated from the protocol&rsquo;s own record — its category, ' +
      'chains, size and age — not from a list of names. Never pay to claim, and never connect a ' +
      'wallet through a link that is not the protocol&rsquo;s own.</p></section>';
    renderTable();
    if (typeof detailEl.scrollIntoView === 'function') detailEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderLive() {
    liveWrap.innerHTML =
      '<p class="live-note">These protocols already have a token that trades, so the board shows the ' +
      'market&rsquo;s own value for them instead of a model&rsquo;s. They are kept apart from the ranking.</p>' +
      '<table class="board"><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th>' +
      '<th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr></thead><tbody>' +
      D.live.map(function (p) {
        var ch = change(p.change_7d);
        return '<tr><td class="name"><b>' + esc(p.name) + '</b><span>' + esc(p.slug) + '</span></td>' +
          '<td class="cat">' + esc(p.category || '—') + '</td>' +
          '<td>' + p.chains.slice(0, 3).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</td>' +
          '<td class="num">' + money(p.tvl_usd) + '</td>' +
          '<td class="num">' + moneyOf(p.mcap_usd) + '</td>' +
          '<td class="num ' + ch.c + '">' + ch.t + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function showTab(which) {
    var board = which === 'board';
    tabBoard.setAttribute('aria-selected', board ? 'true' : 'false');
    tabLive.setAttribute('aria-selected', board ? 'false' : 'true');
    document.getElementById('controls').style.display = board ? '' : 'none';
    tableWrap.style.display = board ? '' : 'none';
    detailEl.style.display = board ? '' : 'none';
    liveWrap.hidden = board;
    if (!board) renderLive();
  }

  tabBoard.addEventListener('click', function () { showTab('board'); });
  tabLive.addEventListener('click', function () { showTab('live'); });
  [qEl, catEl, chainEl, wlEl].forEach(function (el) {
    el.addEventListener('input', renderTable);
    el.addEventListener('change', renderTable);
  });

  // Deep links for the three screenshots: #detail=<slug> opens a protocol,
  // #filter=category:<name> and #filter=watchlist preset the filters.
  var hash = (location.hash || '').slice(1);
  var m = hash.match(/^detail=(.+)$/);
  if (m) { openDetail(decodeURIComponent(m[1]), false); }
  m = hash.match(/^filter=category:(.+)$/);
  if (m) { catEl.value = decodeURIComponent(m[1]); }
  if (hash === 'filter=watchlist') { wlEl.checked = true; }
  renderTable();
})();
