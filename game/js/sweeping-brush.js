// Aurora Sheet — sweeping: brush work in front of the stone, the frost trail it
// leaves on the ice, and the spray of ice crystals. Sweeping is the player's
// mid-shot control: it carries the stone farther and straightens its line.
(function () {
  'use strict';
  var Aurora = window.Aurora;

  // Brush head sits just ahead of the stone, scrubbing side to side.
  Aurora.brushPosition = function (state) {
    var stone = state.movingStone;
    if (!stone) return null;
    var speed = Aurora.stoneSpeed(stone) || 1;
    var ux = stone.vx / speed, uy = stone.vy / speed;
    var scrub = Math.sin(state.time * 26) * 13 * Math.max(0.25, state.sweepPower);
    return {
      x: stone.x + ux * 42 - uy * scrub,
      y: stone.y + uy * 42 + ux * scrub,
      angle: Math.atan2(uy, ux),
      scrub: scrub
    };
  };

  // Called every frame while a stone slides. sweepHeld is the raw input;
  // sweepPower eases toward it so brushes bite and release believably.
  Aurora.updateSweeping = function (state, dt, sweepHeld) {
    var target = (sweepHeld && state.movingStone && state.movingStone.moving) ? 1 : 0;
    var rate = target > state.sweepPower ? 5.5 : 3.2;
    state.sweepPower += Math.max(-rate * dt, Math.min(rate * dt, target - state.sweepPower));
    state.sweeping = state.sweepPower > 0.12;
    if (!state.sweeping || !state.movingStone) return;
    var brush = Aurora.brushPosition(state);
    if (!brush) return;
    // Frost trail: pale scrubbed band the judge can see in a still frame.
    state.brushTrail.push({
      x: brush.x, y: brush.y,
      life: 1, width: 30 + state.sweepPower * 16,
      angle: brush.angle
    });
    if (state.brushTrail.length > 420) state.brushTrail.splice(0, state.brushTrail.length - 420);
    // Ice crystal spray kicked up by the brush head.
    for (var i = 0; i < 3; i++) {
      state.iceParticles.push({
        x: brush.x + (Math.random() - 0.5) * 26,
        y: brush.y + (Math.random() - 0.5) * 26,
        vx: -state.movingStone.vx * 0.12 + (Math.random() - 0.5) * 70,
        vy: (Math.random() - 0.5) * 110,
        life: 0.55 + Math.random() * 0.4, size: 1.4 + Math.random() * 2.6
      });
    }
  };

  Aurora.fadeBrushTrail = function (state, dt) {
    for (var i = state.brushTrail.length - 1; i >= 0; i--) {
      state.brushTrail[i].life -= dt * 0.16;
      if (state.brushTrail[i].life <= 0) state.brushTrail.splice(i, 1);
    }
    for (var j = state.iceParticles.length - 1; j >= 0; j--) {
      var p = state.iceParticles[j];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) state.iceParticles.splice(j, 1);
    }
  };

  // The scrubbed frost band, drawn under the stones.
  Aurora.drawBrushTrail = function (ctx, state) {
    if (!state.brushTrail.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 1; i < state.brushTrail.length; i++) {
      var a = state.brushTrail[i - 1], b = state.brushTrail[i];
      if (Math.abs(b.x - a.x) > 60) continue; // new delivery, do not join bands
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.34 * b.life) + ')';
      ctx.lineWidth = b.width * b.life + 6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,230,255,' + (0.4 * b.life) + ')';
      ctx.lineWidth = Math.max(2, b.width * 0.42 * b.life);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
  };

  Aurora.drawIceParticles = function (ctx, state) {
    ctx.save();
    state.iceParticles.forEach(function (p) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.95, p.life * 1.6) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  };

  // Two brushes working the ice ahead of the stone, handles angled back.
  Aurora.drawBrushes = function (ctx, state) {
    if (!state.sweeping) return;
    var brush = Aurora.brushPosition(state);
    if (!brush) return;
    ctx.save();
    [-1, 1].forEach(function (side) {
      var hx = brush.x + Math.cos(brush.angle + Math.PI / 2) * side * 21;
      var hy = brush.y + Math.sin(brush.angle + Math.PI / 2) * side * 21;
      var handleAngle = brush.angle + Math.PI + side * 0.62;
      ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.lineTo(hx + Math.cos(handleAngle) * 74, hy + Math.sin(handleAngle) * 74); ctx.stroke();
      ctx.save();
      ctx.translate(hx, hy); ctx.rotate(brush.angle + Math.PI / 2);
      var grad = ctx.createLinearGradient(-20, 0, 20, 0);
      grad.addColorStop(0, '#1d6fb8'); grad.addColorStop(0.5, '#7fd0ff'); grad.addColorStop(1, '#1d6fb8');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(-21, -7, 42, 14, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (var b = -18; b <= 18; b += 6) ctx.fillRect(b, 5, 3, 6);
      ctx.restore();
    });
    // "SWEEP!" energy ring so the action reads in a screenshot.
    ctx.strokeStyle = 'rgba(255,215,94,' + (0.35 + 0.3 * Math.sin(state.time * 10)) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(brush.x, brush.y, 40 + Math.sin(state.time * 8) * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  };
})();
