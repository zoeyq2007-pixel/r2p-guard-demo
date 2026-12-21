// Camera step, R2P edition: the motion is captured by the R2P IMU suit instead of a webcam.
// The page shows the live 3D skeleton from the sensor backend, records 10 s, and uploads the
// recording to the analysis API (same /upload -> video.html?uploaded=true&taskId= flow as before).
(() => {
  const params = new URLSearchParams(location.search);
  const testType = params.get('type') || 'assessment';
  const leg = params.get('leg') === 'left' ? 'left' : 'right';
  const apiBase = String(window.R2P_API_BASE || '').trim().replace(/\/+$/, '');
  const $ = id => document.getElementById(id);
  const startButton = $('startButton'), stopButton = $('stopButton'), uploadButton = $('uploadButton');
  const recordingControls = $('recordingControls'), previewControls = $('previewControls');
  const uploading = $('uploading'), analysisSection = $('analysisSection');
  const processingText = $('processingText'), processingStatus = $('processingStatus'), resultControls = $('resultControls');
  const hint = $('fsmHint'), timer = $('fsmTimer'), badge = $('sensorBadge'), stats = $('liveStats');
  const SECONDS = 10, MIN_SECONDS = 3;

  const legName = leg === 'right' ? '右腿' : '左腿';
  $('sectionTitle').textContent = `${legName}支撑测试 - 传感器采集`;
  $('sectionDescription').textContent = `请穿戴 R2P 传感器，以${legName}作为支撑腿站稳。测试时长 ${SECONDS} 秒，系统根据身体晃动计算稳定度。`;
  const retryUrl = `camera.html?type=${encodeURIComponent(testType)}&leg=${leg}`;
  $('retryRecordingLink').href = retryUrl;
  $('retryAfterStatusLink').href = retryUrl;

  function setStatus(message) {
    analysisSection.style.display = 'block';
    processingText.textContent = message;
    processingStatus.style.color = '#c0392b';
    const spinner = processingStatus.querySelector('.uploading-spinner');
    if (spinner) spinner.style.display = 'none';
    resultControls.style.display = 'flex';
    $('reportLink').style.display = 'none';
    $('permissionLink').style.display = 'none';
  }

  // ---- live data
  let last = null, rec = null, take = null, tick = null;
  const draw = init3d();
  const stop = window.R2P.stream(f => {
    if (!last) {
      badge.textContent = `R2P · ${f.sensors.length} 个传感器在线`;
      badge.classList.add('on');
      hint.textContent = `站稳后点击“开始测试”，以${legName}支撑`;
      startButton.disabled = false;
    }
    last = f;
    if (rec) { rec.to = f.index; rec.n++; rec.sum += f.stability; }
    stats.innerHTML = `实时稳定度<b>${f.stability.toFixed(1)}%</b>晃动速度 ${(f.sway * 100).toFixed(1)} cm/s`;
    draw && draw(f.joints);
  });

  function startTest() {
    if (!last) return;
    analysisSection.style.display = 'none';
    rec = { from: last.index, to: last.index, n: 0, sum: 0, t0: performance.now() };
    startButton.style.display = 'none';
    stopButton.style.display = 'inline-block';
    stopButton.disabled = true;
    timer.style.display = 'block';
    timer.classList.add('rec');
    hint.textContent = `正在采集，请保持${legName}支撑站稳`;
    tick = setInterval(() => {
      const s = (performance.now() - rec.t0) / 1000;
      timer.textContent = Math.max(0, SECONDS - s).toFixed(1);
      if (s >= MIN_SECONDS) stopButton.disabled = false;
      if (s >= SECONDS) stopTest();
    }, 100);
  }

  function stopTest() {
    if (!rec) return;
    clearInterval(tick);
    take = rec; rec = null;
    timer.classList.remove('rec');
    timer.textContent = (take.n / 25).toFixed(1) + ' s';
    hint.textContent = `采集完成：${take.n} 帧 · 平均稳定度 ${(take.sum / Math.max(1, take.n)).toFixed(1)}%`;
    recordingControls.style.display = 'none';
    previewControls.style.display = 'flex';
  }

  async function uploadRecording() {
    if (!take || take.n < 25) { setStatus('采集时间太短，请重新测试。'); return; }
    uploading.style.display = 'flex';
    uploadButton.disabled = true;
    const form = new FormData();
    form.append('from', String(take.from));
    form.append('to', String(take.to));
    form.append('exercise_name', testType === 'cmj' ? 'CMJ' : testType === 'squat' ? 'SLS' : 'Balance');
    form.append('leg', leg);
    try {
      await new Promise(r => setTimeout(r, 900));
      const response = await fetch(`${apiBase}/upload`, { method: 'POST', body: form, credentials: 'include' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data.task_id) throw new Error('no task id');
      stop();
      const next = new URL('video.html', location.href);
      next.searchParams.set('type', testType);
      next.searchParams.set('leg', leg);
      next.searchParams.set('uploaded', 'true');
      next.searchParams.set('taskId', data.task_id);
      location.href = next.href;
    } catch (error) {
      setStatus('上传或服务器响应失败，请重新测试。');
    } finally {
      uploading.style.display = 'none';
      uploadButton.disabled = false;
    }
  }

  startButton.addEventListener('click', startTest);
  stopButton.addEventListener('click', stopTest);
  uploadButton.addEventListener('click', uploadRecording);
  window.addEventListener('pagehide', stop);

  // ---- 3D skeleton
  function init3d() {
    const cv = $('skeleton');
    let R;
    try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); }
    catch (_) { hint.textContent = '此浏览器无法显示 3D 画面，测试和分析仍可进行'; return null; }
    R.setPixelRatio(Math.min(2, devicePixelRatio));
    const S = new THREE.Scene(); S.background = new THREE.Color(0x0b0d12); S.fog = new THREE.Fog(0x0b0d12, 6, 13);
    const cam = new THREE.PerspectiveCamera(36, 4 / 3, .1, 40);
    S.add(new THREE.HemisphereLight(0xffffff, 0x334466, .9));
    const sun = new THREE.DirectionalLight(0xffffff, .6); sun.position.set(2, 4, 3); S.add(sun);
    const grid = new THREE.GridHelper(12, 24, 0x2c3a55, 0x1a2233); S.add(grid);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.42, .46, 48), new THREE.MeshBasicMaterial({ color: 0x0071e3, transparent: true, opacity: .55 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .004; S.add(ring);
    const body = new THREE.MeshLambertMaterial({ color: 0xf2f2f7 }), dark = new THREE.MeshLambertMaterial({ color: 0x3a3f4b });
    const sens = new THREE.MeshLambertMaterial({ color: 0x2997ff, emissive: 0x0a4a99 });
    const up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), V = new THREE.Vector3();
    const parts = [], pods = [];
    const add = (g, m) => { const o = new THREE.Mesh(g, m); S.add(o); return o; };
    const bone = (a, b, r0, r1, m = body) => {
      parts.push({ a, b, o: add(new THREE.CylinderGeometry(r1, r0, 1, 16), m) });
      parts.push({ a, o: add(new THREE.SphereGeometry(r0, 16, 12), m) }, { a: b, o: add(new THREE.SphereGeometry(r1, 16, 12), m) });
    };
    bone('pelvis', 'lumbar', .1, .095, dark); bone('lumbar', 'chest', .095, .12); bone('chest', 'neck', .115, .05); bone('neck', 'head', .045, .05);
    bone('shoulder_l', 'shoulder_r', .06, .06); bone('hip_l', 'hip_r', .08, .08, dark);
    for (const s of ['_l', '_r']) {
      bone('hip' + s, 'knee' + s, .078, .052, dark); bone('knee' + s, 'ankle' + s, .052, .035); bone('ankle' + s, 'heel' + s, .035, .033, dark); bone('heel' + s, 'foot' + s, .033, .03, dark);
      bone('shoulder' + s, 'elbow' + s, .046, .036); bone('elbow' + s, 'wrist' + s, .036, .026); bone('wrist' + s, 'hand' + s, .028, .024);
    }
    const head = add(new THREE.SphereGeometry(.1, 24, 18), body); head.scale.set(.9, 1.15, 1);
    // 13 sensor pods at the middle of each instrumented segment
    for (const [a, b] of [['pelvis', 'lumbar'], ['chest', 'neck'], ['head', 'head_top'], ['hip_l', 'knee_l'], ['hip_r', 'knee_r'], ['knee_l', 'ankle_l'], ['knee_r', 'ankle_r'],
      ['heel_l', 'foot_l'], ['heel_r', 'foot_r'], ['shoulder_l', 'elbow_l'], ['shoulder_r', 'elbow_r'], ['elbow_l', 'wrist_l'], ['elbow_r', 'wrist_r']])
      pods.push({ a, b, o: add(new THREE.SphereGeometry(.036, 14, 10), sens) });
    let th = .5, drag = null;
    cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (drag != null) { th -= (e.clientX - drag) * .008; drag = e.clientX; } });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => drag = null);
    let w = 0, J = null;
    const G = (v, n) => v.set(J[n][0], J[n][1], J[n][2]);
    function frame() {
      requestAnimationFrame(frame);
      if (!J) return;
      const W = cv.clientWidth, H = cv.clientHeight;
      if (W !== w) { w = W; R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
      for (const q of parts) {
        G(A, q.a); if (!q.b) { q.o.position.copy(A); continue; }
        G(B, q.b); V.subVectors(B, A); const l = V.length() || .001;
        q.o.position.copy(A).addScaledVector(V, .5); q.o.scale.y = l; q.o.quaternion.setFromUnitVectors(up, V.divideScalar(l));
      }
      for (const q of pods) { G(A, q.a); G(B, q.b); q.o.position.lerpVectors(A, B, .5); }
      G(A, 'head'); G(B, 'head_top'); head.position.lerpVectors(A, B, .45);
      const px = J.pelvis[0], pz = J.pelvis[2];
      ring.position.x = px; ring.position.z = pz;
      cam.position.set(px + 3.6 * Math.sin(th), 1.45, pz + 3.6 * Math.cos(th)); cam.lookAt(px, .9, pz);
      R.render(S, cam);
    }
    requestAnimationFrame(frame);
    return joints => { J = joints; };
  }
})();
