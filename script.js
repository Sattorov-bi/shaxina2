const CONSENT_KEY = "yusuf_site_consent";
const VISIT_KEY = "yusuf_site_visit_sent";

function getTelegramConfig() {
  return window.TELEGRAM_CONFIG || {};
}

function telegramConfigured() {
  const { BOT_TOKEN = "", CHAT_ID = "" } = getTelegramConfig();

  return (
    BOT_TOKEN &&
    CHAT_ID &&
    !BOT_TOKEN.includes("ВСТАВЬ_") &&
    !CHAT_ID.includes("ВСТАВЬ_")
  );
}

function getConsent() {
  return localStorage.getItem(CONSENT_KEY);
}

function canSend() {
  return getConsent() === "allow";
}

function openConsent() {
  document.querySelector("#consentModal")?.classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeConsent() {
  document.querySelector("#consentModal")?.classList.remove("open");
  document.body.style.overflow = "";
}

function formatTelegramMessage(type, text, extra = {}) {
  const lines = [
    "💌 Новое действие на сайте",
    "",
    `Тип: ${type}`,
    `Страница: ${document.title}`,
    `Время: ${new Date().toLocaleString("ru-RU")}`,
    "",
    `Ответ: ${text}`
  ];

  if (extra.choice) {
    lines.push(`Выбор: ${extra.choice}`);
  }

  if (extra.message) {
    lines.push(`Сообщение: ${extra.message}`);
  }

  return lines.join("\n").slice(0, 4000);
}

/*
  Отправка через скрытую HTML-форму.
  Поэтому не нужен сервер /api/send и не появляется ошибка 405.
*/
function directTelegramSend(type, text, extra = {}) {
  return new Promise((resolve, reject) => {
    if (!canSend()) {
      reject(new Error("Сейчас выбран просмотр без отправки."));
      return;
    }

    if (!telegramConfigured()) {
      reject(new Error("Открой telegram-config.js и вставь BOT_TOKEN и CHAT_ID."));
      return;
    }

    const { BOT_TOKEN, CHAT_ID } = getTelegramConfig();
    const frameName = `telegram_frame_${Date.now()}_${Math.random().toString(16).slice(2)}`;

    const iframe = document.createElement("iframe");
    iframe.name = frameName;
    iframe.style.display = "none";
    iframe.setAttribute("aria-hidden", "true");

    const form = document.createElement("form");
    form.method = "POST";
    form.action = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
    form.target = frameName;
    form.style.display = "none";

    const fields = {
      chat_id: CHAT_ID,
      text: formatTelegramMessage(type, text, extra),
      disable_web_page_preview: "true"
    };

    Object.entries(fields).forEach(([name, value]) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.appendChild(input);
    });

    let finished = false;

    function cleanup() {
      setTimeout(() => {
        form.remove();
        iframe.remove();
      }, 1200);
    }

    iframe.addEventListener("load", () => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve({ ok: true });
    });

    document.body.appendChild(iframe);
    document.body.appendChild(form);
    form.submit();

    // Cross-origin response cannot be read, but form submission has already happened.
    setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve({ ok: true });
    }, 1800);
  });
}

function trackFast(type, text, extra = {}) {
  if (!canSend() || !telegramConfigured()) return;
  directTelegramSend(type, text, extra).catch(() => {});
}

function setStatus(message, mode = "") {
  const element = document.querySelector("#status");
  if (!element) return;

  element.textContent = message;
  element.className = `status ${mode}`.trim();
}

function setupConsent() {
  const modal = document.querySelector("#consentModal");
  if (!modal) return;

  if (!getConsent()) {
    openConsent();
  }

  document.querySelector("#consentAllow")?.addEventListener("click", () => {
    localStorage.setItem(CONSENT_KEY, "allow");
    closeConsent();

    if (!sessionStorage.getItem(VISIT_KEY)) {
      trackFast("Начало просмотра", "Разрешила отправлять ответы и нажатия.");
      sessionStorage.setItem(VISIT_KEY, "yes");
    }
  });

  document.querySelector("#consentDeny")?.addEventListener("click", () => {
    localStorage.setItem(CONSENT_KEY, "deny");
    closeConsent();
  });

  document.querySelector("#changeConsent")?.addEventListener("click", openConsent);
}

function setupTracking() {
  document.querySelectorAll("[data-track]").forEach((element) => {
    element.addEventListener("click", () => {
      trackFast(
        "Нажатие кнопки",
        element.dataset.track || element.textContent.trim()
      );
    });
  });
}

function setupPhotoTilt() {
  if (!matchMedia("(pointer:fine)").matches) return;

  document.querySelectorAll(".photo-tilt").forEach((card) => {
    card.addEventListener("mousemove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;

      card.style.transform =
        `perspective(850px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`;
    });

    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
    });
  });
}

function setupCursorGlow() {
  const glow = document.querySelector("#cursorGlow");
  if (!glow || !matchMedia("(pointer:fine)").matches) return;

  window.addEventListener("pointermove", (event) => {
    glow.style.left = `${event.clientX}px`;
    glow.style.top = `${event.clientY}px`;
  });
}

