(() => {
  const params = new URLSearchParams(location.search);
  const testType = params.get('type') || 'assessment';
  const leg = params.get('leg') === 'left' ? 'left' : 'right';
  const video = document.getElementById('video');
  const startButton = document.getElementById('startButton');
  const stopButton = document.getElementById('stopButton');
  const uploadButton = document.getElementById('uploadButton');
  const fileInput = document.getElementById('videoFileInput');
  const recordingControls = document.getElementById('recordingControls');
  const previewControls = document.getElementById('previewControls');
  const uploading = document.getElementById('uploading');
  const analysisSection = document.getElementById('analysisSection');
  const processingText = document.getElementById('processingText');
  const processingStatus = document.getElementById('processingStatus');
  const resultControls = document.getElementById('resultControls');
  const fsmHint = document.getElementById('fsmHint');
  const fsmTimer = document.getElementById('fsmTimer');
  const backToVideo = document.getElementById('backToVideoBtn');
  const apiBase = String(window.R2P_API_BASE || '').trim().replace(/\/+$/, '');
  let stream = null;
  let recorder = null;
  let chunks = [];
  let selectedVideo = null;
  let previewUrl = null;

  const testName = leg === 'right' ? '右腿' : '左腿';
  document.getElementById('sectionTitle').textContent = `${testName}支撑测试 - 动作拍摄`;
  document.getElementById('sectionDescription').textContent = `请以${testName}作为支撑腿进行测试，确保全身都在画面中。可以使用摄像头录制，也可以选择本地视频。`;
  backToVideo.href = `video.html?type=${encodeURIComponent(testType)}`;
  const retryUrl = `camera.html?type=${encodeURIComponent(testType)}&leg=${leg}`;
  document.getElementById('retryRecordingLink').href = retryUrl;
  document.getElementById('retryAfterStatusLink').href = retryUrl;
  fsmHint.textContent = '点击“开始拍摄”开启摄像头';

  function setStatus(message, kind = 'error') {
    analysisSection.style.display = 'block';
    processingText.textContent = message;
    processingStatus.style.color = kind === 'success' ? '#248a3d' : '#c0392b';
    const spinner = processingStatus.querySelector('.uploading-spinner');
    if (spinner) spinner.style.display = 'none';
    resultControls.style.display = 'flex';
    document.getElementById('reportLink').style.display = 'none';
    document.getElementById('permissionLink').style.display = 'inline-block';
  }

  function stopCamera() {
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  function chooseMimeType() {
    if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
    for (const type of ['video/webm;codecs=vp8', 'video/webm', 'video/mp4']) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return '';
  }

  async function startRecording() {
    analysisSection.style.display = 'none';
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setStatus('当前浏览器无法使用摄像头录制。请改用“上传本地视频”。');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
      video.pause();
      video.removeAttribute('src');
      video.srcObject = stream;
      video.muted = true;
      video.controls = false;
      await video.play();
      chunks = [];
      const mimeType = chooseMimeType();
      recorder = mimeType ? new MediaRecorder(stream, {mimeType}) : new MediaRecorder(stream);
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener('stop', () => {
        const blob = new Blob(chunks, {type: recorder.mimeType || 'video/webm'});
        stopCamera();
        if (blob.size) showPreview(blob);
        else setStatus('没有录到视频，请重新拍摄或选择本地视频。');
      }, {once: true});
      recorder.start();
      recordingControls.style.display = 'flex';
      startButton.style.display = 'none';
      fileInput.closest('label').style.display = 'none';
      stopButton.style.display = 'inline-block';
      fsmHint.textContent = '正在录制，完成后点击“结束拍摄”';
    } catch (error) {
      stopCamera();
      setStatus('摄像头不可用或未获授权。请检查浏览器权限，或选择本地视频。');
      fsmHint.textContent = '摄像头不可用，可选择本地视频';
    }
  }

  function stopRecording() {
    if (recorder?.state === 'recording') recorder.stop();
    stopButton.disabled = true;
  }

  function showPreview(fileOrBlob) {
    selectedVideo = fileOrBlob;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(fileOrBlob);
    video.pause();
    video.srcObject = null;
    video.src = previewUrl;
    video.muted = false;
    video.controls = true;
    video.load();
    stopButton.disabled = false;
    recordingControls.style.display = 'none';
    previewControls.style.display = 'flex';
    fsmHint.style.display = 'none';
    fsmTimer.style.display = 'none';
    analysisSection.style.display = 'none';
  }

  function handleFileUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (recorder?.state === 'recording') recorder.stop();
    stopCamera();
    showPreview(file);
  }

  async function uploadVideo() {
    if (!selectedVideo) {
      setStatus('请先录制或选择视频。');
      return;
    }
    if (!apiBase) {
      setStatus('当前没有上传和分析权限，请联系管理员设置服务器与账号权限。视频只在本次浏览器预览中，本次没有上传。');
      return;
    }
    if (!/^https:\/\//i.test(apiBase) && !/^http:\/\/localhost(?::\d+)?$/i.test(apiBase) && !/^http:\/\/127\.0\.0\.1(?::\d+)?$/i.test(apiBase)) {
      setStatus('服务器地址配置无效，请联系管理员。视频没有上传。');
      return;
    }
    uploading.style.display = 'flex';
    uploadButton.disabled = true;
    const formData = new FormData();
    const extension = selectedVideo.type.includes('webm') ? 'webm' : 'mp4';
    formData.append('video', selectedVideo, `user_recording.${extension}`);
    formData.append('exercise_name', testType === 'cmj' ? 'CMJ' : testType === 'squat' ? 'SLS' : 'Balance');
    formData.append('leg', leg);
    try {
      const response = await fetch(`${apiBase}/upload`, {method: 'POST', body: formData, credentials: 'include'});
      if (response.status === 401 || response.status === 403) {
        setStatus('服务器已拒绝上传：当前账号没有权限。请联系管理员设置服务器与账号权限。');
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data.task_id) throw new Error('服务器未返回任务编号');
      const next = new URL('video.html', location.href);
      next.searchParams.set('type', testType);
      next.searchParams.set('leg', leg);
      next.searchParams.set('uploaded', 'true');
      next.searchParams.set('taskId', data.task_id);
      location.href = next.href;
    } catch (error) {
      setStatus('上传或服务器响应失败，请联系管理员检查服务。视频仍可在本页预览。');
    } finally {
      uploading.style.display = 'none';
      uploadButton.disabled = false;
    }
  }

  startButton.addEventListener('click', startRecording);
  stopButton.addEventListener('click', stopRecording);
  fileInput.addEventListener('change', handleFileUpload);
  uploadButton.addEventListener('click', uploadVideo);
  window.addEventListener('pagehide', () => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  });
})();
