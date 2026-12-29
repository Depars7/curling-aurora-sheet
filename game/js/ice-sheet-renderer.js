// Aurora Sheet — drawing the rink from above: night ice under northern lights,
// the house rings, granite stones, aim prediction, and shot callouts.
(function () {
  'use strict';
  var Aurora = window.Aurora;
  var S = Aurora.SHEET;
  var iceLayer = null;   // pre-rendered pebbled ice, rebuilt once

  // Deterministic pseudo-random so the ice pebble is identical every load.
  function seededRandom(seed) {
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function buildIceLayer() {
    iceLayer = document.createElement('canvas');
    iceLayer.width = S.width; iceLayer.height = S.height;
    var c = iceLayer.getContext('2d');
    var rand = seededRandom(20261228);
    // Night surround: deep arctic blue with aurora ribbons top and bottom.
    var sky = c.createLinearGradient(0, 0, 0, S.height);
    sky.addColorStop(0, '#06182e'); sky.addColorStop(0.5, '#0a2748'); sky.addColorStop(1, '#051222');
    c.fillStyle = sky; c.fillRect(0, 0, S.width, S.height);
    for (var band = 0; band < 3; band++) {
      var hue = ['rgba(90,255,180,', 'rgba(110,210,255,', 'rgba(190,140,255,'][band];
      [26 - band * 7, S.height - 26 + band * 7].forEach(function (baseY) {
        c.beginPath();
        for (var x = 0; x <= S.width; x += 16) {
          var y = baseY + Math.sin(x / 190 + band * 1.7) * 13 + Math.sin(x / 67 + band) * 4;
          if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.strokeStyle = hue + (0.34 - band * 0.09) + ')';
        c.lineWidth = 15 - band * 3.5; c.lineCap = 'round'; c.stroke();
      });
    }
    // Stars in the night margins.
    c.fillStyle = 'rgba(255,255,255,.8)';
    for (var i = 0; i < 130; i++) {
      var sx = rand() * S.width, sy = rand() < 0.5 ? rand() * 50 : S.height - rand() * 50;
      c.globalAlpha = 0.25 + rand() * 0.75;
      c.fillRect(sx, sy, rand() < 0.12 ? 2.4 : 1.4, rand() < 0.12 ? 2.4 : 1.4);
    }
    c.globalAlpha = 1;
    // Snow banks hugging the sheet.
    c.fillStyle = '#dcefff';
    roundRectPath(c, S.iceLeft - 16, S.iceTop - 14, (S.iceRight - S.iceLeft) + 32, (S.iceBottom - S.iceTop) + 28, 26);
    c.fill();
    c.fillStyle = 'rgba(160,205,245,.55)';
    for (var b = 0; b < 90; b++) {
      var bx = S.iceLeft - 12 + rand() * (S.iceRight - S.iceLeft + 24);
      var by = rand() < 0.5 ? S.iceTop - 13 + rand() * 10 : S.iceBottom + 3 + rand() * 10;
      c.beginPath(); c.arc(bx, by, 3 + rand() * 7, 0, Math.PI * 2); c.fill();
    }
    // The ice itself: pale blue-white with a soft centre sheen.
    var ice = c.createLinearGradient(0, S.iceTop, 0, S.iceBottom);
    ice.addColorStop(0, '#cfe9fb'); ice.addColorStop(0.5, '#f2faff'); ice.addColorStop(1, '#c8e4f8');
    c.fillStyle = ice;
    roundRectPath(c, S.iceLeft, S.iceTop, S.iceRight - S.iceLeft, S.iceBottom - S.iceTop, 18);
    c.fill();
    // Aurora reflection sheens along both edges of the ice.
    [['rgba(90,255,180,.20)', S.iceTop], ['rgba(190,140,255,.18)', S.iceBottom - 46]].forEach(function (sheen) {
      var g = c.createLinearGradient(0, sheen[1], 0, sheen[1] + 46);
      g.addColorStop(0, sheen[0]); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(S.iceLeft + 8, sheen[1], S.iceRight - S.iceLeft - 16, 46);
    });
    // Pebbled texture: thousands of frozen droplets catching light.
    for (var p = 0; p < 2600; p++) {
      var px = S.iceLeft + rand() * (S.iceRight - S.iceLeft);
      var py = S.iceTop + rand() * (S.iceBottom - S.iceTop);
      c.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(140,190,235,.35)';
      c.beginPath(); c.arc(px, py, 0.8 + rand() * 1.5, 0, Math.PI * 2); c.fill();
    }
    // Faint skate/slide scratches running the length of the sheet.
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1;
    for (var sc = 0; sc < 46; sc++) {
      var y0 = S.iceTop + 14 + rand() * (S.iceBottom - S.iceTop - 28);
      c.beginPath(); c.moveTo(S.iceLeft + 20 + rand() * 200, y0);
      c.lineTo(S.iceRight - 20 - rand() * 200, y0 + (rand() - 0.5) * 9); c.stroke();
    }
    drawSheetMarkings(c);
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawSheetMarkings(c) {
    // Centre line and tee line.
    c.strokeStyle = 'rgba(30,90,160,.4)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(S.iceLeft + 6, S.centerY); c.lineTo(S.iceRight - 6, S.centerY); c.stroke();
    c.beginPath(); c.moveTo(S.teeX, S.iceTop + 6); c.lineTo(S.teeX, S.iceBottom - 6); c.stroke();
    // Hog lines (red) and back line.
    c.fillStyle = 'rgba(215,38,61,.85)';
    c.fillRect(S.nearHogX - 3, S.iceTop + 4, 6, S.iceBottom - S.iceTop - 8);
    c.fillRect(S.farHogX - 3, S.iceTop + 4, 6, S.iceBottom - S.iceTop - 8);
    c.fillStyle = 'rgba(30,90,160,.75)';
    c.fillRect(S.backLineX - 2, S.iceTop + 4, 5, S.iceBottom - S.iceTop - 8);
    // The house: 12-foot blue, white, 4-foot red, white button — classic rings.
    var rings = [
      [S.houseRadius, '#1d6fb8'], [S.eightFootRadius, '#f7fcff'],
      [S.fourFootRadius, '#d7263d'], [S.buttonRadius, '#f7fcff']
    ];
    rings.forEach(function (ring) {
      c.beginPath(); c.arc(S.teeX, S.centerY, ring[0], 0, Math.PI * 2);
      c.fillStyle = ring[1]; c.fill();
      c.strokeStyle = 'rgba(10,40,80,.35)'; c.lineWidth = 1.5; c.stroke();
    });
    c.beginPath(); c.arc(S.teeX, S.centerY, 4, 0, Math.PI * 2);
    c.fillStyle = '#123a5e'; c.fill();
    // Hack: the foothold stones are delivered from.
    c.fillStyle = '#33506f';
    roundRectPath(c, S.hackX - 26, S.centerY - 30, 16, 60, 5); c.fill();
    c.fillStyle = 'rgba(255,255,255,.65)';
    for (var h = 0; h < 4; h++) c.fillRect(S.hackX - 23, S.centerY - 24 + h * 14, 10, 5);
    // Painted labels a first-time viewer can read.
    c.fillStyle = 'rgba(18,58,94,.78)';
    c.font = '800 13px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center';
    c.fillText('HOG LINE', S.farHogX, S.iceBottom - 14);
    c.fillText('THE HOUSE', S.teeX, S.centerY - S.houseRadius - 12);
    c.fillText('HACK', S.hackX - 18, S.centerY + 58);
    c.save();
    c.translate(S.iceLeft + 24, S.centerY); c.rotate(-Math.PI / 2);
    c.fillStyle = 'rgba(18,58,94,.45)'; c.font = '800 15px "Segoe UI", Arial, sans-serif';
    c.fillText('A U R O R A   S H E E T', 0, 0);
    c.restore();
  }

  // One granite stone: shadow, polished body, coloured handle, rotation mark.
  Aurora.drawStone = function (ctx, stone, glow) {
    var team = Aurora.TEAMS[stone.team], r = S.stoneRadius;
    ctx.save();
    ctx.fillStyle = 'rgba(10,35,65,.32)';
    ctx.beginPath(); ctx.ellipse(stone.x + 4, stone.y + 7, r + 2, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
    if (glow) {
      ctx.strokeStyle = 'rgba(255,215,94,.95)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 6 + Math.sin(Date.now() / 180) * 1.6, 0, Math.PI * 2); ctx.stroke();
    }
    var body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r + 2);
    body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#c9d6e2'); body.addColorStop(1, '#7e93a8');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,55,85,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    // Granite speckle.
    ctx.fillStyle = 'rgba(70,95,120,.5)';
    for (var i = 0; i < 7; i++) {
      var a = stone.angle * 0.4 + i * 2.4;
      ctx.fillRect(stone.x + Math.cos(a) * r * 0.72 - 1, stone.y + Math.sin(a) * r * 0.72 - 1, 2.2, 2.2);
    }
    // Coloured top cap + handle, rotating with the stone so curl is visible.
    var cap = ctx.createRadialGradient(stone.x - 4, stone.y - 5, 2, stone.x, stone.y, r * 0.78);
    cap.addColorStop(0, team.light); cap.addColorStop(0.6, team.main); cap.addColorStop(1, team.dark);
    ctx.fillStyle = cap;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r * 0.76, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(stone.x, stone.y); ctx.rotate(stone.angle);
    ctx.fillStyle = '#18222f';
    ctx.beginPath(); ctx.roundRect(-11, -3.4, 22, 6.8, 3.4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.arc(11, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); ctx.ellipse(stone.x - 7, stone.y - 9, 6, 3.4, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  // Dashed predicted path with the curl bend, ghost stone where it would stop.
  Aurora.drawAimPrediction = function (ctx, state) {
    var sim = Aurora.simulateShot(state, state.turnTeam, state.aim, true);
    ctx.save();
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 1; i < sim.path.length; i++) {
        var t = i / sim.path.length;
        // Dark underlay first so the dashed line reads on white ice.
        ctx.strokeStyle = pass === 0
          ? 'rgba(14,64,120,' + (0.75 - t * 0.25) + ')'
          : 'rgba(255,215,94,' + (0.98 - t * 0.3) + ')';
        ctx.lineWidth = (pass === 0 ? 7.4 : 4.2) - t * 1.6;
        ctx.setLineDash([11, 9]);
        ctx.beginPath(); ctx.moveTo(sim.path[i - 1].x, sim.path[i - 1].y);
        ctx.lineTo(sim.path[i].x, sim.path[i].y); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    // Broom target the skip is holding.
    var aim = state.aim;
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(aim.targetX, aim.targetY, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aim.targetX - 22, aim.targetY); ctx.lineTo(aim.targetX - 8, aim.targetY);
    ctx.moveTo(aim.targetX + 8, aim.targetY); ctx.lineTo(aim.targetX + 22, aim.targetY);
    ctx.moveTo(aim.targetX, aim.targetY - 22); ctx.lineTo(aim.targetX, aim.targetY - 8);
    ctx.moveTo(aim.targetX, aim.targetY + 8); ctx.lineTo(aim.targetX, aim.targetY + 22);
    ctx.stroke();
    // Ghost of the resting stone (or the contact point on a take-out).
    if (!sim.stone.removed) {
      ctx.globalAlpha = 0.55;
      Aurora.drawStone(ctx, sim.stone, false);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(10,40,80,.85)';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(sim.contact && state.aim.weight >= 400 ? 'CONTACT!' : 'STOPS HERE', sim.stone.x, sim.stone.y - 30);
    }
    ctx.restore();
    return sim;
  };

  // Full frame: ice, frost trail, stones, brushes, callouts.
  Aurora.renderSheet = function (ctx, state) {
    if (!iceLayer) buildIceLayer();
    ctx.save();
    ctx.clearRect(0, 0, S.width, S.height);
    // Gentle camera push toward the moving stone, never cropping the house.
    if (state.cameraZoom > 1.001 && state.movingStone) {
      var fx = Math.min(900, Math.max(380, state.movingStone.x));
      ctx.translate(fx, S.centerY); ctx.scale(state.cameraZoom, state.cameraZoom);
      ctx.translate(-fx, -S.centerY);
    }
    ctx.drawImage(iceLayer, 0, 0);
    Aurora.drawBrushTrail(ctx, state);
    var counting = Aurora.scoreEnd(state).counting;
    var countingIds = {};
    counting.forEach(function (stone) { countingIds[stone.id] = true; });
    var sorted = state.stones.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (stone) {
      Aurora.drawStone(ctx, stone, !!countingIds[stone.id] && !stone.moving);
    });
    // Stone waiting at the hack while aiming.
    if (state.phase === 'aim' || state.phase === 'practiceAim' || state.phase === 'aiWait') {
      var waiting = Aurora.makeStone(state.turnTeam, S.hackX, S.centerY);
      waiting.angle = state.aim.spin > 0 ? 0.5 : -0.5;
      Aurora.drawStone(ctx, waiting, false);
      if (state.phase !== 'aiWait') Aurora.drawAimPrediction(ctx, state);
    }
    Aurora.drawBrushes(ctx, state);
    Aurora.drawIceParticles(ctx, state);
    ctx.restore();
    Aurora.drawSheetCallout(ctx, state);
  };

  // Big readable banner over the ice: whose stone, what just happened.
  Aurora.drawSheetCallout = function (ctx, state) {
    if (!state.message) return;
    ctx.save();
    ctx.font = '800 25px "Segoe UI", Arial, sans-serif';
    var w = Math.max(ctx.measureText(state.message).width + 52, 330);
    var x = (S.width - w) / 2, y = 8;
    ctx.fillStyle = 'rgba(6,22,42,.88)';
    ctx.beginPath(); ctx.roundRect(x, y, w, state.messageSub ? 62 : 44, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(125,255,196,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(state.message, S.width / 2, y + 31);
    if (state.messageSub) {
      ctx.font = '600 14.5px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#b9d6f2';
      ctx.fillText(state.messageSub, S.width / 2, y + 53);
    }
    ctx.restore();
  };
})();