function setupSound() {
  const button = document.querySelector("#soundButton");
  const audio = document.querySelector("#ambientAudio");
  if (!button || !audio) return;

  button.addEventListener("click", async () => {
    try {
      if (audio.paused) {
        await audio.play();
        button.classList.add("is-on");
        button.textContent = "♫";
        trackFast("Музыка", "Включила музыку");
      } else {
        audio.pause();
        button.classList.remove("is-on");
        button.textContent = "♪";
        trackFast("Музыка", "Выключила музыку");
      }
    } catch (_) {
      button.title = "Добавь файл assets/music.mp3";
    }
  });
}

function setupCounters() {
  [
    ["#opinion", "#opinionCount"],
    ["#finalMessage", "#finalCount"]
  ].forEach(([inputSelector, countSelector]) => {
    const input = document.querySelector(inputSelector);
    const count = document.querySelector(countSelector);

    if (!input || !count) return;

    input.addEventListener("input", () => {
      count.textContent = input.value.length;
    });
  });
}

function setupOpinionForm() {
  const form = document.querySelector("#opinionForm");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const choice =
      document.querySelector('input[name="feeling"]:checked')?.value || "";
    const opinion = document.querySelector("#opinion")?.value.trim() || "";

    if (!choice && !opinion) {
      setStatus("Выбери вариант или напиши несколько слов.", "error");
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus("Отправляю в Telegram…");

    try {
      await directTelegramSend(
        "Мнение",
        opinion || "Без дополнительного текста",
        { choice: choice || "Вариант не выбран" }
      );

      setStatus("Ответ отправлен Юсуфу в Telegram.", "ok");
      form.reset();

      const count = document.querySelector("#opinionCount");
      if (count) count.textContent = "0";
    } catch (error) {
      setStatus(`Не отправилось: ${error.message}`, "error");
    } finally {
      button.disabled = false;
    }
  });
}

function setupFinalChoices() {
  document.querySelectorAll("[data-final-choice]").forEach((button) => {
    button.addEventListener("click", async () => {
      const message =
        document.querySelector("#finalMessage")?.value.trim() ||
        "Без дополнительного сообщения";

      const buttons = [...document.querySelectorAll("[data-final-choice]")];
      buttons.forEach((item) => item.disabled = true);
      setStatus("Отправляю ответ в Telegram…");

      try {
        await directTelegramSend(
          "Финальный ответ",
          button.dataset.finalChoice,
          { message }
        );

        setStatus("Ответ отправлен. Спасибо за честность.", "ok");
      } catch (error) {
        setStatus(`Не отправилось: ${error.message}`, "error");
        buttons.forEach((item) => item.disabled = false);
      }
    });
  });
}

function setupTelegramState() {
  const box = document.querySelector("#telegramState");
  if (!box) return;

  if (telegramConfigured()) {
    box.classList.add("ok");
    box.querySelector("p").textContent =
      "Telegram настроен. Ответы будут приходить Юсуфу.";
  } else {
    box.classList.add("error");
    box.querySelector("p").textContent =
      "В telegram-config.js ещё не вставлены BOT_TOKEN и CHAT_ID.";
  }
}

function setupSimpleTestPage() {
  const status = document.querySelector("#setupStatus");
  const button = document.querySelector("#testTelegram");

  if (!status || !button) return;

  if (telegramConfigured()) {
    status.classList.add("ok");
    status.innerHTML =
      "<span>✓</span><p>BOT_TOKEN и CHAT_ID заполнены.</p>";
  } else {
    status.classList.add("error");
    status.innerHTML =
      "<span>!</span><p>Открой telegram-config.js и вставь две настройки.</p>";
  }

  button.addEventListener("click", async () => {
    button.disabled = true;
    status.className = "setup-status";
    status.innerHTML =
      '<span class="loader"></span><p>Отправляю тест…</p>';

    try {
      // Test page should work regardless of the visitor consent choice.
      const previousConsent = getConsent();
      localStorage.setItem(CONSENT_KEY, "allow");

      await directTelegramSend(
        "Тест",
        "Тестовое сообщение. Простое подключение работает."
      );

      if (previousConsent === null) {
        localStorage.removeItem(CONSENT_KEY);
      } else {
        localStorage.setItem(CONSENT_KEY, previousConsent);
      }

      status.classList.add("ok");
      status.innerHTML =
        "<span>✓</span><p>Тест отправлен. Проверь Telegram.</p>";
    } catch (error) {
      status.classList.add("error");
      status.innerHTML = `<span>!</span><p>${error.message}</p>`;
    } finally {
      button.disabled = false;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupConsent();
  setupTracking();
  setupPhotoTilt();
  setupCursorGlow();
  setupSound();
  setupCounters();
  setupOpinionForm();
  setupFinalChoices();
  setupTelegramState();
  setupSimpleTestPage();
});
