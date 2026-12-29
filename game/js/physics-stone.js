// Aurora Sheet — stone physics: ice friction, rotation curl, sweeping effect,
// and elastic stone-on-stone collisions. Pure simulation, no drawing here.
(function () {
  'use strict';
  var Aurora = window.Aurora;

  // Tuned so a 322 px/s draw from the hack dies on the button, a guard weight
  // stops in front of the house, and peel weight clears the sheet.
  Aurora.ICE_FRICTION = 58;        // px/s^2 of sliding deceleration
  Aurora.CURL_STRENGTH = 22;       // lateral pull from rotation
  Aurora.SWEEP_FRICTION_KEEP = 0.5;  // sweeping halves friction: stone runs farther
  Aurora.SWEEP_CURL_KEEP = 0.28;     // and mostly straightens the line
  Aurora.RESTITUTION = 0.93;       // granite-on-granite liveliness

  var nextStoneId = 1;
  Aurora.makeStone = function (team, x, y) {
    return {
      id: nextStoneId++, team: team, x: x, y: y,
      vx: 0, vy: 0, spin: 0, angle: Math.random() * Math.PI * 2,
      distToButton: 9999, moving: false, delivered: false, removed: false
    };
  };

  Aurora.cloneStone = function (stone) {
    return {
      id: stone.id, team: stone.team, x: stone.x, y: stone.y,
      vx: stone.vx, vy: stone.vy, spin: stone.spin, angle: stone.angle,
      distToButton: stone.distToButton, moving: stone.moving,
      delivered: stone.delivered, removed: stone.removed
    };
  };

  Aurora.stoneSpeed = function (stone) {
    return Math.sqrt(stone.vx * stone.vx + stone.vy * stone.vy);
  };

  // One physics step for a single stone. Curl grows as the stone slows — the
  // late break every curler plans around — because the turning handle grips
  // more as forward speed bleeds off.
  Aurora.stepStoneMotion = function (stone, dt, sweepAmount) {
    var speed = Aurora.stoneSpeed(stone);
    if (speed < 2.2) { stone.vx = 0; stone.vy = 0; stone.moving = false; return; }
    var ux = stone.vx / speed, uy = stone.vy / speed;
    var friction = Aurora.ICE_FRICTION * (1 - sweepAmount * (1 - Aurora.SWEEP_FRICTION_KEEP));
    var curlKeep = 1 - sweepAmount * (1 - Aurora.SWEEP_CURL_KEEP);
    var curlAccel = stone.spin * Aurora.CURL_STRENGTH * (160 / (speed + 90)) * curlKeep;
    // Lateral direction: perpendicular to travel, sign set by in/out turn.
    var px = -uy, py = ux;
    stone.vx += (px * curlAccel - ux * friction) * dt;
    stone.vy += (py * curlAccel - uy * friction) * dt;
    var newSpeed = Aurora.stoneSpeed(stone);
    if (newSpeed > speed) { // friction must never add energy
      stone.vx *= speed / newSpeed; stone.vy *= speed / newSpeed;
    }
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * (0.55 + 60 / (speed + 60));
    stone.moving = Aurora.stoneSpeed(stone) >= 2.2;
    if (!stone.moving) { stone.vx = 0; stone.vy = 0; }
  };

  // Equal-mass elastic collision with a little energy loss. Returns impact
  // strength (closing speed) so the caller can play the granite click.
  Aurora.collideStones = function (a, b) {
    var S = Aurora.SHEET;
    var dx = b.x - a.x, dy = b.y - a.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var minDist = S.stoneRadius * 2;
    if (dist === 0 || dist >= minDist) return 0;
    var nx = dx / dist, ny = dy / dist;
    var overlap = (minDist - dist) / 2;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;
    var closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return 0;
    var impulse = closing * (1 + Aurora.RESTITUTION) / 2;
    a.vx -= impulse * nx; a.vy -= impulse * ny;
    b.vx += impulse * nx; b.vy += impulse * ny;
    // A struck stone picks up a whisper of the striker's rotation.
    b.spin += a.spin * 0.18;
    a.moving = Aurora.stoneSpeed(a) >= 2.2;
    b.moving = Aurora.stoneSpeed(b) >= 2.2;
    return closing;
  };

  Aurora.stoneOutOfPlay = function (stone) {
    var S = Aurora.SHEET;
    if (stone.y - S.stoneRadius < S.iceTop + 6) return true;
    if (stone.y + S.stoneRadius > S.iceBottom - 6) return true;
    if (stone.x - S.stoneRadius > S.backLineX) return true;
    return false;
  };

  // Advance every stone on the sheet. onImpact(strength, x, y) is optional.
  Aurora.stepAllStones = function (state, dt, onImpact) {
    var subSteps = 3, h = dt / subSteps, i, j;
    for (var s = 0; s < subSteps; s++) {
      for (i = 0; i < state.stones.length; i++) {
        var stone = state.stones[i];
        if (!stone.moving) continue;
        var sweep = (state.movingStone === stone) ? state.sweepPower : 0;
        Aurora.stepStoneMotion(stone, h, sweep);
      }
      for (i = 0; i < state.stones.length; i++) {
        for (j = i + 1; j < state.stones.length; j++) {
          var a = state.stones[i], b = state.stones[j];
          if (!a.moving && !b.moving) continue;
          var hit = Aurora.collideStones(a, b);
          if (hit > 4) {
            state.contactMade = true;
            if (onImpact) onImpact(hit, (a.x + b.x) / 2, (a.y + b.y) / 2);
          }
        }
      }
    }
    // Stones that leave the sheet are taken off at once, as in a real game.
    for (i = state.stones.length - 1; i >= 0; i--) {
      if (Aurora.stoneOutOfPlay(state.stones[i])) {
        state.stones[i].removed = true;
        state.stones.splice(i, 1);
      }
    }
    Aurora.refreshStoneDistances(state);
  };

  Aurora.anyStoneMoving = function (state) {
    return state.stones.some(function (stone) { return stone.moving; });
  };

  // Delivery velocity from an aim: direction hack -> broom target, speed = weight.
  Aurora.deliveryVelocity = function (aim) {
    var S = Aurora.SHEET;
    var dx = aim.targetX - S.hackX, dy = aim.targetY - S.centerY;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    return { vx: dx / len * aim.weight, vy: dy / len * aim.weight };
  };

  // Run a shot in a cloned world (aim prediction + AI shot search share this).
  // Returns the path points, where the delivered stone stops, and final stones.
  Aurora.simulateShot = function (state, team, aim, recordPath) {
    var S = Aurora.SHEET;
    var ghost = {
      stones: state.stones.map(Aurora.cloneStone),
      movingStone: null, sweepPower: 0, contactMade: false
    };
    var stone = Aurora.makeStone(team, S.hackX, S.centerY);
    var v = Aurora.deliveryVelocity(aim);
    stone.vx = v.vx; stone.vy = v.vy; stone.spin = aim.spin; stone.moving = true;
    ghost.stones.push(stone);
    ghost.movingStone = stone;
    var path = recordPath ? [{ x: stone.x, y: stone.y }] : null;
    var dt = 1 / 60, steps = 0;
    while (Aurora.anyStoneMoving(ghost) && steps < 60 * 14) {
      Aurora.stepAllStones(ghost, dt, null);
      steps++;
      if (path && steps % 4 === 0) path.push({ x: stone.x, y: stone.y });
      if (stone.removed) break;
    }
    if (path) path.push({ x: stone.x, y: stone.y });
    Aurora.refreshStoneDistances(ghost);
    return { path: path, stone: stone, stones: ghost.stones, contact: ghost.contactMade };
  };
})();
