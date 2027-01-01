// ==UserScript==
// @name         哔哩哔哩直播自动深色模式
// @namespace    bilibili-live-auto-dark
// @version      1.2.0
// @description  让哔哩哔哩直播间的原生深色模式开关自动跟随系统外观。
// @match        https://live.bilibili.com/*
// @run-at       document-end
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  const ROOM_PATH = /^\/\d+\/?$/;
  const DARK_COLOR_SCHEME = '(prefers-color-scheme: dark)';
  const DARK_FEATURE = 'dark';
  const DARK_SWITCH = '.lab-toggle-btn > .bl-switch[title*="深色模式"]';
  const ERROR_PREFIX = '[直播自动深色模式]';

  if (!ROOM_PATH.test(location.pathname)) return;

  if (!document.cookie.split(';').some(cookie => cookie.trimStart().startsWith('DedeUserID='))) {
    console.warn(`${ERROR_PREFIX} 登录后才能使用原生实验室开关。`);
    return;
  }

  const colorScheme = window.matchMedia(DARK_COLOR_SCHEME);
  const sidebarPopup = waitForSidebarPopup();
  let pendingSync = Promise.resolve();

  function waitForSidebarPopup() {
    return new Promise(resolve => {
      const observer = new MutationObserver(findPopup);
      observer.observe(document.body, { childList: true, subtree: true });
      findPopup();

      function findPopup() {
        const popup = document.getElementById('sidebar-vm')?.__vue__?.$refs.popup;
        if (!popup) return;
        observer.disconnect();
        resolve(popup);
      }
    });
  }

  async function applyPreference(lab) {
    if (lab.firstLoading || !lab.plugs[DARK_FEATURE]) await lab.getInfo();
    await lab.$nextTick();

    const control = lab.$el.querySelector(DARK_SWITCH);
    if (!control || lab.plugs[DARK_FEATURE]?.status !== 1) {
      throw new Error('原生深色模式开关不可用。');
    }

    const enabled = colorScheme.matches;
    if ((lab.getStatus(DARK_FEATURE) === 'on') === enabled) return;

    // 这是原生开关的点击处理函数，等待它完成站点配置保存与主题更新。
    await lab.toggleSwitch({ target: control }, DARK_FEATURE);
    await lab.$nextTick();
    const updatedControl = lab.$el.querySelector(DARK_SWITCH);
    if (updatedControl?.classList.contains('bl-switch-checked') !== enabled) {
      throw new Error('原生深色模式开关未更新到系统外观。');
    }
  }

  async function syncTheme() {
    const popup = await sidebarPopup;
    const openLab = popup.$refs.componentWrapper.querySelector('.lab-cntr')?.__vue__;
    if (openLab) {
      await applyPreference(openLab);
      return;
    }

    // 在页面外运行同一个原生组件，避免为了同步外观而弹出实验室面板。
    const Lab = popup.$options.components.Lab;
    const lab = new Lab().$mount();
    try {
      await applyPreference(lab);
    } finally {
      lab.$destroy();
    }
  }

  function scheduleSync() {
    pendingSync = pendingSync.then(syncTheme).catch(error => console.error(ERROR_PREFIX, error));
  }

  colorScheme.addEventListener('change', scheduleSync);
  scheduleSync();
})();
