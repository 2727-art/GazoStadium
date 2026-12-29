(() => {
  "use strict";
  const { domainHost, domainNotice } = document.documentElement.dataset;
  if (domainHost !== "legacy" || domainNotice === "hidden") return;
  const bar = document.getElementById("domainMoveNotice");
  if (!bar) return;
  const wallet = bar.querySelector("[data-domain-wallet]");
  if (wallet) {
    const enable = () => { wallet.disabled = !window.HariaiApp; };
    enable();
    if (wallet.disabled) window.addEventListener("hariai-app-ready", enable, { once: true });
    wallet.addEventListener("click", () => window.HariaiApp?.openAccount?.());
  }
  bar.querySelector(".domain-move-close").addEventListener("click", () => {
    try { sessionStorage.setItem("hariai-domain-move-closed-v2", "1"); } catch { /* Closing still works for this page. */ }
    bar.remove();
  });
})();
