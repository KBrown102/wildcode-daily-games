/* ==========================================================================
 * ui/audio.js —— UI 层 · 音效（极简 WebAudio）
 * 暴露：window.GT.Audio.beep(freq, dur, type)
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  let actx = null;
  function beep(freq, dur, type){
    if(!window.GT || !window.GT.State || !window.GT.State.G.sound) return;
    try{
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || "sine";
      o.frequency.value = freq;
      o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.18, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
      o.start(); o.stop(actx.currentTime + dur);
    }catch(e){}
  }

  GT.Audio = { beep };
})();