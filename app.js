const STORAGE_KEY = "program_app_offline_v1";

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function daysDiff(isoDate) {
  const now = new Date(todayISO() + "T00:00:00");
  const target = new Date(isoDate + "T00:00:00");
  return Math.round((target - now) / (1000 * 60 * 60 * 24));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        dailyGoalMinutes: Number(parsed.dailyGoalMinutes) || 90,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
      };
    }
  } catch (e) {}
  return { dailyGoalMinutes: 90, sessions: [] };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2000);
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 300);
  } catch (e) {}
}

let state = loadState();
let currentFilter = "all";
let summaryRange = "7";

let timerTotalSec = 45 * 60;
let timerLeftSec = 45 * 60;
let timerInterval = null;

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function updateTimerUI() {
  document.getElementById("timerDisplay").textContent = formatTime(timerLeftSec);
  document.getElementById("startPauseBtn").textContent = timerInterval ? "Duraklat" : "Başlat";
}

function completeTimerAndLog() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  const lesson = document.getElementById("timerLesson").value.trim() || "Genel Ders";
  const topic = document.getElementById("timerTopic").value.trim() || "Odak Oturumu";
  const elapsedMin = Math.round((timerTotalSec - timerLeftSec) / 60);
  const mins = Math.max(1, elapsedMin || Math.round(timerTotalSec / 60));

  state.sessions.unshift({
    id: "s-" + Date.now(),
    lesson,
    topic,
    minutes: mins,
    date: todayISO(),
    status: "completed"
  });
  saveState();
  playBeep();
  timerLeftSec = timerTotalSec;
  updateTimerUI();
  render();
  showToast(`${mins} dk kaydedildi: ${lesson}`);
}

function renderSubjectSummary() {
  const container = document.getElementById("subjectSummaryList");
  const map = {};

  state.sessions.forEach(s => {
    const diff = daysDiff(s.date);
    const inRange =
      summaryRange === "all" ||
      (summaryRange === "1" && diff === 0) ||
      (summaryRange === "7" && diff <= 0 && diff > -7) ||
      (summaryRange === "30" && diff <= 0 && diff > -30);

    if (!inRange) return;

    const key = (s.lesson || "Genel Ders").trim();
    if (!map[key]) {
      map[key] = { lesson: key, completed: 0, planned: 0 };
    }
    if (s.status === "completed") {
      map[key].completed += Number(s.minutes) || 0;
    } else {
      map[key].planned += Number(s.minutes) || 0;
    }
  });

  const items = Object.values(map).sort(
    (a, b) => (b.completed + b.planned) - (a.completed + a.planned)
  );

  if (!items.length) {
    container.innerHTML = `<div class="empty">Bu dönem için ders özeti verisi yok.</div>`;
    return;
  }

  container.innerHTML = items.map(item => {
    const total = item.completed + item.planned;
    const pct = total > 0 ? Math.round((item.completed / total) * 100) : 0;
    const barColor = pct >= 80 ? "var(--success)" : "var(--primary)";
    return `
      <div class="item" style="display: grid; gap: 6px;">
        <div class="row" style="justify-content: space-between;">
          <div class="item-title">${item.lesson}</div>
          <div class="item-meta">
            Gerçekleşen: <strong>${item.completed} dk</strong> / Toplam: ${total} dk (%${pct})
          </div>
        </div>
        <div class="progress-bar" style="margin-top: 0;">
          <div class="progress-fill" style="width: ${pct}%; background: ${barColor};"></div>
        </div>
      </div>
    `;
  }).join("");
}

