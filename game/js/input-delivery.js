// Aurora Sheet — keyboard and mouse delivery controls.
// Aim with arrows or by dragging the broom, set turn with A/D, weight with
// W/S, deliver with Enter, and sweep by holding Space or scrubbing the mouse.
(function () {
  'use strict';
  var Aurora = window.Aurora;
  var S = Aurora.SHEET;

  Aurora.clampAim = function (state) {
    state.aim.targetX = Math.max(S.farHogX - 60, Math.min(S.iceRight - 30, state.aim.targetX));
    state.aim.targetY = Math.max(S.iceTop + 26, Math.min(S.iceBottom - 26, state.aim.targetY));
    state.aim.weight = Math.max(212, Math.min(598, state.aim.weight));
  };

  // handlers: deliver(), setSpin(n), setWeight(n), setSweepHeld(bool),
  //           aimChanged(), showMenu()
  // getState lets one binding survive match restarts that replace the state.
  Aurora.bindInput = function (canvas, getState, handlers) {
    var state = new Proxy({}, {
      get: function (_, key) { return getState()[key]; },
      set: function (_, key, value) { getState()[key] = value; return true; }
    });
    var draggingAim = false;
    var lastMouse = null, scrubEnergy = 0;

    function canvasPoint(event) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * S.width / rect.width,
        y: (event.clientY - rect.top) * S.height / rect.height
      };
    }
    function aiming() { return state.phase === 'aim' || state.phase === 'practiceAim'; }
    function sliding() { return state.phase === 'sliding' || state.phase === 'practiceSliding'; }

    canvas.addEventListener('pointerdown', function (event) {
      var p = canvasPoint(event);
      if (aiming()) {
        draggingAim = true;
        state.aim.targetX = p.x; state.aim.targetY = p.y;
        Aurora.clampAim(state); handlers.aimChanged();
      } else if (sliding()) {
        handlers.setSweepHeld(true); // press-and-hold sweeping
      }
    });
    canvas.addEventListener('pointermove', function (event) {
      var p = canvasPoint(event);
      if (draggingAim && aiming()) {
        state.aim.targetX = p.x; state.aim.targetY = p.y;
        Aurora.clampAim(state); handlers.aimChanged();
      } else if (sliding() && lastMouse) {
        // Fast side-to-side scrubbing in front of the stone also sweeps.
        scrubEnergy += Math.abs(p.x - lastMouse.x) + Math.abs(p.y - lastMouse.y);
        if (scrubEnergy > 130) { handlers.setSweepHeld(true); scrubEnergy = 0; }
      }
      lastMouse = p;
    });
    ['pointerup', 'pointerleave'].forEach(function (name) {
      canvas.addEventListener(name, function () {
        draggingAim = false;
        if (sliding()) handlers.setSweepHeld(false);
      });
    });
    canvas.addEventListener('wheel', function (event) {
      if (!aiming()) return;
      event.preventDefault();
      state.aim.weight += event.deltaY < 0 ? 7 : -7;
      Aurora.clampAim(state); handlers.aimChanged();
    }, { passive: false });

    document.addEventListener('keydown', function (event) {
      var key = event.key.toLowerCase();
      if (key === ' ' || key === 'spacebar') {
        event.preventDefault();
        if (sliding()) handlers.setSweepHeld(true);
        return;
      }
      if (key === 'enter') {
        if (aiming()) handlers.deliver();
        else if (handlers.confirm) handlers.confirm();
        return;
      }
      if (!aiming()) return;
      var step = event.shiftKey ? 16 : 6;
      if (key === 'arrowleft') state.aim.targetX -= step;
      else if (key === 'arrowright') state.aim.targetX += step;
      else if (key === 'arrowup') state.aim.targetY -= step;
      else if (key === 'arrowdown') state.aim.targetY += step;
      else if (key === 'a') handlers.setSpin(-1);
      else if (key === 'd') handlers.setSpin(1);
      else if (key === 'w') state.aim.weight += 6;
      else if (key === 's') state.aim.weight -= 6;
      else return;
      event.preventDefault();
      Aurora.clampAim(state); handlers.aimChanged();
    });
    document.addEventListener('keyup', function (event) {
      if (event.key === ' ' || event.key === 'Spacebar') handlers.setSweepHeld(false);
    });
  };
})();
