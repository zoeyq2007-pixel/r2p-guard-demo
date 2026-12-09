(() => {
  // The public site shows the interface with synthetic visitor data only.
  const demoUser = {
    id: 'public-demo', username: '演示访客',
    personal_info: {basicInfo: {}, healthStatus: {injuryParts: []}}
  };
  try {
    if (!localStorage.getItem('currentUser')) {
      localStorage.setItem('currentUser', JSON.stringify(demoUser));
    }
  } catch (_) {}

  const realFetch = window.fetch.bind(window);
  window.fetch = (resource, options) => {
    const url = typeof resource === 'string' ? resource : resource.url;
    if (/^(https?:\/\/)?(127\.0\.0\.1|localhost)(:\d+)?\//.test(url) ||
        url.startsWith('/api/') || url.includes('/personaldata_storage/')) {
      const data = url.includes('user-videos') ? {} :
        url.includes('user_data') || url.includes('personaldata_storage') ? {users: []} :
        {status: 'unavailable', message: '服务器功能未开放，请联系管理员设置权限'};
      return Promise.resolve(new Response(JSON.stringify(data), {
        status: 200, headers: {'Content-Type': 'application/json'}
      }));
    }
    return realFetch(resource, options);
  };

  document.addEventListener('DOMContentLoaded', () => {
    const note = document.createElement('div');
    note.textContent = 'R2P-Guard 公开展示版 · 登录、上传及 AI 分析请联系管理员设置权限';
    note.setAttribute('role', 'note');
    Object.assign(note.style, {
      position: 'fixed', bottom: '12px', left: '50%', transform: 'translateX(-50%)',
      zIndex: '99999', background: 'rgba(20, 24, 32, .86)', color: 'white',
      borderRadius: '999px', padding: '8px 15px', fontSize: '12px',
      lineHeight: '1.4', textAlign: 'center', maxWidth: 'calc(100vw - 30px)',
      pointerEvents: 'none', boxShadow: '0 3px 14px rgba(0,0,0,.18)'
    });
    document.body.appendChild(note);
  });
})();
