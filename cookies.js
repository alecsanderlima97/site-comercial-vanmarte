/* Google Analytics só depois que o visitante aceita os cookies. */
(function () {
  var GA_ID = "G-K8PTJK561M";
  var KEY = "vm_cookies";
  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* vale só nesta visita */ } }
  function loadGA() {
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA_ID);
  }
  var choice = read();
  if (choice === "aceito") return loadGA();
  if (choice === "recusado") return;
  var box = document.createElement("div");
  box.className = "cookie-banner";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Aviso de cookies");
  box.innerHTML = '<p>Usamos cookies do Google Analytics para saber quantas pessoas visitam o site e melhorar o conteúdo. Nada é ativado sem a sua permissão.</p>' +
    '<div class="cookie-actions"><button type="button" class="button cookie-no">Recusar</button><button type="button" class="button cookie-yes">Aceitar</button></div>';
  function decide(v) { save(v); box.remove(); if (v === "aceito") loadGA(); }
  box.querySelector(".cookie-no").addEventListener("click", function () { decide("recusado"); });
  box.querySelector(".cookie-yes").addEventListener("click", function () { decide("aceito"); });
  document.body.appendChild(box);
})();
