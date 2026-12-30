/* On an iPhone the way for iPhones comes first. */
"use strict";
if (/iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)) {
  const android = document.getElementById("android"), iphone = document.getElementById("iphone");
  iphone.textContent = "Open it on this iPhone"; iphone.className = "first"; android.textContent = "For Android: Google Play"; android.className = ""; android.before(iphone);
}
