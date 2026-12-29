// Aurora Sheet — synthesized rink sounds with WebAudio. No audio files:
// granite clicks, ice rumble, brush swishes and a soft score chime.
(function () {
  'use strict';
  var Aurora = window.Aurora;
  var ctx = null, slideGain = null, slideSource = null;

  function ensureContext(state) {
    if (state.muted) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    var buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Continuous ice rumble while a stone slides; level follows speed + sweeping.
  Aurora.updateSlideSound = function (state, speed) {
    if (state.muted || speed < 6) {
      if (slideGain) slideGain.gain.value *= 0.82;
      return;
    }
    if (!ensureContext(state)) return;
    if (!slideSource) {
      slideSource = ctx.createBufferSource();
      slideSource.buffer = noiseBuffer(2);
      slideSource.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      slideGain = ctx.createGain(); slideGain.gain.value = 0;
      slideSource.connect(filter); filter.connect(slideGain); slideGain.connect(ctx.destination);
      slideSource.start();
    }
    var level = Math.min(0.16, speed / 2600) + state.sweepPower * 0.05;
    slideGain.gain.setTargetAtTime(level, ctx.currentTime, 0.08);
  };

  Aurora.stopSlideSound = function () {
    if (slideGain && ctx) slideGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  };

  // Granite-on-granite click, brighter and louder with impact strength.
  Aurora.playStoneClick = function (state, strength) {
    if (!ensureContext(state)) return;
    var t = ctx.currentTime;
    [1180, 1970, 2860].forEach(function (freq, i) {
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq * (0.94 + Math.random() * 0.12);
      var peak = Math.min(0.3, strength / 700) / (i + 1);
      gain.gain.setValueAtTime(peak, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16 - i * 0.03);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.18);
    });
  };

  // Brush swish burst while sweeping hard.
  Aurora.playSweepSwish = function (state) {
    if (!ensureContext(state)) return;
    var source = ctx.createBufferSource();
    source.buffer = noiseBuffer(0.22);
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 2400; filter.Q.value = 0.8;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    source.start();
  };

  // Two-note chime when an end is scored; low tone for a blank.
  Aurora.playScoreChime = function (state, scored) {
    if (!ensureContext(state)) return;
    var notes = scored ? [659.25, 987.77] : [392, 329.63];
    notes.forEach(function (freq, i) {
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      var t = ctx.currentTime + i * 0.16;
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.6);
    });
  };
})();
