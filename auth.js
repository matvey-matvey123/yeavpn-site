/* yeavpn — ЛОКАЛЬНЫЙ ДЕМО-АККАУНТ.
   Регистрация и вход работают, но данные хранятся ТОЛЬКО в localStorage этого браузера.
   Никуда не отправляются. НЕ является настоящей серверной системой безопасности.
   НЕ связано с аккаунтом yeavpn и НЕ выдаёт VPN/бесплатный сервер. */
(function () {
  "use strict";

  var USERS_KEY = "yeavpn_local_users_v1";
  var SESSION_KEY = "yeavpn_local_session_v1";

  /* ---------------- хранилище ---------------- */
  function readUsers() { try { return JSON.parse(localStorage.getItem(USERS_KEY) || "[]"); } catch (e) { return []; } }
  function writeUsers(users) { localStorage.setItem(USERS_KEY, JSON.stringify(users)); }
  function readSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; } }
  function writeSession(s) { if (s) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } else { localStorage.removeItem(SESSION_KEY); } }

  /* ---------------- хеширование пароля (только для локального хранения) ---------------- */
  function bufToHex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function randomSalt() { var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a); return bufToHex(a.buffer); }
  function simpleHash(str) { var h = 5381; for (var i = 0; i < str.length; i++) { h = ((h << 5) + h) + str.charCodeAt(i); h = h >>> 0; } return "x" + h.toString(16); }
  function hashPassword(password, salt) {
    var subtle = window.crypto && window.crypto.subtle;
    var data = new TextEncoder().encode(salt + ":" + password);
    if (subtle) { return subtle.digest("SHA-256", data).then(function (buf) { return bufToHex(buf); }); }
    return Promise.resolve(simpleHash(salt + ":" + password));
  }

  /* ---------------- валидация ---------------- */
  function normEmail(e) { return String(e || "").trim().toLowerCase(); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }

  /* ---------------- API ---------------- */
  function register(name, email, password) {
    name = String(name || "").trim();
    email = normEmail(email);
    if (name.length < 2) return Promise.reject(new Error("Введите имя (минимум 2 символа)."));
    if (!validEmail(email)) return Promise.reject(new Error("Введите корректный email."));
    if (String(password || "").length < 6) return Promise.reject(new Error("Пароль минимум 6 символов."));

    var users = readUsers();
    if (users.some(function (u) { return u.email === email; })) return Promise.reject(new Error("Аккаунт с таким email уже есть (в этом браузере)."));

    var salt = randomSalt();
    return hashPassword(password, salt).then(function (hash) {
      var user = { id: Date.now().toString(36), name: name, email: email, salt: salt, hash: hash, created: new Date().toISOString() };
      users.push(user); writeUsers(users);
      var session = { email: user.email, name: user.name, ts: Date.now() };
      writeSession(session);
      return session;
    });
  }

  function login(email, password) {
    email = normEmail(email);
    var users = readUsers();
    var user = users.filter(function (u) { return u.email === email; })[0];
    if (!user) return Promise.reject(new Error("Аккаунт не найден (в этом браузере)."));
    return hashPassword(password, user.salt).then(function (hash) {
      if (hash !== user.hash) throw new Error("Неверный пароль.");
      var session = { email: user.email, name: user.name, ts: Date.now() };
      writeSession(session);
      return session;
    });
  }

  function logout() { writeSession(null); }
  function current() { return readSession(); }

  /* ---------------- UI ---------------- */
  function msg(el, text, kind) { if (!el) return; el.textContent = text || ""; el.className = "form-msg" + (kind ? " is-" + kind : ""); }

  function renderAuth() {
    var session = readSession();
    var guest = document.getElementById("authGuest");
    var user = document.getElementById("authUser");
    if (!guest || !user) return;
    if (session) {
      guest.hidden = true; user.hidden = false;
      var nameEl = document.getElementById("authUserName");
      var emailEl = document.getElementById("authUserEmail");
      if (nameEl) nameEl.textContent = session.name || "";
      if (emailEl) emailEl.textContent = session.email || "";
    } else {
      guest.hidden = false; user.hidden = true;
    }
  }

  function init() {
    var regForm = document.getElementById("regForm");
    var loginForm = document.getElementById("loginForm");
    var logoutBtn = document.getElementById("logoutBtn");
    var regMsg = document.getElementById("regMsg");
    var loginMsg = document.getElementById("loginMsg");

    if (regForm) {
      regForm.addEventListener("submit", function (e) {
        e.preventDefault();
        msg(regMsg, "");
        var name = regForm.name.value, email = regForm.email.value, password = regForm.password.value, password2 = regForm.password2.value;
        if (password !== password2) { msg(regMsg, "Пароли не совпадают.", "error"); return; }
        register(name, email, password).then(function () {
          msg(regMsg, "Готово! Локальный аккаунт создан, вы вошли.", "success");
          regForm.reset(); renderAuth();
        }).catch(function (err) { msg(regMsg, err.message || "Не удалось зарегистрироваться.", "error"); });
      });
    }

    if (loginForm) {
      loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        msg(loginMsg, "");
        login(loginForm.email.value, loginForm.password.value).then(function () {
          msg(loginMsg, "Вы вошли.", "success"); loginForm.reset(); renderAuth();
        }).catch(function (err) { msg(loginMsg, err.message || "Не удалось войти.", "error"); });
      });
    }

    if (logoutBtn) logoutBtn.addEventListener("click", function () { logout(); renderAuth(); });

    renderAuth();
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); } else { init(); }

  window.yeavpnAuth = { register: register, login: login, logout: logout, current: current };
})();
