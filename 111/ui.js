// R2P-Guard · shared navigation and motion. Loaded at the end of every page.
(() => {
  const ROOT = new URL('./', document.currentScript.src);       // .../111/
  const at = p => new URL(p, ROOT).href;
  const file = location.pathname.split('/').pop();
  const q = new URLSearchParams(location.search);

  // Each page and the level it goes back to. '*' = wherever the visitor came from.
  const PAGES = {
    'app_login_register.html': ['欢迎', 'welcome/app_welcome.html'],
    'main.html': ['R2P-Guard', 'auth/app_login_register.html'],
    'video.html': ['动作示范', 'main_features/main.html'],
    'camera.html': ['传感器采集', 'main_features/video.html'],
    'index.html': ['状态报告', 'main_features/main.html'],
    'warmup.html': ['热身方案', 'main_features/index.html'],
    'recovery.html': ['恢复方案', 'main_features/main.html'],
    'exercise-detail.html': ['动作详情', 'main_features/warmup.html'],
    'warmup-videos.html': ['训练视频库', '*'],
    'app_personal_info.html': ['个人信息', '*'],
    'profile.html': ['个人信息', '*'],
    'server-access.html': ['服务器权限', '*'],
  };
  const page = PAGES[file];

  // ---- trail of visited pages, so "back" keeps the state of the page above (e.g. the right-leg result)
  let trail = [];
  try { trail = JSON.parse(sessionStorage.getItem('r2pTrail')) || []; } catch (_) {}
  const here = location.pathname + location.search;
  if (trail[trail.length - 2] === here) trail.pop();
  else if (trail[trail.length - 1] !== here) trail.push(here);
  trail = trail.slice(-40);
  try { sessionStorage.setItem('r2pTrail', JSON.stringify(trail)); } catch (_) {}

  function go(url) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { location.href = url; return; }
    document.body.classList.add('leaving');
    setTimeout(() => { location.href = url; }, 170);
  }
  function back() {
    const prev = trail[trail.length - 2];
    const parent = page && page[1];
    if (parent === '*') return go(prev || at('main_features/main.html'));
    const target = new URL(parent, ROOT);
    if (prev && new URL(prev, location.origin).pathname === target.pathname) return go(prev);
    if (file === 'camera.html' && q.get('type')) target.searchParams.set('type', q.get('type'));
    go(target.href);
  }

  // ---- user
  const user = () => { try { return JSON.parse(localStorage.getItem('currentUser')) || {}; } catch (_) { return {}; } };
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---- navigation bar
  if (page) {
    let header = document.querySelector('header');
    if (!header) { header = document.createElement('header'); }
    const ids = [...header.querySelectorAll('[id]')].map(e => e.id);   // keep ids the page scripts write to
    header.className = 'nav';
    header.innerHTML = `<div class="nav-inner">
      <button class="nav-back" type="button" aria-label="返回上一级"><svg viewBox="0 0 11 19" aria-hidden="true"><path d="M9.5 1.5 2 9.5l7.5 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>返回</button>
      <div class="nav-title">${esc(page[0])}</div>
      <button class="nav-user" type="button" aria-label="个人信息"><span class="who"></span><span class="avatar"></span></button>
      <div class="nav-ids">${ids.map(i => `<span id="${esc(i)}"></span>`).join('')}</div></div>`;
    document.body.prepend(header);
    header.querySelector('.nav-back').addEventListener('click', back);
    header.querySelector('.nav-user').addEventListener('click', () => {
      if (file !== 'app_personal_info.html') go(at('personal_info/app_personal_info.html'));
    });
    const paint = () => {
      const name = user().username || '演示访客';
      header.querySelector('.who').textContent = name;
      header.querySelector('.avatar').textContent = name.trim().slice(0, 1) || '访';
    };
    paint();
    addEventListener('storage', paint);
    window.R2PUI_paintUser = paint;
  }

  // ---- footer
  if (file !== 'app_welcome.html') {
    const f = document.createElement('footer');
    f.className = 'site-foot';
    f.textContent = 'R2P-Guard 演示版 · 动作检测接入 R2P 传感器后端，数据为模拟回放，不构成真实测评';
    document.body.append(f);
  }

  // ---- smooth page changes for plain links
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || a.target || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const h = a.getAttribute('href');
    if (!h || h.startsWith('#') || h.startsWith('javascript')) return;
    const u = new URL(h, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
    e.preventDefault(); go(u.href);
  });

  // ---- toast
  window.R2PUI = {
    go, back,
    toast(msg) {
      let t = document.querySelector('.toast');
      if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
      t.textContent = msg; t.classList.add('show');
      clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
    },
  };

  // ---- scroll reveal and number count-up
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SEL = '.hero-section, .flow-steps > *, .status-card, .camera-section, .video-section, .warmup-plan, .recovery-plan, .history-section, .analysis-dashboard, .metric-card, .train-card, .exercise-item, .activity-item, .recommendation-item, .group, .page-head, .tile';
  function countUp(el) {
    const m = el.textContent.trim().match(/^(\d+(?:\.\d+)?)(%?)$/);
    if (!m || still) return;
    const end = parseFloat(m[1]), dp = (m[1].split('.')[1] || '').length, t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / 900), v = end * (1 - Math.pow(1 - k, 3));
      el.textContent = v.toFixed(dp) + m[2];
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function arm() {
    if (still || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      en.target.querySelectorAll?.('.metric-value').forEach(countUp);
      if (en.target.matches('.metric-card')) en.target.querySelectorAll('.metric-value').forEach(countUp);
      io.unobserve(en.target);
    }), { threshold: .08, rootMargin: '0px 0px -40px 0px' });
    const seen = new Map();
    document.querySelectorAll(SEL).forEach(el => {
      if (el.closest('.reveal') || el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
      const n = seen.get(el.parentElement) || 0; seen.set(el.parentElement, n + 1);
      el.style.transitionDelay = Math.min(n, 6) * 70 + 'ms';
      el.classList.add('reveal'); io.observe(el);
    });
  }
  // run after the page's own DOMContentLoaded work has filled in the content
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(arm, 30));
  else setTimeout(arm, 30);
})();
