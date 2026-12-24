'use strict';

/* Web Audio 合成的轻音效；默认关闭，不读任何音频文件。 */
let audio = null;
let noiseBuffer = null;

function tone(freq, { to = freq, gain = .05, time = .2, delay = 0 } = {}) {
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator(), amp = audio.createGain();
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + time);
  amp.gain.setValueAtTime(.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + .012);
  amp.gain.exponentialRampToValueAtTime(.0001, t + time);
  osc.connect(amp).connect(audio.destination);
  osc.start(t);
  osc.stop(t + time + .05);
}

function noise(freq, { gain = .04, time = .14 } = {}) {
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = audio.currentTime;
  const src = audio.createBufferSource(), band = audio.createBiquadFilter(), amp = audio.createGain();
  src.buffer = noiseBuffer;
  band.type = 'bandpass';
  band.frequency.setValueAtTime(freq, t);
  band.frequency.exponentialRampToValueAtTime(freq * .55, t + time);
  band.Q.value = .8;
  amp.gain.setValueAtTime(.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + time * .3);
  amp.gain.exponentialRampToValueAtTime(.0001, t + time);
  src.connect(band).connect(amp).connect(audio.destination);
  src.start(t);
  src.stop(t + time);
}

const SOUNDS = {
  page: () => noise(3200),
  stamp: () => { tone(170, { to: 70, gain: .12, time: .16 }); noise(900, { gain: .05, time: .06 }); },
  drop: () => { tone(620, { to: 1350, gain: .05, time: .11 }); tone(820, { to: 1600, gain: .025, time: .09, delay: .12 }); },
  // 古磬：基音加两个非整数泛音，长余韵
  chime: () => [[523, .05], [1415, .018], [2620, .008]].forEach(([f, gain]) => tone(f, { gain, time: 1.6 })),
};

function playSound(name) {
  if (!state.settings.sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    SOUNDS[name]();
  } catch (e) { /* 浏览器不支持就安静 */ }
}
