(() => {
  chrome.storage.local.get("renshuuSettings").then((result) => {
    if (result.renshuuSettings?.enabled === false) return;
    document.dispatchEvent(new CustomEvent("youtube-renshuu:enable"));
  }).catch(() => {});
})();
