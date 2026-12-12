// Quick TikTok safe-zone buttons.
(function () {
  document.querySelectorAll('[data-tt]').forEach(b => b.onclick = async () => toast(await jsx(`vk_tiktok(${esc(b.dataset.tt)},${esc(window.VK_ROOT)})`), 3500));
})();
