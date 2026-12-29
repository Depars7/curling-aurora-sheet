// Aurora Sheet — the North AI skip. It reads the house, names a plan (draw,
// guard, take-out, freeze), then searches aim/weight/turn by simulating real
// shots with the same physics the player gets. Difficulty is execution error.
(function () {
  'use strict';
  var Aurora = window.Aurora;
  var S = Aurora.SHEET;

  var DIFFICULTY = {
    rookie: { aimError: 26, weightError: 17, candidates: 26, label: 'Rookie' },
    club: { aimError: 13, weightError: 8.5, candidates: 44, label: 'Club' },
    champion: { aimError: 5.5, weightError: 3.6, candidates: 64, label: 'Champion' }
  };
  Aurora.AI_DIFFICULTY = DIFFICULTY;

  // How good is this resting position for `team`? Points now, shot rock,
  // guards protecting counters, and opponent stones removed all count.
  Aurora.evaluatePosition = function (stones, team) {
    var probe = { stones: stones };
    Aurora.refreshStoneDistances(probe);
    var inHouse = Aurora.stonesInHouse(probe);
    var score = 0;
    var result = Aurora.scoreEnd(probe);
    if (result.team === team) score += result.points * 46;
    if (result.team === 1 - team) score -= result.points * 46;
    inHouse.forEach(function (stone, index) {
      var closeness = Math.max(0, 1 - stone.distToButton / (S.houseRadius + S.stoneRadius));
      var value = closeness * closeness * 30 / (index + 1);
      score += stone.team === team ? value : -value;
    });
    stones.forEach(function (stone) {
      if (Aurora.isGuardStone(stone)) {
        var centreGuard = Math.max(0, 1 - Math.abs(stone.y - S.centerY) / 150);
        score += (stone.team === team ? 1 : -1) * (4 + centreGuard * 7);
      }
    });
    return score;
  };

  function aimAt(x, y, weight, spin) {
    return { targetX: x, targetY: y, weight: weight, spin: spin };
  }

  // Candidate shots a human skip would call, before the search refines them.
  Aurora.candidateShots = function (state, team) {
    var shots = [];
    var inHouse = Aurora.stonesInHouse(state);
    var opponentBest = inHouse.filter(function (s) { return s.team !== team; })[0];
    var ownBest = inHouse.filter(function (s) { return s.team === team; })[0];
    var stonesLeft = Aurora.stonesLeft(state, team);
    var hasHammer = state.hammerTeam === team;
    [-1, 1].forEach(function (spin) {
      // Draws: button, front four-foot, back house, either side of centre.
      shots.push({ kind: 'draw', aim: aimAt(S.teeX, S.centerY - spin * 62, 322, spin) });
      shots.push({ kind: 'draw', aim: aimAt(S.teeX - 46, S.centerY - spin * 66, 306, spin) });
      shots.push({ kind: 'draw', aim: aimAt(S.teeX + 58, S.centerY - spin * 58, 340, spin) });
      shots.push({ kind: 'draw', aim: aimAt(S.teeX - 10, S.centerY + spin * 96, 318, spin) });
      // Guards: centre guard and corner guard, protecting a counter or the house.
      shots.push({ kind: 'guard', aim: aimAt(806, S.centerY - spin * 40, 272, spin) });
      shots.push({ kind: 'guard', aim: aimAt(842, S.centerY + spin * 118, 282, spin) });
    });
    if (opponentBest) {
      [-1, 1].forEach(function (spin) {
        // Take-outs on the opponent's shot rock, hit-and-stay and peel weights.
        shots.push({ kind: 'takeout', aim: aimAt(opponentBest.x, opponentBest.y - spin * 30, 428, spin) });
        shots.push({ kind: 'takeout', aim: aimAt(opponentBest.x, opponentBest.y - spin * 22, 492, spin) });
        // Freeze: draw right onto the opponent stone and sit shot.
        shots.push({ kind: 'freeze', aim: aimAt(opponentBest.x - 36, opponentBest.y - spin * 52, 316, spin) });
      });
    }
    if (ownBest && !hasHammer && stonesLeft <= 2) {
      // Without hammer late in the end, a guard over your counter is gold.
      shots.push({ kind: 'guard', aim: aimAt(ownBest.x - 150, ownBest.y - 26, 276, 1) });
      shots.push({ kind: 'guard', aim: aimAt(ownBest.x - 150, ownBest.y + 26, 276, -1) });
    }
    return shots;
  };

  // Search: simulate every candidate plus small aim/weight variations, keep the
  // best resting position, then add difficulty-sized execution error.
  Aurora.chooseAiShot = function (state, team) {
    var level = DIFFICULTY[state.difficulty] || DIFFICULTY.club;
    var base = Aurora.candidateShots(state, team);
    var best = null;
    var tried = 0;
    // Every named plan is tried once before variations refine the search,
    // so a take-out is never crowded out by draw variations.
    var variations = [
      [0, 0], [0, -9], [0, 9], [-14, 0], [14, 0], [-8, -6], [8, 6]
    ];
    var opponentCounting = Aurora.scoreEnd(state);
    for (var v = 0; v < variations.length && tried < level.candidates; v++) {
      for (var i = 0; i < base.length && tried < level.candidates; i++) {
        var aim = {
          targetX: base[i].aim.targetX + variations[v][0],
          targetY: base[i].aim.targetY + variations[v][1],
          weight: base[i].aim.weight + variations[v][1] * 0.7,
          spin: base[i].aim.spin
        };
        var sim = Aurora.simulateShot(state, team, aim, false);
        var value = Aurora.evaluatePosition(sim.stones, team);
        // Small taste for the named plan so the AI plays curling, not just maths:
        // early guards, late take-outs when chasing, draws with hammer.
        if (base[i].kind === 'guard' && state.deliveryCount < 6) value += 13;
        if (base[i].kind === 'draw' && state.deliveryCount < 8) value += 8;
        if (base[i].kind === 'freeze') value += 4;
        if (base[i].kind === 'takeout' && state.deliveryCount < 6) value -= 10;
        if (base[i].kind === 'takeout' && state.deliveryCount >= 8) value += 6;
        if (base[i].kind === 'takeout' && opponentCounting.team === 1 - team &&
            opponentCounting.points >= 2) value += 9;
        if (base[i].kind === 'draw' && state.hammerTeam === team) value += 2;
        tried++;
        if (!best || value > best.value) best = { aim: aim, kind: base[i].kind, value: value };
      }
    }
    // Execution error: the skip calls it right, the thrower is human.
    best.aim.targetY += (Math.random() * 2 - 1) * level.aimError;
    best.aim.weight += (Math.random() * 2 - 1) * level.weightError;
    best.call = {
      draw: 'AI calls the draw — curling to the house',
      guard: 'AI calls a guard — protecting the house',
      takeout: 'AI calls the take-out — clearing shot rock',
      freeze: 'AI calls the freeze — sitting on your stone'
    }[best.kind] || 'AI delivers';
    return best;
  };
})();
