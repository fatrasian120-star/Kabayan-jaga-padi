// SFX mengikuti waktu narasi:  node render.js sfx sfx.wav
const path = require('path'), cp = require('child_process');
module.exports = (total, out) => {
  const ev = [], at = (t, name, db, extra = {}) => ev.push({t, name, db, ...extra});
  at(0, 'amb_siang', -21, {dur: 47.6, loop: true}); at(47.6, 'amb_malam', -23, {dur: 16.1, loop: true}); at(63.7, 'amb_siang', -21, {dur: total - 63.7, loop: true});
  at(.2, 'shimmer', -19); at(.6, 'burung', -22); at(1.6, 'bebek', -24); at(2.6, 'kerbau', -22);
  at(4.9, 'pop', -15); at(5.0, 'hit', -20); at(6.6, 'burung', -19); at(9.2, 'pop', -17); at(10.4, 'shimmer', -19);
  for (let t = 12.45; t < 16.5; t += .44) at(t, 'wood', -25);
  at(13.4, 'pop', -16); at(13.6, 'burung', -22); at(15.9, 'pop', -16); at(18.4, 'cloth', -20); at(19.2, 'ngorok', -22);
  at(20.85, 'ding', -11); at(20.85, 'pop', -13); at(22.2, 'wood', -15); at(22.55, 'thud', -18); at(22.95, 'pop', -13);
  at(24.5, 'cloth', -13); at(25.6, 'cloth', -12); at(25.65, 'pop', -15); at(26.55, 'cloth', -18); at(27.7, 'pop', -12); at(27.75, 'shimmer', -16); at(29.1, 'shimmer', -15); at(30.2, 'pop', -18);
  for (let t = 31.65; t < 32.7; t += .34) at(t, 'wood', -23); at(32.85, 'woodslide', -20); at(33.6, 'thud', -15);
  at(31.9, 'hujan', -25, {dur: 3.4}); at(33.8, 'ngorok', -15); at(34.8, 'ngorok', -15);
  at(35.4, 'shimmer', -17); at(36.0, 'burung', -15); at(38.0, 'burung', -14); at(38.3, 'ngorok', -22);
  at(39.6, 'kawanan', -18, {dur: 3}); for (let t = 39.7; t < 41.2; t += .23) at(t, 'wood', -28);
  at(41.4, 'kawanan', -15, {dur: 3}); at(44.2, 'kawanan', -18, {dur: 3}); at(44.8, 'pop', -17); at(45.5, 'pop', -18);
  at(47.6, 'woodslide', -20); for (let t = 47.8; t < 49.7; t += .4) at(t, 'wood', -23);
  at(50.3, 'boom', -13); at(50.35, 'hit', -15); at(50.5, 'kawanan', -18, {dur: 2.6}); at(52.0, 'bebek', -24);
  at(53.7, 'pop', -17); at(54.5, 'pop', -19); at(55.1, 'woodslide', -22); at(55.85, 'thud', -17); at(58.7, 'cloth', -21); at(61.7, 'shimmer', -18);
  at(63.5, 'woodslide', -19); at(64.0, 'burung', -15); at(65.4, 'kerbau', -23); at(66.6, 'burung', -19); at(68.3, 'cloth', -20); at(68.9, 'burung', -20);
  at(70.35, 'hit', -10); at(70.4, 'boom', -15); at(70.45, 'kawanan', -20, {dur: 1.1}); at(71.5, 'pop', -17); at(72.0, 'bebek', -16); at(72.3, 'popper', -18);
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'], chains = [], labels = ['[0:a]'];
  ev.forEach((e, i) => {
    if (e.loop) args.push('-stream_loop', '-1');
    args.push('-i', path.join(__dirname, 'sfx', e.name + '.ogg'));
    const f = ['aformat=sample_rates=48000:channel_layouts=stereo'];
    if (e.dur) f.push(`atrim=0:${e.dur}`, 'afade=t=in:d=0.12', `afade=t=out:st=${Math.max(0, e.dur - .35).toFixed(2)}:d=0.35`);
    f.push(`volume=${e.db}dB`, `adelay=${Math.round(e.t * 1000)}:all=1`);
    chains.push(`[${i + 1}:a]${f.join(',')}[s${i}]`); labels.push(`[s${i}]`);
  });
  chains.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.89:level=false[o]`);
  cp.execFileSync('ffmpeg', [...args, '-filter_complex', chains.join(';'), '-map', '[o]', '-c:a', 'pcm_s16le', out], {stdio: 'inherit'});
  console.log('sfx:', ev.length, 'suara');
};
