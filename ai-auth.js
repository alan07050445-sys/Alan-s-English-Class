/* ai-auth.js — 打 AI 代理時自動帶上「我是誰」的登入憑證（代理端見 ai-proxy-worker.js）
 *
 * 呼叫 AI 的地方很多（查字、批改、出題、朗讀…），所以在這裡一次處理：
 * 只有「目的地是我們自己的 AI 代理」的請求會加上憑證，其他請求一個字都不動。
 * 代理若還是舊版（不接受這個標頭、瀏覽器會直接擋下），就照原本的方式再送一次。
 */
(function () {
  const PROXY = 'https://alan-ai-proxy.alan07050445.workers.dev';
  const raw = window.fetch.bind(window);
  const toProxy = (input) => {
    const u = typeof input === 'string' ? input : (input && input.url) || String(input || '');
    return u === PROXY || u.indexOf(PROXY + '/') === 0 || u.indexOf(PROXY + '?') === 0;
  };
  window.fetch = async function (input, init) {
    if (!toProxy(input) || typeof input !== 'string') return raw(input, init);
    let token = null;
    try {
      const user = firebase.auth().currentUser;
      if (user) token = await user.getIdToken();
    } catch (e) {}
    if (!token) return raw(input, init);
    const headers = { ...((init && init.headers) || {}), authorization: 'Bearer ' + token };
    try {
      return await raw(input, { ...init, headers });
    } catch (e) {
      if (e && e.name === 'TypeError') return raw(input, init);
      throw e;
    }
  };
})();
