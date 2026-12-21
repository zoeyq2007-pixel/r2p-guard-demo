(() => {
  const params = new URLSearchParams(location.search);
  const testType = params.get('type') || 'assessment';
  const leg = params.get('leg');
  const uploaded = params.get('uploaded') === 'true';
  const taskId = params.get('taskId');
  const apiBase = String(window.R2P_API_BASE || '').trim().replace(/\/+$/, '');
  const title = document.getElementById('videoTitle');
  const description = document.getElementById('videoDescription');
  const demoVideo = document.getElementById('demoVideo');
  const legIndicator = document.getElementById('legIndicator');
  const startButton = document.getElementById('startButton');
  const continueButton = document.getElementById('continueButton');
  const finishButton = document.getElementById('finishButton');
  const status = document.getElementById('uploadStatus');
  const countdown = document.getElementById('countdown');
  const countdownNumber = document.getElementById('countdownNumber');
  const stages = [1, 2, 3, 4, 5].map(n => document.getElementById(`stage${n}`));
  const connectors = [1, 2, 3, 4].map(n => document.getElementById(`conn${n}`));

  function setStage(step) {
    stages.forEach((node, index) => {
      node.className = `stage-dot${index + 1 < step ? ' completed' : index + 1 === step ? ' active' : ''}`;
    });
    connectors.forEach((node, index) => {
      node.className = `stage-connector${index + 1 < step ? ' active' : ''}`;
    });
  }

  function setStatus(message, kind = '') {
    status.className = `upload-status ${kind}`.trim();
    status.textContent = message;
    status.style.display = 'block';
  }

  function goToCamera(whichLeg) {
    const next = new URL('camera.html', location.href);
    next.searchParams.set('type', testType);
    next.searchParams.set('leg', whichLeg);
    location.href = next.href;
  }

  function startCountdown(whichLeg) {
    countdown.style.display = 'flex';
    let seconds = 3;
    countdownNumber.textContent = seconds;
    const timer = setInterval(() => {
      seconds -= 1;
      if (seconds > 0) countdownNumber.textContent = seconds;
      else {
        clearInterval(timer);
        countdown.style.display = 'none';
        goToCamera(whichLeg);
      }
    }, 1000);
  }

  async function pollTask(id) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const response = await fetch(`${apiBase}/result/${encodeURIComponent(id)}`, {credentials: 'include'});
      if (response.status === 401 || response.status === 403) throw new Error('permission');
      if (!response.ok) throw new Error('server');
      const data = await response.json();
      if (data.status === 'completed') return data;
      if (data.status === 'error' || data.status === 'failed') throw new Error('analysis');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    throw new Error('timeout');
  }

  function openReport(right, left) {
    const results = [right, left];
    const cvs = results.map(result => Number(result.cv));
    const stability = results.map(result => Number(result.one_minus_cv));
    if (cvs.some(value => !Number.isFinite(value)) || stability.some(value => !Number.isFinite(value))) {
      setStatus('服务器返回的分析结果不完整，请联系管理员。', 'error');
      return;
    }
    const meanCV = (cvs[0] + cvs[1]) / 200;
    const meanStability = (stability[0] + stability[1]) / 200;
    const color = meanStability >= .85 ? 'green' : meanStability >= .70 ? 'yellow' : 'red';
    const next = new URL('index.html', location.href);
    sessionStorage.setItem('r2pAnalysisResult', JSON.stringify({
      right: {result_video: right.result_video || null},
      left: {result_video: left.result_video || null},
      apiBase
    }));
    next.searchParams.set('status', color);
    next.searchParams.set('cv', String(meanCV));
    next.searchParams.set('rightCV', String(stability[0] / 100));
    next.searchParams.set('leftCV', String(stability[1] / 100));
    location.href = next.href;
  }

  if (uploaded && taskId && leg === 'right') {
    sessionStorage.setItem('rightLegTaskId', taskId);
    setStage(3);
    demoVideo.style.display = 'none';
    legIndicator.style.display = 'inline-block';
    legIndicator.textContent = '右腿数据已提交';
    title.textContent = '右腿测试已完成';
    description.textContent = 'R2P 后端已收到右腿传感器数据。继续测试左腿。';
    setStatus('右腿数据提交成功。', 'success');
    continueButton.style.display = 'inline-block';
  } else if (uploaded && taskId && leg === 'left') {
    sessionStorage.setItem('leftLegTaskId', taskId);
    setStage(5);
    demoVideo.style.display = 'none';
    legIndicator.style.display = 'inline-block';
    legIndicator.textContent = '左腿数据已提交';
    title.textContent = '双腿测试已完成';
    description.textContent = 'R2P 后端已收到两段传感器数据。点击“完成测试”查看分析结果。';
    setStatus('左腿数据提交成功。', 'success');
    finishButton.style.display = 'inline-block';
  } else {
    setStage(1);
    startButton.style.display = 'inline-block';
  }

  startButton.addEventListener('click', () => {
    setStage(2);
    startCountdown('right');
  });
  continueButton.addEventListener('click', () => {
    setStage(4);
    startCountdown('left');
  });
  finishButton.addEventListener('click', async () => {
    const rightId = sessionStorage.getItem('rightLegTaskId');
    const leftId = sessionStorage.getItem('leftLegTaskId');
    finishButton.disabled = true;
    title.textContent = 'AI 生物力学分析中';
    description.textContent = '正在等待服务器返回分析结果。';
    setStatus('正在获取分析结果…');
    if (!apiBase) {
      setStatus('当前没有分析权限，请联系管理员设置服务器与账号权限。', 'error');
      finishButton.disabled = false;
      return;
    }
    if (!rightId || !leftId) {
      setStatus('缺少测试任务，请重新拍摄并提交两段视频。', 'error');
      finishButton.disabled = false;
      return;
    }
    try {
      const [right, left] = await Promise.all([pollTask(rightId), pollTask(leftId)]);
      openReport(right, left);
    } catch (error) {
      const message = error.message === 'permission'
        ? '服务器拒绝读取分析结果。请联系管理员设置权限。'
        : '暂时无法获取分析结果，请联系管理员检查服务器。';
      setStatus(message, 'error');
      finishButton.disabled = false;
    }
  });
})();
