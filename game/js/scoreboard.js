// Aurora Sheet — arena scoreboard and control deck (DOM around the canvas).
// End, hammer, score and stones-left stay visible in every screenshot.
(function () {
  'use strict';
  var Aurora = window.Aurora;

  function stonesLeftDots(state, teamId) {
    var html = '<div class="stones-left" title="Stones left this end">';
    for (var i = 0; i < Aurora.SHEET.stonesPerTeam; i++) {
      var spent = i < state.stonesThrown[teamId];
      html += '<i class="' + Aurora.TEAMS[teamId].css + (spent ? ' spent' : '') + '"></i>';
    }
    return html + '</div>';
  }

  function teamCard(state, teamId) {
    var team = Aurora.TEAMS[teamId];
    var isTurn = (state.phase === 'aim' || state.phase === 'sliding' || state.phase === 'aiWait') &&
      state.turnTeam === teamId && !state.practice;
    var hammer = state.hammerTeam === teamId && !state.practice
      ? '<span class="hammer-pill">🔨 HAMMER</span>' : '';
    var role = state.practice ? 'SHOT LAB'
      : state.twoPlayer ? 'PLAYER ' + (teamId + 1)
      : teamId === 0 ? 'THAT IS YOU' : 'AI SKIP · ' + state.difficulty.toUpperCase();
    return '<section class="team-card' + (isTurn ? ' turn' : '') + '">' +
      '<div class="stone-dot ' + team.css + '"></div>' +
      '<div><div class="team-name">' + Aurora.teamName(state, teamId) + ' · ' + team.colourName + hammer + '</div>' +
      '<div class="team-sub">' + role + (isTurn ? ' · TO THROW' : '') + '</div>' +
      stonesLeftDots(state, teamId) + '</div>' +
      '<div class="team-score">' + state.score[teamId] + '</div></section>';
  }

  function endCard(state) {
    var cells = '';
    var shown = Math.max(state.endsTotal, state.perEnd.length);
    for (var i = 0; i < shown; i++) {
      var label = '·';
      if (state.perEnd[i]) label = state.perEnd[i][0] + '–' + state.perEnd[i][1];
      cells += '<span class="' + (i === state.endNumber - 1 ? 'now' : '') + '">' + label + '</span>';
    }
    var title = state.practice ? 'SHOT <b>LAB</b>'
      : 'END <b>' + Math.min(state.endNumber, state.endsTotal) + '</b> / ' + state.endsTotal +
        (state.endNumber > state.endsTotal ? ' · EXTRA' : '');
    var sub = state.practice
      ? 'Attempts ' + state.practiceAttempts + ' · Score ' + state.practiceScore
      : '🔨 ' + Aurora.TEAMS[state.hammerTeam].colourName + ' throws last';
    return '<section class="end-card"><div class="end-big">' + title + '</div>' +
      '<div class="end-sub">' + sub + '</div><div class="per-end">' + cells + '</div></section>';
  }

  Aurora.renderScoreboard = function (state) {
    document.getElementById('scoreboard').innerHTML =
      '<div class="brand"><h1>AURORA SHEET</h1><p>Curling under northern lights</p></div>' +
      teamCard(state, 0) + endCard(state) + teamCard(state, 1);
  };

  // Weight meter fill: speed 210..600 mapped across guard -> peel.
  Aurora.weightPercent = function (speed) {
    return Math.max(0, Math.min(100, (speed - 210) / 390 * 100));
  };

  Aurora.renderControlDeck = function (state, handlers) {
    var deck = document.getElementById('control-deck');
    var aiming = state.phase === 'aim' || state.phase === 'practiceAim';
    var sliding = state.phase === 'sliding' || state.phase === 'practiceSliding';
    var pct = Aurora.weightPercent(state.aim.weight);
    var who, what, hint;
    if (state.phase === 'menu') {
      who = 'Welcome to the night sheet'; what = 'Pick a match and throw first stones';
      hint = 'Draws curl late, take-outs clear the house, sweeping bends the line. Hammer throws last.';
    } else if (state.phase === 'aiWait') {
      who = 'North AI skip is reading the ice'; what = 'AI is choosing draw, guard or take-out…';
      hint = Aurora.shotRockSummary(state);
    } else if (sliding) {
      who = Aurora.TEAMS[state.turnTeam].colourName + ' stone sliding';
      what = state.sweeping ? 'SWEEPING — line straightens, stone runs farther!' : 'Stone away — sweep to bend its fate';
      hint = 'Hold SPACE, hold the SWEEP button, or scrub the mouse fast in front of the stone.';
    } else if (state.phase === 'endResult' || state.phase === 'matchResult') {
      who = 'End complete'; what = state.lastEndSummary;
      hint = Aurora.shotRockSummary(state);
    } else {
      who = (state.practice ? 'Shot lab' : Aurora.teamName(state, state.turnTeam) + ' to throw') +
        ' · stone ' + (state.stonesThrown[state.turnTeam] + 1) + ' of 8';
      what = Aurora.shotRockSummary(state);
      hint = 'Drag the broom target or use ← → ↑ ↓ aim · A/D turn · W/S weight · ENTER deliver.';
    }
    deck.innerHTML =
      '<div class="callout"><div class="who">' + who + '</div><div class="what">' + what + '</div>' +
      '<div class="hint">' + hint + '</div></div>' +
      '<div class="ctl-group"><div class="ctl-label">Turn (curl)</div><div class="ctl-row">' +
      '<button class="ctl-btn' + (state.aim.spin < 0 ? ' sel' : '') + '" id="spin-in" ' + (aiming ? '' : 'disabled') + '>↩ IN-TURN</button>' +
      '<button class="ctl-btn' + (state.aim.spin > 0 ? ' sel' : '') + '" id="spin-out" ' + (aiming ? '' : 'disabled') + '>OUT-TURN ↪</button>' +
      '</div><div class="ctl-label">A / D keys</div></div>' +
      '<div class="ctl-group" id="weight-wrap"><div class="ctl-label">Weight — W / S or drag meter</div>' +
      '<div id="weight-meter"><div id="weight-fill" style="width:' + (100 - pct) + '%;left:auto;right:0"></div>' +
      '<div id="weight-needle" style="left:calc(' + pct + '% - 2px)"></div></div>' +
      '<div class="weight-scale"><span>Guard</span><span>Draw</span><span>Hit</span><span>Peel</span></div>' +
      '<div id="weight-name">' + Aurora.weightName(state.aim.weight) + '</div></div>' +
      '<div class="icon-btns">' +
      '<button class="ctl-btn" id="sound-btn">' + (state.muted ? '🔇 Sound off' : '🔊 Sound on') + '</button>' +
      '<button class="ctl-btn" id="help-btn">? How to play</button>' +
      '<button class="ctl-btn" id="menu-btn">☰ Menu</button></div>' +
      (sliding
        ? '<button id="sweep-btn" style="display:block">🧹 SWEEP!<small>HOLD SPACE OR THIS BUTTON</small></button>'
        : '<button id="deliver-btn" ' + (aiming ? '' : 'disabled') + '>DELIVER ▸<small>ENTER OR CLICK</small></button>');
    var bind = function (id, event, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener(event, fn);
    };
    bind('spin-in', 'click', function () { handlers.setSpin(-1); });
    bind('spin-out', 'click', function () { handlers.setSpin(1); });
    bind('deliver-btn', 'click', handlers.deliver);
    bind('sound-btn', 'click', handlers.toggleSound);
    bind('help-btn', 'click', handlers.showHelp);
    bind('menu-btn', 'click', handlers.showMenu);
    var sweepBtn = document.getElementById('sweep-btn');
    if (sweepBtn) {
      sweepBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); handlers.setSweepHeld(true); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
        sweepBtn.addEventListener(ev, function () { handlers.setSweepHeld(false); });
      });
    }
    var meter = document.getElementById('weight-meter');
    if (meter && aiming) {
      meter.addEventListener('pointerdown', function (e) {
        var rect = meter.getBoundingClientRect();
        handlers.setWeight(210 + Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 390);
      });
    }
  };

  // Per-end table for the end/match result panel.
  Aurora.endTableHtml = function (state) {
    var head = '<tr><th>Team</th>', red = '<tr><td>🔴 ' + Aurora.teamName(state, 0) + '</td>',
      gold = '<tr><td>🟡 ' + Aurora.teamName(state, 1) + '</td>';
    for (var i = 0; i < state.perEnd.length; i++) {
      head += '<th>' + (i + 1) + '</th>';
      red += '<td>' + state.perEnd[i][0] + '</td>';
      gold += '<td>' + state.perEnd[i][1] + '</td>';
    }
    return '<table class="end-table">' + head + '<th>Total</th></tr>' +
      red + '<td class="total">' + state.score[0] + '</td></tr>' +
      gold + '<td class="total">' + state.score[1] + '</td></tr></table>';
  };
})();
