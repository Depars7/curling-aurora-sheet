// Aurora Sheet — match flow: menus, deliveries, free-guard and hog-line rules,
// end scoring with hammer passing, extra ends, shot-lab practice, demo states.
(function () {
  'use strict';
  var Aurora = window.Aurora;
  var S = Aurora.SHEET;
  var canvas = document.getElementById('sheet');
  var ctx = canvas.getContext('2d');
  var overlay = document.getElementById('overlay');
  var state = Aurora.createMatch({});
  var menuOptions = { endsTotal: 8, difficulty: 'club', twoPlayer: false };
  var sweepHeldByPlayer = false;
  var aiPlan = null;
  var settleTimer = 0;
  var flowToken = 0;          // invalidates pending AI timers after menu changes
  var lastSweepShown = false;
  var swishTimer = 0;

  var handlers = {
    deliver: function () { deliverStone(null); },
    setSpin: function (spin) { state.aim.spin = spin; refreshHud(); },
    setWeight: function (weight) { state.aim.weight = weight; Aurora.clampAim(state); refreshHud(); },
    setSweepHeld: function (held) { sweepHeldByPlayer = held; },
    aimChanged: function () { refreshHud(); },
    toggleSound: function () {
      state.muted = !state.muted;
      if (state.muted) Aurora.stopSlideSound();
      refreshHud();
    },
    showHelp: function () { showHelpPanel(); },
    showMenu: function () { flowToken++; state.phase = 'menu'; showMenuPanel(); refreshHud(); },
    confirm: function () {
      var btn = overlay.querySelector('.big-btn');
      if (btn && overlay.classList.contains('show')) btn.click();
    }
  };

  function refreshHud() {
    Aurora.renderScoreboard(state);
    Aurora.renderControlDeck(state, handlers);
    lastSweepShown = state.sweeping;
  }

  function setMessage(message, sub) {
    state.message = message || '';
    state.messageSub = sub || '';
  }

  // ---------- match flow ----------
  function startMatch(options) {
    flowToken++;
    var muted = state.muted;
    state = Aurora.createMatch(options);
    state.muted = muted;
    overlay.classList.remove('show');
    beginEnd();
  }

  function beginEnd() {
    state.stones = [];
    state.brushTrail = [];
    state.iceParticles = [];
    state.stonesThrown = [0, 0];
    state.deliveryCount = 0;
    state.movingStone = null;
    state.sweepPower = 0;
    state.turnTeam = 1 - state.hammerTeam;   // hammer throws last
    state.aim = { targetX: S.teeX, targetY: S.centerY - 62, weight: 322, spin: 1 };
    var extra = state.endNumber > state.endsTotal;
    setMessage((extra ? 'EXTRA END' : 'END ' + state.endNumber) + ' — ' +
      Aurora.TEAMS[state.hammerTeam].colourName + ' HAS THE HAMMER 🔨',
      Aurora.teamName(state, state.turnTeam) + ' throws first · hammer throws last stone');
    advanceTurn();
  }

  function advanceTurn() {
    refreshHud();
    if (state.practice) { state.phase = 'practiceAim'; refreshHud(); return; }
    if (Aurora.isHumanTurn(state)) {
      state.phase = 'aim';
      refreshHud();
    } else {
      state.phase = 'aiWait';
      refreshHud();
      var token = flowToken;
      setTimeout(function () {
        if (token !== flowToken || state.phase !== 'aiWait') return;
        aiPlan = Aurora.chooseAiShot(state, state.turnTeam);
        state.aim = aiPlan.aim;
        setMessage(aiPlan.call, Aurora.shotRockSummary(state));
        refreshHud();
        setTimeout(function () {
          if (token !== flowToken || state.phase !== 'aiWait') return;
          deliverStone(aiPlan.aim);
        }, 750);
      }, 850);
    }
  }

  function deliverStone(aimOverride) {
    if (state.phase !== 'aim' && state.phase !== 'aiWait' && state.phase !== 'practiceAim') return;
    if (state.phase === 'aiWait' && !aimOverride) return; // only the AI delivers its stone
    var aim = aimOverride || state.aim;
    state.snapshotBeforeDelivery = state.stones.map(Aurora.cloneStone);
    state.contactMade = false;
    var stone = Aurora.makeStone(state.turnTeam, S.hackX, S.centerY);
    var v = Aurora.deliveryVelocity(aim);
    stone.vx = v.vx; stone.vy = v.vy; stone.spin = aim.spin;
    stone.moving = true; stone.delivered = true;
    state.stones.push(stone);
    state.movingStone = stone;
    state.deliveredStone = stone;
    state.stonesThrown[state.turnTeam]++;
    state.deliveryCount++;
    state.phase = state.practice ? 'practiceSliding' : 'sliding';
    settleTimer = 0;
    sweepHeldByPlayer = false;
    if (Aurora.isHumanTurn(state) || state.practice) {
      setMessage(Aurora.weightName(aim.weight) + ' — ' + (aim.spin > 0 ? 'OUT-TURN ↪' : 'IN-TURN ↩'),
        'Hold SPACE to sweep: farther and straighter');
    }
    refreshHud();
  }

  // Free-guard zone: before the 6th stone of the end, an opponent guard in
  // front of the house may not be removed — restore it, delivered stone off.
  function freeGuardViolation() {
    if (state.deliveryCount > 5 || state.practice) return false;
    var deliveredTeam = state.deliveredStone.team;
    return state.snapshotBeforeDelivery.some(function (before) {
      if (before.team === deliveredTeam || !Aurora.isGuardStone(before)) return false;
      var now = state.stones.filter(function (s) { return s.id === before.id; })[0];
      return !now || !Aurora.isGuardStone(now);
    });
  }

  function onStoneSettled() {
    Aurora.stopSlideSound();
    state.sweepPower = 0;
    var delivered = state.deliveredStone;
    if (freeGuardViolation()) {
      state.stones = state.snapshotBeforeDelivery;
      setMessage('FREE-GUARD RULE — guard restored',
        'Opponent guards are protected until the 6th stone of the end');
      Aurora.playScoreChime(state, false);
    } else if (delivered && state.stones.indexOf(delivered) >= 0 &&
               delivered.x < S.farHogX && !state.contactMade && !state.practice) {
      state.stones.splice(state.stones.indexOf(delivered), 1);
      setMessage('HOGGED — short of the hog line', 'A stone that never crosses is taken off');
      Aurora.playScoreChime(state, false);
    } else if (state.practice) {
      scorePracticeAttempt(delivered);
      refreshHud();
      var token = flowToken;
      setTimeout(function () {
        if (token !== flowToken || !state.practice) return;
        state.stones = []; state.brushTrail = [];
        state.phase = 'practiceAim';
        setMessage('SHOT LAB — draw to the button', 'Closer is worth more · attempt ' + (state.practiceAttempts + 1));
        refreshHud();
      }, 1500);
      state.phase = 'practiceResult';
      return;
    } else {
      setMessage(Aurora.shotRockSummary(state),
        'End ' + state.endNumber + ' · ' + Aurora.TEAMS[state.hammerTeam].colourName + ' holds hammer 🔨');
    }
    state.movingStone = null;
    if (state.stonesThrown[0] >= 8 && state.stonesThrown[1] >= 8) {
      finishEnd();
      return;
    }
    state.turnTeam = 1 - state.turnTeam;
    advanceTurn();
  }

  function scorePracticeAttempt(stone) {
    state.practiceAttempts++;
    var points = 0, label = 'OUT OF THE HOUSE';
    if (stone && state.stones.indexOf(stone) >= 0) {
      var d = stone.distToButton;
      if (d <= S.buttonRadius + S.stoneRadius) { points = 10; label = 'ON THE BUTTON! 🎯'; }
      else if (d <= S.fourFootRadius + S.stoneRadius) { points = 7; label = 'FOUR-FOOT — lovely draw'; }
      else if (d <= S.eightFootRadius + S.stoneRadius) { points = 4; label = 'EIGHT-FOOT counter'; }
      else if (d <= S.houseRadius + S.stoneRadius) { points = 2; label = 'IN THE HOUSE'; }
      else if (Aurora.isGuardStone(stone)) { points = 1; label = 'GUARD — protects the house'; }
      if (state.practiceBest === null || d < state.practiceBest) state.practiceBest = Math.round(d);
    }
    state.practiceScore += points;
    setMessage(label + '  +' + points,
      'Shot lab score ' + state.practiceScore + ' · best distance ' +
      (state.practiceBest === null ? '—' : state.practiceBest + ' px'));
    Aurora.playScoreChime(state, points >= 4);
  }

  function finishEnd() {
    var result = Aurora.scoreEnd(state);
    var points = [0, 0];
    if (result.team >= 0) points[result.team] = result.points;
    state.perEnd.push(points);
    state.score[0] += points[0];
    state.score[1] += points[1];
    state.lastEndSummary = result.team < 0
      ? 'Blank end — no score, hammer stays'
      : Aurora.TEAMS[result.team].colourName + ' scores ' + result.points +
        (result.points === 1 ? ' point' : ' points');
    // Scoring team gives up hammer; a blank keeps it where it is.
    if (result.team >= 0) state.hammerTeam = 1 - result.team;
    Aurora.playScoreChime(state, result.team === 0);
    var matchOver = state.endNumber >= state.endsTotal && state.score[0] !== state.score[1];
    state.phase = matchOver ? 'matchResult' : 'endResult';
    setMessage(state.lastEndSummary.toUpperCase(),
      'Score ' + state.score[0] + ' – ' + state.score[1] + ' · hammer next: ' +
      Aurora.TEAMS[state.hammerTeam].colourName + ' 🔨');
    refreshHud();
    showEndPanel(matchOver);
  }

  // ---------- panels ----------
  function showPanel(html, panelClass) {
    overlay.innerHTML = '<div class="panel' + (panelClass ? ' ' + panelClass : '') + '">' + html + '</div>';
    overlay.classList.add('show');
  }
  function choiceRow(label, name, values, current) {
    var html = '<div class="label">' + label + '</div><div class="row">';
    values.forEach(function (v) {
      html += '<button class="choice' + (String(v[0]) === String(current) ? ' sel' : '') +
        '" data-' + name + '="' + v[0] + '">' + v[1] + '</button>';
    });
    return html + '</div>';
  }
  function showMenuPanel() {
    showPanel(
      '<h2><span class="aurora">AURORA SHEET</span></h2>' +
      '<p>Curling under the northern lights. Draw to the button, guard your counters,<br>' +
      'take out shot rock — and sweep to bend a stone back onto the line.</p>' +
      choiceRow('Match length', 'ends', [[4, '4 ends'], [8, '8 ends'], [10, '10 ends']], menuOptions.endsTotal) +
      choiceRow('North AI skip', 'diff', [['rookie', 'Rookie'], ['club', 'Club'], ['champion', 'Champion']], menuOptions.difficulty) +
      choiceRow('Opponents', 'mode', [['ai', 'You vs AI'], ['2p', '2 players, one keyboard']], menuOptions.twoPlayer ? '2p' : 'ai') +
      '<div class="row"><button class="big-btn" id="start-btn">▶ START MATCH</button></div>' +
      '<div class="row"><button class="choice" id="practice-btn">🎯 Shot lab practice</button>' +
      '<button class="choice" id="howto-btn">? How to play</button></div>');
    overlay.querySelectorAll('[data-ends]').forEach(function (b) {
      b.onclick = function () { menuOptions.endsTotal = Number(b.dataset.ends); showMenuPanel(); };
    });
    overlay.querySelectorAll('[data-diff]').forEach(function (b) {
      b.onclick = function () { menuOptions.difficulty = b.dataset.diff; showMenuPanel(); };
    });
    overlay.querySelectorAll('[data-mode]').forEach(function (b) {
      b.onclick = function () { menuOptions.twoPlayer = b.dataset.mode === '2p'; showMenuPanel(); };
    });
    document.getElementById('start-btn').onclick = function () { startMatch(menuOptions); };
    document.getElementById('practice-btn').onclick = function () {
      startMatch({ practice: true, endsTotal: 8, difficulty: menuOptions.difficulty });
      setMessage('SHOT LAB — draw to the button', 'Sweep to carry it home · closer is worth more');
      refreshHud();
    };
    document.getElementById('howto-btn').onclick = showHelpPanel;
  }

  function showHelpPanel() {
    showPanel('<h2>How to <span class="aurora">curl</span></h2><div class="howto">' +
      '<p><b>Goal.</b> After both teams throw 8 stones, only the team with the stone ' +
      'closest to the button scores — 1 point per stone nearer than the opponent\u2019s best. ' +
      'The 🔨 hammer team throws last; scoring hands hammer over, a blank end keeps it.</p>' +
      '<p><b>Aim.</b> Drag the gold broom target or use <span class="key">←→↑↓</span>. The dashed ' +
      'line predicts the curl — stones break late as they slow. <span class="key">A</span>/<span class="key">D</span> ' +
      'choose in/out turn, <span class="key">W</span>/<span class="key">S</span> or the meter set weight: ' +
      'guard, draw, hit or peel. <span class="key">Enter</span> delivers.</p>' +
      '<p><b>Sweep.</b> Hold <span class="key">Space</span>, hold the SWEEP button, or scrub the mouse. ' +
      'Sweeping makes the stone run farther and straightens its line — the frost trail shows your work.</p>' +
      '<p><b>Rules in play.</b> Stones short of the hog line come off. Opponent guards in front of ' +
      'the house are protected until the 6th stone (free-guard zone). Tied match? Extra end.</p></div>' +
      '<button class="big-btn" id="help-close">BACK TO THE ICE</button>');
    document.getElementById('help-close').onclick = function () {
      if (state.phase === 'menu') showMenuPanel();
      else overlay.classList.remove('show');
    };
  }

  function showEndPanel(matchOver) {
    var winner = state.score[0] > state.score[1] ? 0 : 1;
    var title = matchOver
      ? (state.twoPlayer ? Aurora.TEAMS[winner].colourName + ' WINS THE MATCH 🏆'
        : winner === 0 ? 'YOU WIN UNDER THE AURORA 🏆' : 'NORTH AI TAKES THE MATCH')
      : 'END ' + state.endNumber + ' COMPLETE';
    showPanel('<h2><span class="aurora">' + title + '</span></h2>' +
      '<p>' + state.lastEndSummary + ' · Score <b>' + state.score[0] + ' – ' + state.score[1] + '</b>' +
      (matchOver ? '' : ' · 🔨 Hammer next: <b>' + Aurora.TEAMS[state.hammerTeam].colourName + '</b>') + '</p>' +
      Aurora.endTableHtml(state) +
      '<button class="big-btn" id="next-btn">' + (matchOver ? '▶ NEW MATCH' : '▶ NEXT END') + '</button>',
      'panel-left');
    document.getElementById('next-btn').onclick = function () {
      overlay.classList.remove('show');
      if (matchOver) { state.phase = 'menu'; showMenuPanel(); refreshHud(); }
      else { state.endNumber++; beginEnd(); }
    };
  }

  // ---------- demo states for screenshots (real game state, frozen mid-shot) ----------
  function demoStone(team, x, y, angle) {
    var stone = Aurora.makeStone(team, x, y);
    stone.angle = angle || 0.6;
    state.stones.push(stone);
    return stone;
  }
  function demoTrail(fromX, toX, bend) {
    for (var i = 0; i <= 46; i++) {
      var t = i / 46;
      state.brushTrail.push({
        x: fromX + (toX - fromX) * t,
        y: S.centerY + Math.sin(t * Math.PI) * bend - t * 34,
        life: 0.45 + t * 0.55, width: 40, angle: 0
      });
    }
  }
  function setupDemo(kind) {
    state = Aurora.createMatch({ endsTotal: 8, difficulty: 'club' });
    state.score = [3, 2];
    state.perEnd = [[2, 0], [0, 1], [1, 1]];
    state.endNumber = 4;
    state.hammerTeam = 1;
    // A lived-in house: red shot rock, gold second, counters and guards.
    demoStone(0, S.teeX - 14, S.centerY + 10, 0.4);
    demoStone(1, S.teeX + 34, S.centerY - 26, 1.2);
    demoStone(0, S.teeX - 72, S.centerY - 98, 2.1);
    demoStone(1, S.teeX + 88, S.centerY + 64, 0.9);
    demoStone(0, 842, S.centerY + 58, 1.7);          // centre guard, low side
    demoStone(1, 884, S.centerY + 96, 2.6);          // corner guard
    demoStone(1, S.teeX - 118, S.centerY + 88, 0.2);
    state.stonesThrown = [5, 4];
    state.deliveryCount = 9;
    state.turnTeam = 0;
    Aurora.refreshStoneDistances(state);
    if (kind === 'aim') {
      state.phase = 'aim';
      state.aim = { targetX: S.teeX + 6, targetY: S.centerY - 89, weight: 326, spin: 1 };
      demoTrail(430, 700, 26);
      setMessage('RED TO THROW — DRAW FOR TWO', 'Dashed line bends with the curl · hammer: GOLD 🔨');
    } else if (kind === 'score') {
      state.perEnd.push([2, 0]);
      state.score = [5, 2];
      state.hammerTeam = 1;
      state.stonesThrown = [8, 8];
      state.phase = 'endResult';
      state.lastEndSummary = 'RED scores 2 points';
      demoTrail(430, 980, 30);
      setMessage('YOU SCORE 2 — END 4 COMPLETE', 'Score 5 – 2 · hammer next: GOLD 🔨');
      refreshHud();
      showEndPanel(false);
      return;
    } else { // cover + sweep: stone sliding, brushes down, frost trail behind
      state.phase = 'sliding';
      state.turnTeam = 0;
      var sliding = demoStone(0, kind === 'sweep' ? 760 : 688, S.centerY - 30, 0.8);
      sliding.vx = 210; sliding.vy = 26; sliding.spin = 1; sliding.moving = true;
      state.movingStone = sliding;
      state.deliveredStone = sliding;
      state.sweepPower = 1;
      state.sweeping = true;
      state.demoFreeze = true;
      demoTrail(360, sliding.x + 30, 34);
      for (var i = 0; i < 70; i++) {
        state.iceParticles.push({
          x: sliding.x + 34 + (Math.random() - 0.5) * 90,
          y: sliding.y + (Math.random() - 0.5) * 80,
          vx: 0, vy: 0, life: 0.9, size: 1.6 + Math.random() * 2.6
        });
      }
      setMessage(kind === 'sweep' ? 'SWEEP! SWEEP! — LINE STRAIGHTENS' : 'END 4 — RED DRAWING FOR TWO, BRUSHES DOWN!',
        'Sweeping carries it farther · GOLD holds the hammer 🔨 · score 3–2');
    }
    refreshHud();
  }

  // ---------- main loop ----------
  var lastTime = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;
    state.time += dt;
    var sliding = state.phase === 'sliding' || state.phase === 'practiceSliding';
    if (sliding && !state.demoFreeze) {
      var aiSweeping = !Aurora.isHumanTurn(state) && !state.practice && aiPlan &&
        aiPlan.kind !== 'takeout' && state.movingStone &&
        state.movingStone.x > 480 && state.movingStone.x < 900 &&
        Aurora.stoneSpeed(state.movingStone) < 170;
      var playerMaySweep = state.practice || state.twoPlayer || state.turnTeam === 0;
      Aurora.updateSweeping(state, dt, (sweepHeldByPlayer && playerMaySweep) || aiSweeping);
      Aurora.stepAllStones(state, dt, function (strength) {
        Aurora.playStoneClick(state, strength);
      });
      if (state.movingStone) Aurora.updateSlideSound(state, Aurora.stoneSpeed(state.movingStone));
      if (state.sweeping) {
        swishTimer -= dt;
        if (swishTimer <= 0) { Aurora.playSweepSwish(state); swishTimer = 0.34; }
      }
      if (state.sweeping !== lastSweepShown) refreshHud();
      if (!Aurora.anyStoneMoving(state)) {
        settleTimer += dt;
        if (settleTimer > 0.4) onStoneSettled();
      } else settleTimer = 0;
    }
    if (!state.demoFreeze) Aurora.fadeBrushTrail(state, dt);
    var zoomTarget = sliding ? 1.07 : 1;
    state.cameraZoom += (zoomTarget - state.cameraZoom) * Math.min(1, dt * 2.2);
    Aurora.renderSheet(ctx, state);
    requestAnimationFrame(frame);
  }

  function fitArena() {
    var scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
    document.getElementById('arena').style.transform = 'scale(' + scale + ')';
  }
  window.addEventListener('resize', fitArena);

  // ---------- boot ----------
  var demo = new URLSearchParams(window.location.search).get('demo');
  Aurora.bindInput(canvas, function () { return state; }, handlers);
  if (demo) {
    setupDemo(demo);
  } else {
    // Decorative stones behind the title panel so the sheet reads at once.
    demoStone(0, S.teeX - 14, S.centerY + 10, 0.4);
    demoStone(1, S.teeX + 40, S.centerY - 30, 1.2);
    demoStone(0, 842, S.centerY - 34, 1.7);
    demoTrail(420, 820, 30);
    setMessage('END 1 — YOU HOLD THE HAMMER 🔨', 'Eight stones each · closest to the button scores');
    showMenuPanel();
    refreshHud();
  }
  fitArena();
  requestAnimationFrame(frame);
})();
