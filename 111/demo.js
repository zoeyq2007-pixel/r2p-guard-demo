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
})();