function render() {
  const goal1 = state.dailyGoalMinutes || 90;
  const goal7 = goal1 * 7;
  const goal30 = goal1 * 30;

  let sum1 = 0, sum7 = 0, sum30 = 0;
  state.sessions.forEach(s => {
    if (s.status !== "completed") return;
    const diff = daysDiff(s.date);
    if (diff === 0) sum1 += Number(s.minutes);
    if (diff <= 0 && diff > -7) sum7 += Number(s.minutes);
    if (diff <= 0 && diff > -30) sum30 += Number(s.minutes);
  });

  const pct1 = Math.min(100, Math.round((sum1 / goal1) * 100));
  const pct7 = Math.min(100, Math.round((sum7 / goal7) * 100));
  const pct30 = Math.min(100, Math.round((sum30 / goal30) * 100));

  document.getElementById("stat1d").textContent = `${sum1} dk`;
  document.getElementById("goal1dText").textContent = `Hedef: ${goal1} dk (%${pct1})`;
  document.getElementById("bar1d").style.width = `${pct1}%`;

  document.getElementById("stat7d").textContent = `${sum7} dk`;
  document.getElementById("goal7dText").textContent = `Hedef: ${goal7} dk (%${pct7})`;
  document.getElementById("bar7d").style.width = `${pct7}%`;

  document.getElementById("stat30d").textContent = `${sum30} dk`;
  document.getElementById("goal30dText").textContent = `Hedef: ${goal30} dk (%${pct30})`;
  document.getElementById("bar30d").style.width = `${pct30}%`;

  document.getElementById("dailyGoalInput").value = goal1;

  const listEl = document.getElementById("sessionList");
  const filtered = state.sessions
    .filter(s => {
      const diff = daysDiff(s.date);
      if (currentFilter === "today") return diff === 0;
      if (currentFilter === "future") return diff > 0;
      if (currentFilter === "past") return diff < 0;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty">Bu görünümde henüz kayıt yok.</div>`;
  } else {
    listEl.innerHTML = filtered.map(s => {
      const isDone = s.status === "completed";
      const statusLabel = isDone ? "Tamamlandı" : "Planlandı";
      return `
        <div class="item ${isDone ? "done" : ""}">
          <div>
            <div class="item-title">${s.lesson} — ${s.topic}</div>
            <div class="item-meta">${s.date} • ${s.minutes} dk • ${statusLabel}</div>
          </div>
          <div class="row">
            <button class="small ${isDone ? "" : "success"}" type="button" data-toggle="${s.id}">
              ${isDone ? "Geri Al" : "Tamamla"}
            </button>
            <button class="small danger" type="button" data-delete="${s.id}">Sil</button>
          </div>
        </div>
      `;
    }).join("");
  }

  renderSubjectSummary();
}

document.getElementById("dateInput").value = todayISO();

document.querySelectorAll("[data-preset]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    const m = Number(btn.dataset.preset);
    timerTotalSec = m * 60;
    timerLeftSec = timerTotalSec;
    document.getElementById("customMin").value = m;
    updateTimerUI();
  });
});

document.getElementById("setCustomBtn").addEventListener("click", () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  const m = Math.max(1, Math.min(240, Number(document.getElementById("customMin").value) || 45));
  timerTotalSec = m * 60;
  timerLeftSec = timerTotalSec;
  updateTimerUI();
});

document.getElementById("startPauseBtn").addEventListener("click", () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  } else {
    timerInterval = setInterval(() => {
      timerLeftSec--;
      if (timerLeftSec <= 0) {
        timerLeftSec = 0;
        completeTimerAndLog();
      } else {
        updateTimerUI();
      }
    }, 1000);
  }
  updateTimerUI();
});

document.getElementById("resetTimerBtn").addEventListener("click", () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  timerLeftSec = timerTotalSec;
  updateTimerUI();
});

document.getElementById("finishTimerBtn").addEventListener("click", completeTimerAndLog);

document.getElementById("saveGoalBtn").addEventListener("click", () => {
  const val = Math.max(10, Math.min(720, Number(document.getElementById("dailyGoalInput").value) || 90));
  state.dailyGoalMinutes = val;
  saveState();
  render();
  showToast(`Günlük hedef ${val} dk olarak güncellendi`);
});

document.getElementById("addForm").addEventListener("submit", e => {
  e.preventDefault();
  state.sessions.unshift({
    id: "s-" + Date.now(),
    lesson: document.getElementById("lessonInput").value.trim(),
    topic: document.getElementById("topicInput").value.trim(),
    minutes: Number(document.getElementById("minutesInput").value),
    date: document.getElementById("dateInput").value,
    status: document.getElementById("statusInput").value
  });
  saveState();
  e.target.reset();
  document.getElementById("minutesInput").value = 45;
  document.getElementById("dateInput").value = todayISO();
  render();
  showToast("Kayıt eklendi");
});

document.getElementById("sessionList").addEventListener("click", e => {
  const toggleId = e.target.dataset.toggle;
  const deleteId = e.target.dataset.delete;
  if (toggleId) {
    const item = state.sessions.find(s => s.id === toggleId);
    if (item) {
      item.status = item.status === "completed" ? "planned" : "completed";
      saveState();
      render();
    }
  } else if (deleteId) {
    state.sessions = state.sessions.filter(s => s.id !== deleteId);
    saveState();
    render();
    showToast("Kayıt silindi");
  }
});

document.querySelectorAll("[data-filter]").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentFilter = tab.dataset.filter;
    render();
  });
});

document.querySelectorAll("[data-summary-range]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-summary-range]").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    summaryRange = btn.dataset.summaryRange;
    renderSubjectSummary();
  });
});

document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `program-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("JSON yedek indirildi");
});

document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (Array.isArray(parsed.sessions)) {
        state = {
          dailyGoalMinutes: Number(parsed.dailyGoalMinutes) || 90,
          sessions: parsed.sessions
        };
        saveState();
        render();
        showToast("JSON yedeği yüklendi");
      }
    } catch (err) {
      showToast("Geçersiz JSON dosyası");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

updateTimerUI();
render();
