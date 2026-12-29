// Aurora Sheet — shared sheet geometry, match state, and curling scoring rules.
// Every other module reads geometry from here so the sheet is defined exactly once.
(function () {
  'use strict';
  var Aurora = window.Aurora = window.Aurora || {};

  // Sheet geometry in canvas pixels. The sheet runs left (hack) to right (house),
  // seen from directly above, the way a skip reads it from the far end.
  Aurora.SHEET = {
    width: 1280, height: 548,
    iceLeft: 52, iceRight: 1228, iceTop: 58, iceBottom: 490,
    centerY: 274,
    hackX: 148,            // delivery point
    nearHogX: 336,         // near hog line
    farHogX: 522,          // far hog line: a stone must cross it to stay in play
    teeX: 1032,            // centre of the house (the button)
    backLineX: 1184,       // stones fully past this are out
    houseRadius: 148,      // 12-foot ring
    eightFootRadius: 99,
    fourFootRadius: 50,
    buttonRadius: 17,
    stoneRadius: 17,
    stonesPerTeam: 8
  };

  Aurora.TEAMS = [
    { id: 0, name: 'YOU', colourName: 'RED', main: '#d7263d', light: '#ff8a7a', dark: '#7e1220', css: 'red' },
    { id: 1, name: 'NORTH AI', colourName: 'GOLD', main: '#f2b705', light: '#ffe9a3', dark: '#8a6400', css: 'gold' }
  ];

  // A fresh match. Options come from the title panel: ends, difficulty, two-player.
  Aurora.createMatch = function (options) {
    var opts = options || {};
    return {
      phase: 'menu',                 // menu | aim | sliding | aiWait | endResult | matchResult | practiceAim | practiceSliding
      endsTotal: opts.endsTotal || 8,
      difficulty: opts.difficulty || 'club',   // rookie | club | champion
      twoPlayer: !!opts.twoPlayer,
      practice: !!opts.practice,
      endNumber: 1,
      hammerTeam: 0,                 // team throwing the last stone of the end
      turnTeam: 1,                   // team to deliver next (non-hammer opens)
      stonesThrown: [0, 0],
      stones: [],                    // settled + moving stones on the sheet
      movingStone: null,
      score: [0, 0],
      perEnd: [],                    // perEnd[i] = [redPoints, goldPoints]
      lastEndSummary: '',
      aim: { targetX: 1032, targetY: 274, weight: 322, spin: 1 },
      sweeping: false,
      sweepPower: 0,                 // 0..1, how hard the brushes are working
      brushTrail: [],                // frost marks left by sweeping {x,y,life,width}
      iceParticles: [],
      message: '',
      messageSub: '',
      deliveryCount: 0,              // stones delivered this end (free-guard rule)
      snapshotBeforeDelivery: null,  // for restoring a protected guard
      deliveredStone: null,
      contactMade: false,
      practiceAttempts: 0,
      practiceBest: null,
      practiceScore: 0,
      muted: false,
      time: 0,
      cameraZoom: 1,
      demoFreeze: false
    };
  };

  Aurora.teamName = function (state, teamId) {
    if (state.twoPlayer) return teamId === 0 ? 'RED' : 'GOLD';
    return Aurora.TEAMS[teamId].name;
  };

  Aurora.stonesLeft = function (state, teamId) {
    return Aurora.SHEET.stonesPerTeam - state.stonesThrown[teamId];
  };

  Aurora.isHumanTurn = function (state) {
    if (state.practice) return true;
    if (state.twoPlayer) return true;
    return state.turnTeam === 0;
  };

  // Stones counting toward the house: any part touching the 12-foot ring.
  Aurora.stonesInHouse = function (state) {
    var S = Aurora.SHEET;
    return state.stones.filter(function (stone) {
      var dx = stone.x - S.teeX, dy = stone.y - S.centerY;
      return Math.sqrt(dx * dx + dy * dy) <= S.houseRadius + S.stoneRadius;
    }).sort(function (a, b) { return a.distToButton - b.distToButton; });
  };

  Aurora.refreshStoneDistances = function (state) {
    var S = Aurora.SHEET;
    state.stones.forEach(function (stone) {
      var dx = stone.x - S.teeX, dy = stone.y - S.centerY;
      stone.distToButton = Math.sqrt(dx * dx + dy * dy);
    });
  };

  // Standard end scoring: only the team with the closest stone scores, one point
  // for each of its stones nearer the button than the opponent's best stone.
  Aurora.scoreEnd = function (state) {
    Aurora.refreshStoneDistances(state);
    var inHouse = Aurora.stonesInHouse(state);
    if (!inHouse.length) return { team: -1, points: 0, counting: [] };
    var winningTeam = inHouse[0].team;
    var counting = [];
    for (var i = 0; i < inHouse.length; i++) {
      if (inHouse[i].team !== winningTeam) break;
      counting.push(inHouse[i]);
    }
    return { team: winningTeam, points: counting.length, counting: counting };
  };

  // Who is shot rock right now, for the callout line ("RED sits 1, GOLD second").
  Aurora.shotRockSummary = function (state) {
    Aurora.refreshStoneDistances(state);
    var inHouse = Aurora.stonesInHouse(state);
    if (!inHouse.length) return 'House is empty — first draw takes shot rock.';
    var first = Aurora.TEAMS[inHouse[0].team].colourName;
    var result = Aurora.scoreEnd(state);
    var text = first + ' sits ' + result.points + (result.points === 1 ? ' point' : ' points');
    if (inHouse.length > result.points) {
      text += ', ' + Aurora.TEAMS[inHouse[result.points].team].colourName + ' is second shot';
    }
    return text + '.';
  };

  // A guard: in play, in front of the house, between hog line and tee line,
  // outside the house. Guards in the free-guard zone are protected early.
  Aurora.isGuardStone = function (stone) {
    var S = Aurora.SHEET;
    if (stone.x < S.farHogX || stone.x > S.teeX) return false;
    var dx = stone.x - S.teeX, dy = stone.y - S.centerY;
    return Math.sqrt(dx * dx + dy * dy) > S.houseRadius + S.stoneRadius;
  };

  Aurora.weightName = function (speed) {
    if (speed < 262) return 'GUARD WEIGHT';
    if (speed < 300) return 'FRONT-HOUSE DRAW';
    if (speed < 342) return 'DRAW TO THE BUTTON';
    if (speed < 392) return 'BACK-HOUSE DRAW';
    if (speed < 452) return 'HIT WEIGHT';
    if (speed < 525) return 'TAKE-OUT WEIGHT';
    return 'PEEL WEIGHT';
  };
})();
