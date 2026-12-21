/* R2P sensor backend, replay edition.
   Stands in for the analysis server that config.js points at (POST /upload, GET /result/{id}).
   balance.json holds a standing-balance session recorded from the R2P motion-capture backend (v8)
   running on its simulated 13-sensor suit. Nothing here is a real person. */
(() => {
  const BASE = String(window.R2P_API_BASE || '').replace(/\/+$/, '');
  const SRC = document.currentScript ? document.currentScript.src : location.href;
  let clip = null;
  const load = () => clip ||= fetch(new URL('balance.json', SRC)).then(r => {
    if (!r.ok) throw new Error('balance.json ' + r.status);
    return r.json();
  }).then(c => {
    const b = atob(c.pos), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    c.p = new Int16Array(u.buffer);
    return c;
  });
  const SKIP = 75;   // first 3 s: the backend's sway filter is still settling

  // Live stream: calls fn(frame) 25 times a second, looping the recording.
  function stream(fn) {
    let stop = false, i = SKIP + Math.floor(Math.random() * 400);
    load().then(c => {
      const nj = c.joints.length, t = setInterval(() => {
        if (stop) return clearInterval(t);
        if (++i >= c.n) i = SKIP;
        const joints = {};
        c.joints.forEach((n, j) => { const k = (i * nj + j) * 3; joints[n] = [c.p[k] / 1000, c.p[k + 1] / 1000, c.p[k + 2] / 1000]; });
        fn({ index: i, joints, stability: c.stability[i], cv: c.cv[i], sway: c.sway[i], sensors: c.sensors });
      }, 1000 / c.fps);
    });
    return () => { stop = true; };
  }

  // ---- REST, same contract as the real analysis server
  const tasks = () => { try { return JSON.parse(sessionStorage.getItem('r2pTasks')) || {}; } catch (_) { return {}; } };
  const save = t => { try { sessionStorage.setItem('r2pTasks', JSON.stringify(t)); } catch (_) {} };
  const reply = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

  async function upload(form) {
    const c = await load(), from = +form.get('from'), to = +form.get('to');
    if (!(to > from)) return reply({ detail: 'empty recording' }, 400);
    const idx = [];
    for (let i = from; i !== to; i = i + 1 >= c.n ? SKIP : i + 1) idx.push(i);
    const stab = mean(idx.map(i => c.stability[i])), cv = mean(idx.map(i => c.cv[i]));
    const id = 'r2p-' + Date.now().toString(36);
    const all = tasks();
    all[id] = { leg: form.get('leg'), exercise_name: form.get('exercise_name'), frames: idx.length, duration_s: +(idx.length / c.fps).toFixed(1),
      cv: +cv.toFixed(2), one_minus_cv: +stab.toFixed(1), polls: 0 };
    save(all);
    return reply({ task_id: id, status: 'queued' });
  }
  function result(id) {
    const all = tasks(), t = all[id];
    if (!t) return reply({ detail: 'task not found' }, 404);
    t.polls++; save(all);
    if (t.polls < 2) return reply({ status: 'processing' });
    return reply({ status: 'completed', cv: t.cv, one_minus_cv: t.one_minus_cv, result_video: null, frames: t.frames, duration_s: t.duration_s, leg: t.leg, source: 'R2P IMU (replay)' });
  }

  const real = window.fetch.bind(window);
  window.fetch = (resource, options = {}) => {
    const url = String(resource instanceof Request ? resource.url : resource);
    if (BASE && url.startsWith(BASE + '/')) {
      const path = url.slice(BASE.length);
      if (path === '/upload' && (options.method || 'GET') === 'POST') return upload(options.body);
      const m = path.match(/^\/result\/([^/?]+)/);
      if (m) return result(decodeURIComponent(m[1]));
      return reply({ detail: 'not found' }, 404);
    }
    return real(resource, options);
  };

  window.R2P = { load, stream, SKIP };
})();
