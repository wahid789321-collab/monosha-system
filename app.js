const KEY = "monoshaSystemV1";
const $ = id => document.getElementById(id);

let state = JSON.parse(localStorage.getItem(KEY) || "{}");
state = Object.assign({
  passwordHash: "",
  wirdDone: {},
  tasks: [],
  materials: [],
  projects: [],
  messages: [],
  chat: [],
  inbox: [],
  settings: { whatsapp: "", email: "" }
}, state);

try { const _ib = JSON.parse(localStorage.getItem("monoshaInboxBackupV1") || "[]"); if (Array.isArray(_ib)) { const _seen = new Set((state.inbox||[]).map(m=>(m.date||"")+"|"+(m.text||""))); _ib.forEach(m=>{ const k=(m.date||"")+"|"+(m.text||""); if(m&&m.text&&!_seen.has(k)){state.inbox.push(m);_seen.add(k);} }); } } catch(e) {}
if (!state.settings) state.settings = {};
if (!Array.isArray(state.inbox)) state.inbox = [];
const MONOSHA_EMAIL = "monosha@monosha-system.app";
const TASKS_KEY = "monoshaTasksBackupV1";
const INBOX_KEY = "monoshaInboxBackupV1";
let cloudTimer = null;
let lastSavedTasks = "";
let lastSavedMessages = "";
let lastSavedInbox = "";
function cloudDb() {
  if (!window.FIREBASE_CONFIG || !window.firebase) return null;
  if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
  return firebase.firestore();
}
function saveTasksCloud() {
  const tasksJson = JSON.stringify(state.tasks || []);
  localStorage.setItem(TASKS_KEY, tasksJson);
  if (tasksJson === lastSavedTasks) return;
  const db = cloudDb();
  if (!db || !firebase.auth().currentUser) return;
  lastSavedTasks = tasksJson;
  db.collection("users").doc("monoshaTasks").set({
    tasks: state.tasks,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  }).catch(() => { lastSavedTasks = ""; });
}
function saveMessagesCloud() {
  const messagesJson = JSON.stringify(state.messages || []);
  if (messagesJson === lastSavedMessages) return;
  const db = cloudDb();
  if (!db || !firebase.auth().currentUser) return;
  lastSavedMessages = messagesJson;
  db.collection("users").doc("monoshaMessages").set({
    messages: state.messages,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  }).catch(() => { lastSavedMessages = ""; });
}

function mergeInbox(list) {
  if (!Array.isArray(list)) return;
  if (!Array.isArray(state.inbox)) state.inbox = [];
  const seen = new Set(state.inbox.map(m => (m.date || "") + "|" + (m.text || "")));
  list.forEach(m => { if (!m || !m.text) return; const key = (m.date || "") + "|" + m.text; if (!seen.has(key)) { state.inbox.push(m); seen.add(key); } });
}
function saveInboxCloud() {
  const inboxJson = JSON.stringify(state.inbox || []);
  try { localStorage.setItem(INBOX_KEY, inboxJson); } catch (e) {}
  if (inboxJson === lastSavedInbox) return;
  const db = cloudDb();
  if (!db || !firebase.auth().currentUser) return;
  lastSavedInbox = inboxJson;
  db.collection("users").doc("monoshaInbox").set({
    inbox: state.inbox,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  }).catch(() => { lastSavedInbox = ""; });
}
const BUILTIN_PROJECTS = ["بحبك يا منوشة","لو تعرفي","وعد مني ليكي","ملاكي الصغير","محطة اسمها منوشة","لو قلبي بيتكلم","مكاني الصح","لو العمر بيتعاد","حكاية تبدأ بيكي","أمان قلبي","حقك عليا يا ملاكي","كنز قلبي","موجة على شط قلبك","متزعليش مني","ضحكتك عندي بالدنيا","أول يوم في السنة بيكي","خلصتي أول مادة يا ملاكي","أنا جنبك يا ملاكي"];
function persistableState() {
  const copy = Object.assign({}, state);
  copy.projects = (state.projects || []).map(pr => BUILTIN_PROJECTS.some(t => (pr.title || "").includes(t)) ? { title: pr.title, date: pr.date, code: "" } : pr);
  return copy;
}
function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(persistableState())); } catch (e) {}
}
function save() {
  saveLocal();
  saveTasksCloud();
  saveMessagesCloud();
  saveInboxCloud();
  const db = cloudDb();
  if (!db || !firebase.auth().currentUser) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => {
    const copy = persistableState();
    db.collection("users").doc("monosha").set({
      wirdDone: copy.wirdDone,
      tasks: copy.tasks,
      materials: copy.materials,
      projects: copy.projects,
      messages: copy.messages,
      chat: copy.chat,
      settings: copy.settings,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(() => {});
  }, 800);
}
async function loadCloud() {
  const db = cloudDb();
  if (!db) return;
  try {
    const [doc, tasksDoc, messagesDoc, inboxDoc] = await Promise.all([
      db.collection("users").doc("monosha").get(),
      db.collection("users").doc("monoshaTasks").get(),
      db.collection("users").doc("monoshaMessages").get(),
      db.collection("users").doc("monoshaInbox").get()
    ]);
    if (inboxDoc.exists) mergeInbox(inboxDoc.data().inbox);
    if (doc.exists) {
      const data = doc.data();
      ["wirdDone", "materials", "projects", "chat"].forEach(k => {
        if (data[k] !== undefined) state[k] = data[k];
      });
      if (data.settings) {
        const mergedSettings = Object.assign({}, state.settings, data.settings);
        Object.keys(state.settings || {}).forEach(k => { if (k.startsWith("happy") && state.settings[k]) mergedSettings[k] = true; });
        state.settings = mergedSettings;
      }
      mergeInbox(data.inbox);
      if (messagesDoc.exists && Array.isArray(messagesDoc.data().messages)) {
        state.messages = messagesDoc.data().messages;
        lastSavedMessages = JSON.stringify(state.messages);
      } else {
        if (Array.isArray(data.messages)) state.messages = data.messages;
        lastSavedMessages = "";
        saveMessagesCloud();
      }
      if (tasksDoc.exists && Array.isArray(tasksDoc.data().tasks)) {
        state.tasks = tasksDoc.data().tasks;
        lastSavedTasks = JSON.stringify(state.tasks);
        localStorage.setItem(TASKS_KEY, lastSavedTasks);
      } else {
        let backupTasks = null;
        try { backupTasks = JSON.parse(localStorage.getItem(TASKS_KEY) || "null"); } catch (e) {}
        if (Array.isArray(backupTasks)) state.tasks = backupTasks;
        else if (Array.isArray(data.tasks)) state.tasks = data.tasks;
        lastSavedTasks = "";
        saveTasksCloud();
      }
      saveLocal();
      lastSavedInbox = "";
      saveInboxCloud();
    } else {
      save();
    }
  } catch (e) {}
}
function hash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
  return String(h);
}
function todayKey() {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function esc(text) {
  return String(text || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

const wirdList = [
  { title: "سورة الكهف", detail: "الآيات 1 - 10", surah: 18, from: 1, to: 10 },
  { title: "سورة يس", detail: "الآيات 1 - 20", surah: 36, from: 1, to: 20 },
  { title: "سورة الملك", detail: "السورة كاملة", surah: 67, from: 1, to: 30 },
  { title: "سورة الرحمن", detail: "الآيات 1 - 30", surah: 55, from: 1, to: 30 },
  { title: "سورة البقرة", detail: "الآيات 1 - 20", surah: 2, from: 1, to: 20 },
  { title: "سورة آل عمران", detail: "الآيات 1 - 20", surah: 3, from: 1, to: 20 },
  { title: "سورة الإخلاص", detail: "السورة كاملة ثلاث مرات", surah: 112, from: 1, to: 4 }
];
async function loadWirdText() {
  const wird = todayWird();
  try {
    const res = await fetch("https://api.alquran.cloud/v1/surah/" + wird.surah + "/quran-uthmani");
    const json = await res.json();
    const ayahs = json.data.ayahs.slice(wird.from - 1, wird.to);
    const html = ayahs.map(a => esc(a.text) + ' <span class="ayah-num">﴿' + a.numberInSurah + '﴾</span>').join(" ");
    $("lockWirdText").innerHTML = html;
    $("wirdText").innerHTML = html;
  } catch (e) {
    const msg = "ما عرفناش نحمل الورد، اتأكدي من النت واعملي تحديث للصفحة.";
    $("lockWirdText").textContent = msg;
    $("wirdText").textContent = msg;
  }
}
function todayWird() {
  const d = new Date();
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return wirdList[day % wirdList.length];
}

function setupLogin() {
  $("loginHint").textContent = "ادخلي كلمة مرورك عشان يفتح نظامك، وأول مرة اختاري كلمة مرور واحفظيها كويس.";
  $("showPass").onchange = e => { $("passwordInput").type = e.target.checked ? "text" : "password"; };
$("loginBtn").onclick = async () => {
    const pass = $("passwordInput").value.trim();
    if (pass.length < 6) { $("loginError").textContent = "كلمة المرور لازم تكون 6 حروف أو أرقام على الأقل."; return; }
    $("loginError").textContent = "";
    $("loginBtn").textContent = "بنفتح نظامك...";
    try {
      cloudDb();
      try {
        await firebase.auth().createUserWithEmailAndPassword(MONOSHA_EMAIL, pass);
      } catch (e) {
        if (e.code === "auth/email-already-in-use") {
          await firebase.auth().signInWithEmailAndPassword(MONOSHA_EMAIL, pass);
        } else throw e;
      }
      await loadCloud();
      sessionStorage.setItem("monoshaLoggedIn", "1");
      showAfterLogin();
    } catch (e) {
      $("loginError").textContent = (e.code === "auth/invalid-credential" || e.code === "auth/wrong-password")
        ? "كلمة المرور غلط، جربي تاني."
        : "حصلت مشكلة في الدخول (" + (e.code || "unknown") + ")، جربي تاني بعد شوية.";
    }
    $("loginBtn").textContent = "دخول";
  };
  $("passwordInput").addEventListener("keydown", e => { if (e.key === "Enter") $("loginBtn").click(); });
}

function showAfterLogin() {
  $("loginScreen").classList.add("hidden");
  const wird = todayWird();
  $("lockWirdTitle").textContent = wird.title;
  $("lockWirdDetail").textContent = wird.detail;
  loadWirdText();
  if (state.wirdDone[todayKey()]) openApp();
  else $("wirdLock").classList.remove("hidden");
}

function markWirdDone() {
  state.wirdDone[todayKey()] = todayWird().title + " - " + todayWird().detail;
  save();
  openApp();
}

function openApp() {
  $("wirdLock").classList.add("hidden");
  $("app").classList.remove("hidden");
  renderAll();
  showTaskReminder();
}
let reminderQueue = [];
function showTaskReminder() {
  reminderQueue = state.tasks.map((t, i) => ({ t, i })).filter(x => !x.t.done && !x.t.remindOff && x.t.remindSeenDay !== todayKey());
  nextReminder();
}
function nextReminder() {
  const modal = $("reminderModal");
  if (!modal) return;
  if (!reminderQueue.length) { modal.classList.add("hidden"); modal.style.display = "none"; return; }
  $("reminderText").textContent = reminderQueue[0].t.text;
  modal.classList.remove("hidden"); modal.style.display = "flex";
}
if ($("reminderOkBtn")) $("reminderOkBtn").onclick = () => { const cur = reminderQueue.shift(); if (cur) { state.tasks[cur.i].remindSeenDay = todayKey(); save(); } nextReminder(); };
if ($("reminderLaterBtn")) $("reminderLaterBtn").onclick = () => {
  const cur = reminderQueue.shift();
  nextReminder();
  if (cur) setTimeout(() => { reminderQueue.unshift(cur); nextReminder(); }, 30 * 60 * 1000);
};
if ($("reminderOffBtn")) $("reminderOffBtn").onclick = () => {
  const cur = reminderQueue.shift();
  if (cur) { state.tasks[cur.i].remindOff = true; save(); }
  nextReminder();
};

function renderAll() {
  const wird = todayWird();
  $("todayDate").textContent = new Date().toLocaleDateString("ar-EG", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  $("homeWird").textContent = wird.title + " - " + wird.detail;
  $("homeWirdStatus").textContent = state.wirdDone[todayKey()] ? "خلصتي ورد النهارده ✓" : "لسه ما خلصتيش ورد النهارده";
  $("wirdTitle").textContent = wird.title;
  $("wirdDetail").textContent = wird.detail;
  $("wirdStatus").textContent = state.wirdDone[todayKey()] ? "ورد النهارده اتقرأ ✓" : "";
  $("statMaterials").textContent = state.materials.length;
  $("statProjects").textContent = state.projects.length;
  $("statMessages").textContent = state.inbox.length;
  $("settingWhatsapp").value = state.settings.whatsapp || "";
  $("settingEmail").value = state.settings.email || "";
  renderHeroPhoto(); renderGallery();
  renderTasks(); renderWirdHistory(); renderMaterials(); renderProjects(); renderMessages(); renderChat();
}

function renderHeroPhoto() {
  const wrap = $("heroPhotoWrap"), img = $("heroPhoto");
  if (!wrap || !img) return;
  const src = (state.settings && state.settings.heroPhoto) || "";
  if (src.startsWith("data:image/")) { img.src = src; wrap.classList.remove("hidden"); }
  else { img.removeAttribute("src"); wrap.classList.add("hidden"); }
}
function renderGallery() {
  const card = $("galleryCard"), grid = $("galleryGrid");
  if (!card || !grid) return;
  const photos = ((state.settings && state.settings.galleryPhotos) || []).filter(x => typeof x === "string" && x.startsWith("data:image/"));
  if (!photos.length) { card.classList.add("hidden"); grid.innerHTML = ""; return; }
  card.classList.remove("hidden");
  grid.innerHTML = photos.map((src, i) => `<figure class="polaroid"><span class="polaroid-pin">💗</span><img src="${src}" alt="منوشة" onclick="openPhoto(${i})"><figcaption>ملاكي الصغير 🌚❤️</figcaption></figure>`).join("");
  window._galleryPhotos = photos;
}
window.openPhoto = i => {
  const box = $("photoLightbox"), img = $("photoLightboxImg");
  if (!box || !img || !window._galleryPhotos) return;
  img.src = window._galleryPhotos[i]; box.classList.remove("hidden");
};
function renderTasks() {
  $("taskList").innerHTML = state.tasks.map((t, i) =>
    `<li><span class="${t.done ? "done" : ""}">${esc(t.text)}</span>
     <span><button class="small-btn" onclick="toggleTask(${i})">${t.done ? "رجوع" : "تم"}</button>
     <button class="small-btn" onclick="deleteTask(${i})">حذف</button></span></li>`).join("") || "<li>مفيش حاجات مهمة لسه.</li>";
}
window.toggleTask = i => { state.tasks[i].done = !state.tasks[i].done; save(); renderTasks(); };
window.deleteTask = i => { state.tasks.splice(i, 1); save(); renderTasks(); };

function renderWirdHistory() {
  const days = Object.keys(state.wirdDone).sort().reverse();
  $("wirdHistory").innerHTML = days.map(d => `<li><span>${esc(d)}</span><span>${esc(state.wirdDone[d])} ✓</span></li>`).join("") || "<li>لسه مفيش سجل.</li>";
}

function summarize(text) {
  const sentences = text.replace(/\s+/g, " ").split(/(?<=[.!؟?])\s+|\n+/).map(s => s.trim()).filter(s => s.length > 25);
  if (!sentences.length) return text.slice(0, 500);
  const freq = {};
  text.split(/\s+/).forEach(w => { w = w.replace(/[^\p{L}\p{N}]/gu, ""); if (w.length > 3) freq[w] = (freq[w] || 0) + 1; });
  return sentences
    .map(s => ({ s, score: s.split(/\s+/).reduce((a, w) => a + (freq[w.replace(/[^\p{L}\p{N}]/gu, "")] || 0), 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(6, sentences.length))
    .map(x => "• " + x.s)
    .join("\n");
}

function renderMaterials() {
  $("materialsList").innerHTML = state.materials.map((m, i) =>
    `<div class="card folder-card"><div class="folder-head"><span class="folder-icon">📁</span><h3>${esc(m.title)}</h3></div>${m.image ? `<img class="material-img" src="${m.image}" alt="">` : ""}
     <div class="row"><button class="btn gold" onclick="toggleSummary(${i})">عرض الملخص 👁️</button>
     <button class="btn outline" onclick="downloadSummary(${i})">نزّليه PDF 📥</button>
     <button class="small-btn" onclick="deleteMaterial(${i})">حذف</button></div>
     <p class="summary hidden" id="summary${i}">${esc(m.summary)}</p></div>`).join("");
}
window.deleteMaterial = i => { state.materials.splice(i, 1); save(); renderAll(); };
window.toggleSummary = i => $("summary" + i).classList.toggle("hidden");
window.downloadSummary = i => {
  const m = state.materials[i];
  const win = window.open("", "_blank");
  win.document.write(`<html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>${esc(m.title)}</title><style>body{font-family:sans-serif;padding:40px;line-height:2;color:#2e1065}h1{color:#7c3aed}</style></head><body><h1>${esc(m.title)}</h1><p>${esc(m.summary).replace(/\n/g, "<br>")}</p><script>window.print()<\/script></body></html>`);
  win.document.close();
};

async function renderProjects() {
  try {
    {
      const ensureHappy = (flag, text, date, gate) => { if (new Date() >= new Date(gate) && !(state.inbox || []).some(m => m.text === text)) state.inbox.push({ text, date }); if (new Date() >= new Date(gate)) state.settings[flag] = true; };
      ensureHappy("happy20261226", "يا منوشة يا أمان قلبي وروحي 🫂🌚❤️ كلامك امبارح فضل صاحي جوايا طول الليل، لما قلتيلي إني الراجل اللي بتتمنيه من وانتي صغيرة وإنك لقيتي أمانك عندي 🥹💗 عارفة؟ أنا من يومها وأنا حاسس بمسؤولية حلوة، إني أفضل دايمًا المكان اللي ترتاحي فيه، والسند اللي ما يميلش، والقلب اللي يختارك كل يوم من غير تردد 🫶✨ أنا مش عاوز من الدنيا غير ضحكتك تفضل منورة، وقلبك يفضل مطمن، وربنا يجمعنا في الحلال ونكبر ونعجز سوا وإيدينا في إيدين بعض زي ما حلمتي 🏡💍🤍 ربنا يحفظك ليا يا ملاكي الصغير، ويبعد عنك كل زعل وكل وجع، ويكتبلك أيام حلوة شبه قلبك النقي 🌸🤲 بحبك أوي أوي يا منة، النهاردة وبكره ولحد آخر العمر ♾️💌🫂 متنسيش تصلي على النبي ﷺ 🤲✨", "26 / 12 / 2026 - 4:00 عصرًا", "2026-12-26T16:00:00");
      ensureHappy("happyHaqqak20261226", "يا منوشة أنا آسف من قلبي 🥺💗🌚 والله العظيم ما كان قصدي أقلل منك ولا أزعلك، انتي أغلى حد عندي وعقلك وقلبك عندي بالدنيا كلها ❤️✨ أنا غلطت في اختيار كلامي وحقك عليا، وما تستاهليش مني غير الحنية والاحترام والدلع يا ملاكي الصغير 🫂🌸 سامحيني يا قمري، زعلك بيوجع قلبي أوي، وأنا عمري ما أرضى أشوفك زعلانة بسببي 🥹🤍 عملت لك مشروع مخصوص عشان أقولك قد إيه بحبك وقد إيه انتي فوق راسي 👑💞 بحبك أوي أوي يا منوشة، النهاردة وبكره وكل العمر ♾️💌 متنسيش تصلي على النبي ﷺ 🤲✨", "26 / 12 / 2026", "2026-12-26T00:00:00");
      ensureHappy("happy20261227", "يا كنز قلبي اللي لقيته بعد تعب الطريق كله يا منوشة 🗺️💎🌚❤️ عارفة؟ أنا كل يوم بكتشف إن وجودك في حياتي مش حاجة عادية، ده أغلى رزق ربنا كتبهولي 🥹🤲 ضحكتك بتفتح لي باب فرحة، وكلامك بيطمن قلبي، ودعوتك بتقويني وأنا ماشي في امتحاناتي وتعب أيامي 🎓💪💗 أنا مش عاوز من الدنيا كنوز ولا حاجة، أنا عاوزك انتي، عاوز أفضل أختارك كل يوم وأحافظ على قلبك وأكون سندك اللي ما يميلش 🫂🤍 وبحلم باليوم اللي ربنا يجمعنا فيه في الحلال، ونبني بيتنا الصغير الدافي ونكبر ونعجز سوا وإيدينا في إيدين بعض 🏡💍✨ ربنا يحفظك ليا يا ملاكي الصغير، ويفرح قلبك، ويبعد عنك كل زعل، ويخليني دايمًا سبب في ضحكتك 🌸😍 بحبك أوي أوي يا منوشة، النهاردة وبكره وكل يوم لحد آخر العمر ♾️💌💎 متنسيش تصلي على النبي ﷺ 🤲✨", "27 / 12 / 2026 - 4:00 عصرًا", "2026-12-27T11:11:00");
      ensureHappy("happy20270101", "صباح أول يوم في السنة يا ملاكي 🌚💗🎆 عارف إن عندك فاينل بكره أول مادة، وعارف إن قلبك ممكن يكون قلقان، فجيت أطمنك وأقولك: انتي قدها يا صغيرتي 📚💪💗 تعبك مش هيضيع، وكل مرة ذاكرتي وانتى تعبانة وكملتي ربنا شايفها وهيجازيكي عنها خير بإذن الله 🤲✨ متخليش الخوف يهز ثقتك، انتي ذكية وشاطرة وبتعرفي تجمعي نفسك، والمعلومات اللي ذاكرتيها هتحضر في وقتها وانتى هادية ومطمنة 🌸📖 النهاردة راجعي على مهلك، خدي نفسك، كلي كويس ونامي بدري، وسيبي الباقي على ربنا 🫂💗 أنا واثق فيكي من قبل ما تدخلي اللجنة، وفخور بيكي من قبل ما النتيجة تطلع، لأن قيمتك عندي أكبر من أي درجة وأغلى من أي تقدير 🥹❤️ بكره وانتى داخلة افتكري إن وراكي قلب بيدعيلك طول الوقت: يا رب افتح على منوشتي، وثبّت قلبها، وذكّرها بما نسيت، واجعل أول مادة بداية نجاح وفرحة كبيرة ليها 🤲💗 ولو سؤال وقف معاكي سيبيه وكملي وارجعيله وانتى أهدى، سؤال واحد عمره ما يهز شطارتك 📝✨ وبعد ما تخلصي تعالي احكيلي، هسمعك وأطبطب عليكي ونكمل مع بعض خطوة بخطوة لحد آخر مادة وطول العمر بإذن الله 🤝💗 كل سنة وانتى معايا يا قمري، وكل سنة وانتى أول دعوة وأجمل بداية وأغلى قلب 🌚🎆💗 بحبك أوي أوي، وبالتوفيق يا ملاكي 📚✨💗", "1 / 1 / 2027 - 4:00 عصرًا", "2027-01-01T16:00:00");
      ensureHappy("happy20270102", "خلصتي أول مادة يا ملاكي 📚🌚💗✨ والحمد لله على أول خطوة عدت على خير يا قمري 🥹🤲 أنا قاعد دلوقتي وقلبي فرحان بيكي فرحة ما تتوصفش، مش عشان نتيجة لسه ما طلعتش، لكن عشان انتِ دخلتي اللجنة وواجهتي خوفك وكملتي للآخر 💪💗 عارفة يا منوشة؟ الفخر الحقيقي عندي مش رقم بيتكتب في كشف، الفخر إني أشوفك بتتعبي وتصبري وتقومي كل مرة أقوى من اللي قبلها 🫂🌸 مهما حصل في الورقة النهاردة، انتِ عندي ناجحة من قبل ما النتيجة تتعلن، لأنك عملتي اللي عليكي وربنا عمره ما بيضيع تعب حد بيجتهد وقلبه صافي 🤲✨ ما تقعديش تراجعي كل سؤال وتوجعي قلبك يا صغيرتي 🥺💞 اللي فات خلاص بقى وراكي، وطاقتك الحلوة دي محتاجينها للي جاي، وانا جنبك أطبطب عليكي وأفكرك دايمًا إنك قدها وقدود 🌚❤️ النهاردة ارتاحي وكلي حاجة بتحبيها وخدي نفسك على مهلك ☕🌸 جسمك وقلبك يستاهلوا هدنة بعد التوتر، وبكره نبدأ من جديد بهدوء ومن غير ضغط، مادة مادة وخطوة خطوة لحد ما نعدي الفاينل كله سوا 🤝📚💗 بدعيلك من قلبي يا ملاكي: يا رب اجعل أول مادة بداية فرحة كبيرة ليها، وبارك لها في تعبها، وثبت قلبها في كل لجنة جاية، وافتح عليها وذكّرها بما نسيت، واكتب لها نجاح يفرح قلبها وينسيها كل قلق 🤲💗✨ ولو في لحظة حسيتي إنك لوحدك، افتكري إن وراكي قلب بيدعيلك صبح وليل، وبيستنى ضحكتك، وبيحبك في التعب قبل الفرح وفي القلق قبل الطمأنينة 🫂🌙💕 احكيلي عملتي إيه يا قمري لما ترتاحي 💌🌚 احكيلي الحلو والصعب، أنا سامعك بحب ومن غير أي حكم، لأن حضني مكانك الآمن دايمًا يا منوشة 🤍🫂 ربنا يحفظك ليا ويجبر خاطرك ويكملك الفاينل على خير، ويجمعنا في الحلال قريب ونفتكر الأيام دي ونضحك ونقول عديناها سوا 🏡💍💗 بحبك أوي أوي يا ملاكي الصغير، وفخور بيكي النهاردة وبكره وفي كل خطوة جاية 🌚😘📚💗✨ متنسيش تصلي على النبي ﷺ 🤲✨", "2 / 1 / 2027 - 4:00 عصرًا", "2027-01-02T16:00:00");
      ensureHappy("happyGanbek20270102", "أنا جنبك يا ملاكي 🫂🌚💗✨ حاسس بضيقتك من صوتك ومن قلبك، وعاوزك تعرفي إني مش هسيبك تعدي الليلة دي لوحدك أبدًا يا قمري 🥹🤍 مش لازم تحكي ولا تشرحي ولا ترتبي كلامك، لو السكوت أريح لقلبك اسكتي وأنا هقعد جنب سكوتك أطبطب عليكي بدعايا وكلامي لحد ما صدرك يروق 🌙💞 تعالي ارتاحي في حضني يا منوشة، حطي همك على كتفي وخدي نفسك على مهلك، أنا شايلك في قلبي وشايف تعبك ومقدر كل لحظة قلق عديتي بيها 🫂🌸 وبالنسبة لآخر خطوة نسيتيها في السؤال التاني يا صغيرتي 📝🥺 ما تزعليش على حتة صغيرة، انتِ حليتي بنفس الطريقة ووصلتي لآخر السؤال باجتهادك، وده دليل إنك فاهمة وحاولتي بجد، والنسيان في آخر لحظة تحت توتر اللجنة بيحصل لأي حد 💪💗 ربنا شايف تعبك وهيجبر خاطرك، ومش هيضيع مجهودك عشان خطوة واحدة، فما تلوميش نفسك ولا تخلي الزعل يكبر جواكي 🤲✨ أنا فخور بيكي قبل النتيجة وبعدها، فخور بقلبك اللي بيكمل رغم الضغط، وبعيونك اللي لسه بتحاول تبتسم رغم التعب 🥹💕 بدعيلك دلوقتي يا ملاكي: يا رب فرج همها واشرح صدرها وبدل ضيقتها سكينة، واجبر خاطرها في اللي نسيته، واكتب لها فرحة قريبة تنسيها كل زعل، واحفظ ضحكتها وقلبها من كل وجع 🤲🌚💗 لو عاوزة تعيطي عيطي يا قمري، دموعك غالية وأنا همسحها بحبي لحد ما ترجع ضحكتك تنور الدنيا 😭🫂🤍 الدنيا ساعات بتتقل، بس أنا سندك وكتفك وحضنك الآمن في التقل قبل الخفة، وفي الزعل قبل الفرح، ومش هبعد عنك مهما حصل 🤝💗 نامي الليلة وقلبك متطمن إن وراكي قلب بيدعيلك وبيحبك وبيستنى فرحتك، وسيبي آخر خطوة على ربنا الكريم هو هيعوضك خير منها 🌙✨ بحبك أوي أوي يا ملاكي الصغير، وربنا يجمعنا في الحلال قريب ونفتكر الأيام الصعبة دي ونضحك ونقول عديناها سوا 🏡💍💗 متنسيش تصلي على النبي ﷺ 🤲✨", "2 / 1 / 2027 - 7:57 مساءً", "2027-01-02T19:57:00");
    if (new Date() >= new Date("2026-12-30T22:14:00") && !(state.inbox || []).some(m => (m.text || "").startsWith("يا ملاكي الصغير 🌚💗 تعالي في حضني"))) {
      state.inbox.push({ text: "يا ملاكي الصغير 🌚💗 تعالي في حضني ومش لازم تشرحي أي حاجة 🫂❤️‍🩹 أنا عارف إن قلبك تعبان دلوقتي، وعارف إن العياط أوقات بيبقى هو الكلام اللي مش عارف يطلع 😭💗 عيطي براحتك يا عمري، أنا مش هزعل من دموعك ولا هقولك بطلي، أنا بس هقعد جنبك وأمسحها واحدة واحدة لحد ما تهدي 🥺🫂💞\n\nنفسيتك وحشة؟ يبقى حضني مفتوح ليكي طول الليل 🌙💗 ومش مطلوب منك تبقي قوية ولا تضحكي غصب عنك، كفاية إنك تيجي زي ما انتي، بزعلك وتعبك ودموعك، وأنا هحبك في كل حالاتك يا منوشة 🌚❤️ انتي مش عبء على قلبي أبدًا، انتي قلبي نفسه، وتعبك بيوجعني أكتر ما بيوجعك 🫂💔💗\n\nخدي نفس عميق يا ملاكي 🌸💗 وافتكري إن الليلة دي هتعدي، وإن بكره هييجي أخف، وإن فيه واحد بيحبك حب يطمنك مش يضغط عليكي 🥺💞 أنا سندك وضهرك وحضنك الآمن، ولو الدنيا كلها ضاقت بيكي، قلبي واسع ليكي على طول 🌚🫂❤️\n\nنامي وارتاحي يا صغيرتي 😴💗 وسيبي همومك عندي الليلة، أنا هشيلها عنك لحد ما تصحي أهدى. ربنا يطبطب على قلبك ويبدل حزنك راحة ودموعك ابتسامة 🤲💗 بحبك يا منوشة، بحبك في ضحكتك وبحبك في عياطك وبحبك أكتر وانتي محتاجة حضني 🫂🌚💗❤️‍🩹✨", date: "30 / 12 / 2026 - 10:14 مساءً" });
      state.settings.happyHug20261230 = true;
    }

      renderMessages();
      save();
    }
    const code = await (await fetch("love.html?v=" + Date.now())).text();
    const existing = state.projects.find(p => p.title.includes("بحبك يا منوشة"));
    if (existing) existing.code = code;
    else state.projects.unshift({ title: "بحبك يا منوشة 💗", code, date: "17 / 12 / 2026" });
    const lawCode = await (await fetch("law.html?v=" + Date.now())).text();
    const lawExisting = state.projects.find(p => p.title.includes("لو تعرفي"));
    if (lawExisting) lawExisting.code = lawCode;
    else state.projects.unshift({ title: "لو تعرفي يا منوشة 💭❤️", code: lawCode, date: "18 / 12 / 2026" });
    if (new Date() >= new Date("2026-12-19T00:00:00")) {
      const waadCode = await (await fetch("waad.html?v=" + Date.now())).text();
      const waadExisting = state.projects.find(p => p.title.includes("وعد مني ليكي"));
      if (waadExisting) waadExisting.code = waadCode;
      else state.projects.unshift({ title: "وعد مني ليكي يا منوشة 🤝❤️", code: waadCode, date: "19 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-19T00:00:00") && !state.settings.happy20261219) {
      state.inbox.push({ text: "يا نعمة ربنا عليّا يا منوشة 🌸🤍\nوجودك في أيامي عامل زي الشمس بعد ليلة طويلة، بيصحي في قلبي فرحة ما كنتش أعرفها قبلك ☀️🥹\nامبارح كنت طول اليوم بره مع أمي، وبرغم إني كنت بعيد عنك بالمكان، كنتِ حاضرة في بالي في كل لحظة، وكل ما أفتكرك أبتسم وأحس إن تعب اليوم بيهون 💗✨\nكل ما الدنيا تتقل عليّا، أفتكر إنك معايا فأهدى وأقوى، وكأن ربنا باعت لي طمأنينة على هيئة إنسانة 🌹😍\nأنا ممتن لكل لحظة جمعتنا، ولكل ضحكة منك شالت عني تعب، ولكل كلمة منك حسيت بعدها إن الدنيا لسه بخير 🤍🌸\nوبرغم انشغالي وخروجي طول اليوم، وعدي ليكي ثابت ما بيتغيرش: كل يوم مشروع جديد وكل يوم هابي مسج تفرحك، لأني عاوزك تحسي بوجودي جنبك حتى وأنا مشغول 🎁💕\nانتِ الحكاية اللي عاوز أكملها لآخر العمر، والبيت اللي قلبي اختاره، والونس اللي ما بيملش منه أبدًا 🏡❤️\nربنا يديمك ليّا نعمة وفرحة وسند، ويكتب لنا أيام حلوة كتير جاية، ويجمعنا على خير في الحلال قريب يا رب 💍🤲\nمتنساش تصلي على النبي ﷺ ✨\nربنا يحفظك من كل شر، ويفتح لك أبواب الخير، ويخلي قلبك دايمًا مطمن وفرحان يا أغلى الناس 🌙💕", date: "19 / 12 / 2026 - 10:00 مساءً" });
      state.settings.happy20261219 = true;
    }
    if (new Date() >= new Date("2026-12-20T22:00:00")) {
      const malakiCode = await (await fetch("malaki.html?v=" + Date.now())).text();
      const malakiExisting = state.projects.find(p => p.title.includes("ملاكي الصغير"));
      if (malakiExisting) malakiExisting.code = malakiCode;
      else state.projects.unshift({ title: "ملاكي الصغير 🌚😘", code: malakiCode, date: "20 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-20T22:00:00") && !state.settings.happy20261220) {
      state.inbox.push({ text: "يا ملاكي الصغير 🌚😘❤️✨\nمن امبارح والاسم ده مش بيطلع من بالي 🥹💗 كل ما أفتكر إنه عجبك أوي كده قلبي بيضحك لوحده 😍🌸 انتِ فعلًا ملاكي، بطيبتك وبراءتك وضحكتك اللي بتنور أيامي 🌞✨ وبقلبك اللي مفيش زيه في الدنيا كلها 💕\nعاوزك تعرفي إن مكانتك عندي مش صغيرة أبدًا يا ملاكي 🌚❤️ انتِ أكبر فرحة وأغلى نعمة وأجمل رزق ربنا كتبه لي 🤲✨ بس بحب أدلعك وأحميكي وأخبيكي في قلبي من أي حاجة ممكن تزعلك 🤗🔐💗\nاضحكي على طول يا ملاكي الصغير 😍🌙 ضحكتك دي دوا قلبي وسبب قوتي، ولو في يوم تعبتي أو الدنيا ضاقت بيكي افتكري إن ليكي ضهر وسند وحضن أمان عمره ما هيتخلى عنك مهما حصل 💪❤️‍🔥\nربنا يحفظك ليا ويحقق لك كل أحلامك ويفرح قلبك على قد ما وجودك مفرح قلبي 🤲🌸✨ ويجمعنا في الحلال قريب ونعيش العمر كله سوا يا ملاكي 💍🏡❤️\nبحبك يا ملاكي الصغير 🌚😘 النهاردة وبكره وكل يوم وكل سنة والعمر كله 💕♾️\nمتنسيش تصلي على النبي ﷺ 🤲✨", date: "20 / 12 / 2026 - 10:00 مساءً" });
      state.settings.happy20261220 = true;
    }

    if (new Date() >= new Date("2026-12-21T16:00:00")) {
      const mahattaCode = await (await fetch("mahatta.html?v=" + Date.now())).text();
      const mahattaExisting = state.projects.find(p => p.title.includes("محطة اسمها منوشة"));
      if (mahattaExisting) mahattaExisting.code = mahattaCode;
      else state.projects.unshift({ title: "محطة اسمها منوشة 🚉❤️", code: mahattaCode, date: "21 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-21T16:00:00") && !state.settings.happy20261221) {
      state.inbox.push({ text: "يا محطة عمري الحلوة يا منوشة 🚉❤️✨\nالنهاردة خلص أول امتحان عندي، وطول ما أنا قاعد في اللجنة كانت دعوتك معايا ووشك في بالي، فحسيت إني مش لوحدي ولا لحظة 🥹🤲💗\nعارفة؟ كل تعب بيهون لما أفتكر إن آخر اليوم في رسالة هتوصلك ومشروع هيتفتح باسمك، كأن فرحتك هي المكافأة اللي مستنياني بعد كل يوم صعب 🎁🌸😍\nانتِ مش بس حبيبتي، انتِ الطريق اللي بمشيه وأنا مطمن، والمكان اللي برجع له مهما الدنيا لفت بيا 🧭❤️🫂\nربنا يخليكي ليا يا قمري، ويكتب لنا محطات كتير جاية مليانة فرح ونجاح وحلال يجمعنا قريب يا رب 💍🤲✨\nبحبك يا منوشة، في أول الرحلة وفي نصها ولحد آخر العمر 🚉❤️♾️\nمتنساش تصلي على النبي ﷺ 🤲\nربنا يفرح قلبك ويحقق لك كل اللي بتتمنيه يا أغلى محطة في عمري 🌚💕", date: "21 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261221 = true;
    }

    if (new Date() >= new Date("2026-12-22T16:00:00")) {
      const qalbiCode = await (await fetch("qalbi.html?v=" + Date.now())).text();
      const qalbiExisting = state.projects.find(p => p.title.includes("لو قلبي بيتكلم"));
      if (qalbiExisting) qalbiExisting.code = qalbiCode;
      else state.projects.unshift({ title: "لو قلبي بيتكلم 💗🌚", code: qalbiCode, date: "22 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-22T16:00:00") && !state.settings.happy20261222) {
      state.inbox.push({ text: "يا منوشة يا أجمل نعمة ربنا رزقني بيها 💗🌚✨ لو قلبي بيتكلم كان قال اسمك في كل نبضة، وكان حكى للدنيا كلها قد إيه بحبك 🥹❤️‍🔥 انتِ مش بس حبيبتي، انتِ راحتي وأماني وسندي، والبنت اللي بقيت أدعي لها قبل ما أدعي لنفسي 🤲🌸 أنا امبارح كنت في الامتحان وقلبي مطمن عشان عارف إن ملاكي الصغير بيدعي لي، وإن فرحتك هي أحلى مكافأة بعد كل تعب 🎓💌 أوعدك يا قمري إن قلبي ما يعرفش غيرك، وإن عمري الجاي كله ليكي، لحد ما ربنا يجمعنا في الحلال ونعيش العمر كله سوا 💍🏡❤️ ربنا يخليكي ليا ويفرح قلبك زي ما وجودك مفرّح قلبي كل يوم، بحبك أوي أوي يا ملاكي الصغير 🌚😘💕", date: "22 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261222 = true;
    }

    if (new Date() >= new Date("2026-12-23T16:00:00")) {
      const makanyCode = await (await fetch("makany.html?v=" + Date.now())).text();
      const makanyExisting = state.projects.find(p => p.title.includes("مكاني الصح"));
      if (makanyExisting) makanyExisting.code = makanyCode;
      else state.projects.unshift({ title: "مكاني الصح 📍❤️", code: makanyCode, date: "23 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-23T16:00:00") && !state.settings.happy20261223) {
      state.inbox.push({ text: "يا مكاني الصح في الدنيا كلها يا منوشة 📍❤️🌚✨\nعارفة؟ أنا كل ما بسمع الأغنية دي بحس إنها بتتكلم عني أنا وانتِ بالحرف 🥹🎵 كأني كنت تايه في أماكن كتير وقلبي مش مرتاح، لحد ما وصلت ليكي فعرفت إن الراحة ليها اسم ووش وضحكة، واسمها منوشة 💗🌸\nانتِ مش بس حبيبتي، انتِ المكان اللي برجع له مهما الدنيا لفت بيا 🧭🤍 صوتك بيهديني، وضحكتك بتفرحني، وكلامك بيطمني، ودعوتك بتقويني، ووجودك في حياتي مخلي كل تعب ليه معنى وكل حلم ليه سبب 🎓✨\nأنا مش عاوز من الدنيا غير إني أفضل جنبك، أفرح لفرحك وأشيل عنك زعلك وأحقق معاكي كل اللي بنحلم بيه خطوة خطوة 💪❤️‍🔥 وكل يوم بيعدي عليّا وأنا بحبك أكتر من اليوم اللي قبله، كأن قلبي لسه بيكتشفك من أول وجديد 😍🌙\nربنا يخليكي ليا يا ملاكي الصغير ويحفظك من كل شر ويفرح قلبك على قد ما وجودك مفرّح قلبي 🤲🌹 ويجمعنا في الحلال قريب، عشان مكاني الصح ما يبقاش بس في قلبي، يبقى بيتنا وحياتنا وعمرنا كله سوا 🏡💍❤️\nبحبك أوي أوي يا منوشة، النهاردة وبكره وكل يوم لحد آخر العمر 📍💗♾️\nمتنسيش تصلي على النبي ﷺ 🤲✨", date: "23 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261223 = true;
    }

    if (new Date() >= new Date("2026-12-24T16:00:00")) {
      const omrCode = await (await fetch("omr.html?v=" + Date.now())).text();
      const omrExisting = state.projects.find(p => p.title.includes("لو العمر بيتعاد"));
      if (omrExisting) omrExisting.code = omrCode;
      else state.projects.unshift({ title: "لو العمر بيتعاد 💗🌚", code: omrCode, date: "24 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-24T16:00:00") && !state.settings.happy20261224) {
      state.inbox.push({ text: "يا اختيار قلبي اللي ما بيندمش عليه أبدًا يا منوشة 🌚💗✨\nعارفة لو العمر بيتعاد من الأول هعمل إيه؟ همشي نفس الطريق بتعبُه كله من غير ما أغيّر لحظة واحدة، بس عشان أوصل لك في آخره 🥹❤️ انتِ مش صدفة حلوة عدت في حياتي، انتِ القرار اللي قلبي بياخده كل يوم وهو مبسوط، في الصبح وانتِ أول دعوة، وفي التعب وانتِ السند، وفي آخر الليل وانتِ الطمأنينة اللي بنام عليها 🤲🌸\nالنهاردة كان عندي امتحان، بس كل ما كنت بفتكر إن ملاكي الصغير بيدعي لي كنت بحس إن قلبي بيهدى وبيكمل وهو واثق 🎓💪 بوعدك يا قمري أفضل أختارك في الفرح وفي الزعل وفي أصعب الأيام قبل أسهلها، لأنك مش مرحلة في عمري، انتِ العمر كله اللي جاي 💍♾️\nربنا يحفظك ليا ويفرح قلبك ويجمعنا في الحلال قريب، بحبك أوي أوي يا منوشة 🌚😘💕\nمتنسيش تصلي على النبي ﷺ 🤲✨", date: "24 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261224 = true;
    }

    if (new Date() >= new Date("2026-12-25T16:00:00")) {
      const hekayaCode = await (await fetch("hekaya.html?v=" + Date.now())).text();
      const hekayaExisting = state.projects.find(p => p.title.includes("حكاية تبدأ بيكي"));
      if (hekayaExisting) hekayaExisting.code = hekayaCode;
      else state.projects.unshift({ title: "حكاية تبدأ بيكي 💌🌚", code: hekayaCode, date: "25 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-25T16:00:00") && !state.settings.happy20261225) {
      state.inbox.push({ text: "يا منوشة يا أجمل حكاية بدأت في حياتي 📖💗🌚✨ عارفة؟ أنا كل يوم بصحى وأنا حاسس إن وجودك في أيامي مش حاجة عادية، ده رزق كبير وفرحة ربنا بعتهالي في وقتها 🥹🤲❤️ ضحكتك بتغيّر مودي، وكلامك بيطمن قلبي، ودعوتك بتقويني وأنا ماشي في تعب الامتحانات والحياة 🎓💪🌸 أنا مش عاوز حكايتنا تبقى كلام حلو وخلاص، أنا عاوزها عمر كامل نبنيه سوا خطوة خطوة، في الفرح وفي التعب، في النجاح وفي أصعب الأيام، لحد ما ربنا يجمعنا في الحلال ونعيش كل اللي بنحلم بيه تحت سقف واحد 🏡💍🤍 ربنا يحفظك ليا يا ملاكي الصغير، ويفرح قلبك، ويبعد عنك كل زعل، ويخليني دايمًا سبب في ضحكتك 🌹😍✨ بحبك أوي أوي يا منوشة، النهاردة وبكره وكل يوم لحد آخر الحكاية ♾️💌🌚❤️ متنسيش تصلي على النبي ﷺ 🤲✨", date: "25 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261225 = true;
    }


    if (new Date() >= new Date("2026-12-26T16:00:00")) {
      const amanCode = await (await fetch("aman.html?v=" + Date.now())).text();
      const amanExisting = state.projects.find(p => p.title.includes("أمان قلبي"));
      if (amanExisting) amanExisting.code = amanCode;
      else state.projects.unshift({ title: "أمان قلبي 🫂", code: amanCode, date: "26 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-26T16:00:00") && !state.settings.happy20261226) {
      state.inbox.push({ text: "يا منوشة يا أمان قلبي وروحي 🫂🌚❤️ كلامك امبارح فضل صاحي جوايا طول الليل، لما قلتيلي إني الراجل اللي بتتمنيه من وانتي صغيرة وإنك لقيتي أمانك عندي 🥹💗 عارفة؟ أنا من يومها وأنا حاسس بمسؤولية حلوة، إني أفضل دايمًا المكان اللي ترتاحي فيه، والسند اللي ما يميلش، والقلب اللي يختارك كل يوم من غير تردد 🫶✨ أنا مش عاوز من الدنيا غير ضحكتك تفضل منورة، وقلبك يفضل مطمن، وربنا يجمعنا في الحلال ونكبر ونعجز سوا وإيدينا في إيدين بعض زي ما حلمتي 🏡💍🤍 ربنا يحفظك ليا يا ملاكي الصغير، ويبعد عنك كل زعل وكل وجع، ويكتبلك أيام حلوة شبه قلبك النقي 🌸🤲 بحبك أوي أوي يا منة، النهاردة وبكره ولحد آخر العمر ♾️💌🫂 متنسيش تصلي على النبي ﷺ 🤲✨", date: "26 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261226 = true;
    }


    if (new Date() >= new Date("2026-12-26T00:00:00")) {
      const haqqakCode = await (await fetch("haqqak.html?v=" + Date.now())).text();
      const haqqakExisting = state.projects.find(p => p.title.includes("حقك عليا يا ملاكي"));
      if (haqqakExisting) haqqakExisting.code = haqqakCode;
      else state.projects.unshift({ title: "حقك عليا يا ملاكي 🥺💗", code: haqqakCode, date: "26 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-26T00:00:00") && !state.settings.happyHaqqak20261226) {
      state.inbox.push({ text: "يا منوشة أنا آسف من قلبي 🥺💗🌚 والله العظيم ما كان قصدي أقلل منك ولا أزعلك، انتي أغلى حد عندي وعقلك وقلبك عندي بالدنيا كلها ❤️✨ أنا غلطت في اختيار كلامي وحقك عليا، وما تستاهليش مني غير الحنية والاحترام والدلع يا ملاكي الصغير 🫂🌸 سامحيني يا قمري، زعلك بيوجع قلبي أوي، وأنا عمري ما أرضى أشوفك زعلانة بسببي 🥹🤍 عملت لك مشروع مخصوص عشان أقولك قد إيه بحبك وقد إيه انتي فوق راسي 👑💞 بحبك أوي أوي يا منوشة، النهاردة وبكره وكل العمر ♾️💌 متنسيش تصلي على النبي ﷺ 🤲✨", date: "26 / 12 / 2026" });
      state.settings.happyHaqqak20261226 = true;
    }


    if (new Date() >= new Date("2026-12-27T11:11:00")) {
      const kanzCode = await (await fetch("kanz.html?v=" + Date.now())).text();
      const kanzExisting = state.projects.find(p => p.title.includes("كنز قلبي"));
      if (kanzExisting) kanzExisting.code = kanzCode;
      else state.projects.unshift({ title: "كنز قلبي 🗺️💎", code: kanzCode, date: "27 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-27T11:11:00") && !state.settings.happy20261227) {
      state.inbox.push({ text: "يا كنز قلبي اللي لقيته بعد تعب الطريق كله يا منوشة 🗺️💎🌚❤️ عارفة؟ أنا كل يوم بكتشف إن وجودك في حياتي مش حاجة عادية، ده أغلى رزق ربنا كتبهولي 🥹🤲 ضحكتك بتفتح لي باب فرحة، وكلامك بيطمن قلبي، ودعوتك بتقويني وأنا ماشي في امتحاناتي وتعب أيامي 🎓💪💗 أنا مش عاوز من الدنيا كنوز ولا حاجة، أنا عاوزك انتي، عاوز أفضل أختارك كل يوم وأحافظ على قلبك وأكون سندك اللي ما يميلش 🫂🤍 وبحلم باليوم اللي ربنا يجمعنا فيه في الحلال، ونبني بيتنا الصغير الدافي ونكبر ونعجز سوا وإيدينا في إيدين بعض 🏡💍✨ ربنا يحفظك ليا يا ملاكي الصغير، ويفرح قلبك، ويبعد عنك كل زعل، ويخليني دايمًا سبب في ضحكتك 🌸😍 بحبك أوي أوي يا منوشة، النهاردة وبكره وكل يوم لحد آخر العمر ♾️💌💎 متنسيش تصلي على النبي ﷺ 🤲✨", date: "27 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261227 = true;
    }

    if (new Date() >= new Date("2026-12-28T16:00:00")) {
      const mawjaCode = await (await fetch("mawja.html?v=" + Date.now())).text();
      const mawjaExisting = state.projects.find(p => p.title.includes("موجة على شط قلبك"));
      if (mawjaExisting) mawjaExisting.code = mawjaCode;
      else state.projects.unshift({ title: "موجة على شط قلبك 🌊💗", code: mawjaCode, date: "28 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-28T16:00:00") && !(state.inbox || []).some(m => (m.text || "").startsWith("يا صباح الموج"))) {
      state.inbox.push({ text: "يا صباح الموج اللي بيجيب الفرحة على شط قلبي 🌊💗🌚✨ يا منوشة يا أجمل صدفة كتبها ربنا في عمري 🥹💌 النهارده أنا في امتحاني يا قمري 📚🤲 بس قلبي سايبلك الرسالة دي توصلك في معادها، عشان تعرفي إنك أول فكرة في يومي وآخر دعوة قبل ما أنام 🌙💞 أنا جهزتها من امبارح مخصوص، لأن وعدي ليكي ما يعرفش امتحانات ولا ظروف، وعدي ليكي يعرف بس إنه يوصلك كل يوم الساعة أربعة 🕓❤️ ادعيلي يا ملاكي الصغير دعوة من قلبك الحلو 🤲🌸 دعوتك بتطمني وبتقويني وبتخليني أحس إن ربنا معايا وإنك جنبي حتى لو بينا مسافة 🫂💗 انتي مش بس البنت اللي بحبها، انتي الشط اللي برجعله مهما موج الدنيا عليّ عليا 🌊🤍 وانتي الضحكة اللي بتصلح تعبي، والحنية اللي بتهدي خوفي، والنور اللي بيخلي أيامي ليها معنى ✨😍 ربنا يحفظك ليا من كل شر يا منوشة 🤲💗 ويبعد عنك الزعل والدموع، ويكتبلك سعادة كبيرة شبه نقاء قلبك، ويجعلني دايمًا سبب في فرحتك مش في وجعك أبدًا 🌹🥹 ويا رب يجمعنا في الحلال قريب، في بيت صغير دافي مليان ضحكتك وحكاياتنا 🏡💍 ونفتكر أيام الامتحانات والمشاريع والرسايل دي ونضحك ونقول الحمد لله إن الصبر كان آخره انتي 🤍♾️ بحبك يا موجة قلبي وشط عمري كله 🌊💌 بحبك النهارده وبكره وكل يوم ربنا يكتبهولي، لحد ما نكبر ونعجز سوا وإيدك ما تسيبش إيدي أبدًا 🌚♾️❤️ استنيني بعد الامتحان يا قمري، هرجعلك وأحكيلك كل حاجة، لأن يومي ما بيكملش غير بيكي يا ملاكي الصغير 🫶🌸💗", date: "28 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261228 = true;
    }


    if (new Date() >= new Date("2026-12-29T16:00:00")) {
      const sanaCode = await (await fetch("sana.html?v=" + Date.now())).text();
      const sanaExisting = state.projects.find(p => p.title.includes("سنة بتخلص وانتِ البداية"));
      if (sanaExisting) sanaExisting.code = sanaCode;
      else state.projects.unshift({ title: "سنة بتخلص وانتِ البداية 🎆💗", code: sanaCode, date: "29 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-29T16:00:00") && !(state.inbox || []).some(m => (m.text || "").startsWith("يا منوشة يا أجمل ما حصل في السنة"))) {
      state.inbox.push({ text: "يا منوشة يا أجمل ما حصل في السنة دي كلها 🎆💗✨ الناس بتودع السنة وبتستنى اللي بعدها، وأنا بودعها وأنا شاكر ربنا عليها عشان كانت سنة عرفتك فيها أكتر وقربت منك أكتر 🥹❤️ امتحان امبارح خلص على خير، وصحيت النهارده وأول حاجة جت في بالي انتي، دعوتك اللي سندتني وضحكتك اللي هونت عليا تعب المذاكرة واللجان 📚🤲 فاضل أيام والسنة الجديدة تبدأ، وأمنيتي فيها واحدة بس: تفضلي جنبي، تفضلي اختياري كل يوم، وتفضلي أول دعوة في صلاتي وآخر فكرة قبل ما أنام 🌙🌸 والعدّاد اللي فوق بيقرب من أول السنة، وقلبي بيقرب معاه من مفاجأة مجهزها ليكي بحب، استنيها يا قمري وما تستعجليش عليا 🎁🌚 ربنا يحفظك ليا ويكتبلك سنة جاية كلها فرح وضحك وطمأنينة، ويجمعنا في الحلال قريب تحت سقف واحد 💍🏡 بحبك أوي أوي يا ملاكي الصغير، سنة بتخلص وانتِ البداية وكل البدايات 🌚😘💕", date: "29 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261229 = true;
    }


    if (new Date() >= new Date("2026-12-30T16:00:00")) {
      const bakhtCode = await (await fetch("bakht.html?v=" + Date.now())).text();
      const bakhtExisting = state.projects.find(p => p.title.includes("يا بخت عمري بيكي"));
      if (bakhtExisting) bakhtExisting.code = bakhtCode;
      else state.projects.unshift({ title: "يا بخت عمري بيكي 💗", code: bakhtCode, date: "30 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-30T16:00:00") && !(state.inbox || []).some(m => (m.text || "").startsWith("يا منوشة يا بخت عمري كله بيكي"))) {
      state.inbox.push({ text: "يا منوشة يا بخت عمري كله بيكي 🌚💗✨ قريت كلامك امبارح وقلبي ما عرفش يرد بكلمة واحدة، فعملتلك مشروع النهاردة رد عليكي سلايد سلايد 🥹❤️ انتِ قولتي يا بخت قلبي بيك، وأنا بقولك يا بخت أيامي إن ضحكتك فيها، ويا بخت بكره إنه هيبدأ وانتِ أول دعوة فيه 🤲🌸 بكره امتحاني والمذاكرة واخدة وقتي، بس انتِ واخدة قلبي كله، ودعوتك هي السند اللي بيهون عليا تعب الليالي دي 📚💪 فاضل يوم والسنة الجديدة تبدأ، وأمنيتي فيها ما اتغيرتش: تفضلي جنبي، تفضلي اختياري الثابت، وتفضلي النعمة اللي بحمد ربنا عليها كل يوم 🫂🔐 استني مفاجأة أول السنة يا قمري، العدّاد بيقرب وقلبي بيجهزلك حاجة تليق بيكي 🎁🎆 ربنا يحفظك ليا ويفرح قلبك ويجمعنا في الحلال قريب تحت سقف واحد 💍🏡 بحبك أوي أوي يا ملاكي الصغير، يا بخت عمري بيكي 🌚😘💕", date: "30 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261230 = true;
    }



    if (new Date() >= new Date("2026-12-30T22:14:00")) {
      const hugCode = await (await fetch("hug.html?v=" + Date.now())).text();
      const hugExisting = state.projects.find(p => p.title.includes("تعالي في حضني يا ملاكي"));
      if (hugExisting) hugExisting.code = hugCode;
      else state.projects.unshift({ title: "تعالي في حضني يا ملاكي 🫂💗", code: hugCode, date: "30 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-31T16:00:00")) {
      const khatmCode = await (await fetch("khatm.html?v=" + Date.now())).text();
      const khatmExisting = state.projects.find(p => p.title.includes("بختم السنة بيكي"));
      if (khatmExisting) khatmExisting.code = khatmCode;
      else state.projects.unshift({ title: "بختم السنة بيكي 🎆💗", code: khatmCode, date: "31 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-31T16:00:00") && !(state.inbox || []).some(m => (m.text || "").startsWith("يا منوشة يا ختام السنة"))) {
      state.inbox.push({ text: "يا منوشة يا ختام السنة وأجمل بداية ليها 🎆🌚💗 النهاردة آخر يوم في السنة، والناس بتودعها وبتستنى اللي جاية، وأنا بودعها وأنا شاكر ربنا عليها عشان كانت سنة ضحكتك فيها ودعوتك سندتني في تعب الامتحانات والسهر 📚🤲 بختم السنة بيكي يا ملاكي الصغير، وببدأ اللي جاية بيكي بردو، لأنك أول دعوة في صلاتي وآخر فكرة قبل ما أنام وأجمل ما حصل في عمري كله 🥹❤️ العدّاد بيقرب من أول السنة وقلبي بيقرب معاه من مفاجأة مجهزها ليكي بحب، استنيها يا قمري وما تستعجليش عليا 🎁🎇 ربنا يحفظك ليا ويكتبلك سنة جاية كلها فرح وضحك وطمأنينة، ويجمعنا في الحلال قريب تحت سقف واحد 💍🏡 بحبك أوي أوي يا منوشة، بختم السنة بيكي وكل سنة وانتِ عمري 🌚😘💕", date: "31 / 12 / 2026 - 4:00 عصرًا" });
      state.settings.happy20261231 = true;
    }

    if (new Date() >= new Date("2027-01-01T16:00:00")) {
      const awalCode = await (await fetch("awal.html?v=" + Date.now())).text();
      const awalExisting = state.projects.find(p => p.title.includes("أول يوم في السنة بيكي"));
      if (awalExisting) awalExisting.code = awalCode;
      else state.projects.unshift({ title: "أول يوم في السنة بيكي 🌚💗", code: awalCode, date: "1 / 1 / 2027" });
    }
    if (new Date() >= new Date("2027-01-02T16:00:00")) {
      const madaCode = await (await fetch("mada.html?v=" + Date.now())).text();
      const madaExisting = state.projects.find(p => p.title.includes("خلصتي أول مادة يا ملاكي"));
      if (madaExisting) madaExisting.code = madaCode;
      else state.projects.unshift({ title: "خلصتي أول مادة يا ملاكي 📚💗", code: madaCode, date: "2 / 1 / 2027" });
    }
    if (new Date() >= new Date("2027-01-02T19:57:00")) {
      const ganbekCode = await (await fetch("ganbek.html?v=" + Date.now())).text();
      const ganbekExisting = state.projects.find(p => p.title.includes("أنا جنبك يا ملاكي"));
      if (ganbekExisting) ganbekExisting.code = ganbekCode;
      else state.projects.unshift({ title: "أنا جنبك يا ملاكي 🫂💗", code: ganbekCode, date: "2 / 1 / 2027" });
    }

    if (new Date() >= new Date("2026-12-21T00:00:00")) {
      const sorryCode = await (await fetch("sorry.html?v=" + Date.now())).text();
      const sorryExisting = state.projects.find(p => p.title.includes("متزعليش مني"));
      if (sorryExisting) sorryExisting.code = sorryCode;
      else state.projects.unshift({ title: "متزعليش مني يا ملاكي 🥺💗", code: sorryCode, date: "21 / 12 / 2026" });
    }
    if (new Date() >= new Date("2026-12-21T00:00:00") && !state.settings.happySorry20261221) {
      state.inbox.push({ text: "يا ملاكي الصغير 🥺💗🌚✨\nأنا عارف إنك زعلانة مني أوي، وحقك عليّا من قلبي قبل أي كلام 🙏🤍 زعلك مش بسيط عندي، ده أتقل حاجة على قلبي، وآخر حاجة في الدنيا أتمناها إني أكون سبب ضيقك أو دمعة في عينيكي 🥹🌸\nانتِ ما تستاهليش غير الضحكة والفرحة والدلع، لأنك أجمل نعمة ربنا رزقني بيها، وفرحة عمري وراحة قلبي وأماني كله 💕✨ أنا آسف على كل لحظة ضايقتك، ووعد مني أخلي بالي من قلبك أكتر، وأسمعك وأحتويكي، لأن رضاكي عندي أهم من أي حاجة تانية 💎❤️\nاضحكي بقى يا قمري 🌚😍 ضحكة واحدة منك تنهي الزعل كله وترجع لقلبي روحه. بحبك أوي أوي يا منوشة، النهاردة وبكره وكل العمر، وربنا يخليكي ليا ويفرح قلبك ويجمعنا في الحلال قريب 🤲💍🏡❤️\nمتنسيش تصلي على النبي ﷺ 🤲✨", date: "21 / 12 / 2026" });
      state.settings.happySorry20261221 = true;
    }

    if (new Date() >= new Date("2026-12-21T00:00:00")) {
      const laughCode = await (await fetch("laugh.html?v=" + Date.now())).text();
      const laughExisting = state.projects.find(p => p.title.includes("ضحكتك عندي بالدنيا"));
      if (laughExisting) laughExisting.code = laughCode;
      else state.projects.unshift({ title: "ضحكتك عندي بالدنيا 😍🌸", code: laughCode, date: "21 / 12 / 2026" });
    }

    const dateKey = d => { const m = String(d||"").match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/); return m ? (+m[3])*10000 + (+m[2])*100 + (+m[1]) : 0; };
    state.projects.sort((a,b) => dateKey(b.date) - dateKey(a.date));
    renderMessages();
    save();
    $("statMessages").textContent = state.inbox.length;
    $("statProjects").textContent = state.projects.length;
  } catch (e) {}
  $("projectsList").innerHTML = state.projects.map((p, i) =>
    `<div class="card"><h3>${esc(p.title)}</h3>
     <div class="row"><button class="btn gold" onclick="fullscreenProject(${i})">افتحي يا قمري 🌚❤️</button>
     </div>
     <iframe id="projectFrame${i}" class="preview hidden" sandbox="allow-scripts" allow="autoplay; fullscreen" title="${esc(p.title)}"></iframe></div>`).join("");
}
let projectAudio = null;
let projectAudioIndex = -1;
window.fullscreenProject = i => {
  openProject(i);
  const frame = $("projectFrame" + i);
  if (frame.requestFullscreen) frame.requestFullscreen();
  try {
    // One song only: re-tapping the same project must not create/restart audio.
    if (projectAudio && projectAudioIndex === i) {
      if (projectAudio.paused) projectAudio.play().catch(() => {});
      return;
    }
    if (projectAudio) { projectAudio.pause(); projectAudio = null; projectAudioIndex = -1; }
    const m = state.projects[i].code.match(/data:audio\/[^"']+/);
    if (m) { projectAudio = new Audio(m[0]); projectAudio.loop = true; projectAudioIndex = i; projectAudio.play().catch(() => {}); }
  } catch (e) {}
};
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && projectAudio) { projectAudio.pause(); projectAudio = null; projectAudioIndex = -1; }
});
window.openProject = i => {
  const frame = $("projectFrame" + i);
  frame.srcdoc = state.projects[i].code;
  frame.classList.remove("hidden");
};
window.deleteProject = i => { state.projects.splice(i, 1); save(); renderAll(); };

function renderChat() {
  if (!state.chat || !state.chat.length) return;
  $("chatBox").innerHTML = state.chat.map(m => `<div class="chat-msg ${m.role}">${esc(m.text)}</div>`).join("");
  $("chatBox").scrollTop = $("chatBox").scrollHeight;
}
function inboxTime(m) {
  const d = String((m && m.date) || "").replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[\u200e\u200f\u061c]/g, "");
  const dm = d.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/);
  if (!dm) { const t = Date.parse(d); return isNaN(t) ? 0 : t; }
  const tm = d.match(/(\d+)\s*:\s*(\d+)/);
  let hh = tm ? +tm[1] : 23, mm = tm ? +tm[2] : 59;
  if (/مساء|عصر|\sم(\s|$)/.test(d) && hh < 12) hh += 12;
  if (/صباح|\sص(\s|$)/.test(d) && hh === 12) hh = 0;
  const ymd = +dm[1] > 31 ? [+dm[1], +dm[2], +dm[3]] : [+dm[3], +dm[2], +dm[1]]; return new Date(ymd[0], ymd[1] - 1, ymd[2], hh, mm).getTime();
}
function renderInbox() {
  (state.inbox || []).forEach(m => { const t = inboxTime(m); if (t > 0) { m.ts = t; const dt = new Date(t); const hh12 = dt.getHours() % 12 || 12; m.date = `${dt.getDate()} / ${dt.getMonth() + 1} / ${dt.getFullYear()} - ${hh12}:${String(dt.getMinutes()).padStart(2, "0")} ${dt.getHours() >= 12 ? "مساءً" : "صباحًا"}`; } });
  const entries = (state.inbox || []).map((m, i) => ({ m, i }));
  entries.sort((a, b) => (((b.m.ts || inboxTime(b.m))) - ((a.m.ts || inboxTime(a.m)))) || (b.i - a.i));
  $("inboxList").innerHTML = entries.map(({ m, i }) =>
    `<div class="envelope" onclick="toggleInbox(${i})"><div class="envelope-icon">💌</div><strong>رسالة من الباشمهندس</strong><small>دوسي عشان تفتحيها 💗</small><div class="status">${esc(String(m.date || "").replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)))}</div>
     <div class="envelope-body hidden" id="inbox${i}">${esc(m.text)}<br><button class="small-btn" onclick="event.stopPropagation();deleteInbox(${i})">مسح</button></div></div>`).join("") || "<p>لسه مفيش رسائل.</p>";
}
window.toggleInbox = i => $("inbox" + i).classList.toggle("hidden");
window.deleteInbox = i => { state.inbox.splice(i, 1); save(); renderAll(); };
window.deleteMessage = i => { state.messages.splice(i, 1); save(); renderAll(); };
function renderMessages() {
  renderInbox();
}

document.querySelectorAll("[data-go]").forEach(card => {
  card.onclick = () => document.querySelector(`[data-section="${card.dataset.go}"]`).click();
});
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    $("section-" + btn.dataset.section).classList.add("active");
    if (btn.dataset.section === "assistant") renderChat();
  };
});

$("lockDoneBtn").onclick = markWirdDone;
$("wirdDoneBtn").onclick = () => { markWirdDone(); };
let musicCtx = null, musicTimer = null;
window.toggleMusic = (btn) => {
  if (musicCtx) {
    clearInterval(musicTimer); musicCtx.close(); musicCtx = null;
    if (btn) btn.textContent = "🎵 ميوزك هادية"; return;
  }
  musicCtx = new (window.AudioContext || window.webkitAudioContext)();
  const chords = [[261.63,329.63,392],[220,261.63,329.63],[174.61,220,261.63],[196,246.94,293.66]];
  let step = 0;
  const playChord = () => {
    const chord = chords[step++ % chords.length];
    chord.forEach((freq, i) => {
      const osc = musicCtx.createOscillator(), gain = musicCtx.createGain();
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, musicCtx.currentTime + i * 0.35);
      gain.gain.linearRampToValueAtTime(0.06, musicCtx.currentTime + i * 0.35 + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, musicCtx.currentTime + 4.5);
      osc.connect(gain).connect(musicCtx.destination);
      osc.start(musicCtx.currentTime + i * 0.35); osc.stop(musicCtx.currentTime + 4.6);
    });
  };
  playChord(); musicTimer = setInterval(playChord, 4200);
  if (btn) btn.textContent = "⏹️ وقفي الميوزك";
};
$("logoutBtn").onclick = async () => {
  sessionStorage.removeItem("monoshaLoggedIn");
  try { cloudDb(); await firebase.auth().signOut(); } catch (e) {}
  location.reload();
};

$("addTaskBtn").onclick = () => {
  const text = $("taskInput").value.trim();
  if (!text) return;
  state.tasks.push({ text, done: false });
  $("taskInput").value = "";
  save(); renderTasks();
};

function handleMaterialFile(file) {
  if (!file) return;
  if (!$("materialTitle").value) $("materialTitle").value = file.name.replace(/\.[^.]+$/, "") || "صورة من الكاميرا";
  if (file.type.startsWith("image/")) {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale; canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      pendingImage = canvas.toDataURL("image/jpeg", 0.72);
      $("materialText").value = $("materialText").value || "صورة مرفقة 📷";
      alert("الصورة جاهزة، دوسي حفظ المادة 📷");
    };
    img.src = URL.createObjectURL(file);
  } else if (/\.pdf$/i.test(file.name)) {
    pendingFileName = file.name;
    $("materialText").value = "جاري قراءة ملف PDF... ⏳";
    file.arrayBuffer().then(async buf => {
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        let text = "";
        for (let p = 1; p <= Math.min(pdf.numPages, 30); p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          text += content.items.map(i => i.str).join(" ") + "\n";
        }
        $("materialText").value = text.trim() || "الملف ده صور ومفيهوش نص، صوّري الصفحات بالكاميرا أو ابعتيه لمساعد منوشة.";
        alert("اتقرأ الملف ✅ دوسي لخصي واحفظي");
      } catch (e) {
        $("materialText").value = "ملف PDF مرفق: " + file.name;
        alert("معرفتش أقرأ الملف، ابعتيه لمساعد منوشة يلخصهولك 🤖");
      }
    });
  } else if (/\.(txt|md)$/i.test(file.name)) {
    file.text().then(t => $("materialText").value = t);
  } else {
    pendingFileName = file.name;
    $("materialText").value = "ملف مرفق: " + file.name;
    alert("الملف جاهز: " + file.name + "، دوسي حفظ المادة 📎");
  }
}
let pendingImage = "";
let pendingFileName = "";
$("materialFile").onchange = e => handleMaterialFile(e.target.files[0]);
document.querySelectorAll(".materialFileInput").forEach(input => input.onchange = e => handleMaterialFile(e.target.files[0]));
$("cameraFile").onchange = e => handleMaterialFile(e.target.files[0]);

$("summarizeBtn").onclick = () => {
  const title = $("materialTitle").value.trim() || "مادة بدون اسم";
  const text = $("materialText").value.trim();
  if (!text) { alert("حطي نص المادة الأول."); return; }
  state.materials.unshift({ title, text, summary: summarize(text), image: pendingImage, fileName: pendingFileName, date: todayKey() }); pendingImage = ""; pendingFileName = "";
  $("materialTitle").value = ""; $("materialText").value = "";
  save(); renderAll();
};




$("saveMessageBtn").onclick = async () => {
  const text = $("messageText").value.trim();
  if (!text) return;
  state.messages.push({ text, date: (()=>{const n=new Date();const h=n.getHours()%12||12;return `${n.getDate()} / ${n.getMonth()+1} / ${n.getFullYear()} - ${h}:${String(n.getMinutes()).padStart(2,"0")} ${n.getHours()>=12?"مساءً":"صباحًا"}`;})() });
  save(); renderAll();
  $("messageText").value = "";
  if (window.FIREBASE_CONFIG && window.firebase) {
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      await firebase.firestore().collection("messages").add({
        text,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        read: false
      });
      fetch("https://monosha-ai.wahid789321.workers.dev/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => {});
      $("messageStatus").textContent = "وصلت رسالتك ✓";
      return;
    } catch (e) {
      $("messageStatus").textContent = "اتحفظت الرسالة، بس الإرسال الأونلاين ما كملش. جربي تاني.";
      return;
    }
  }
  const wa = (state.settings.whatsapp || "").replace(/\D/g, "");
  const email = state.settings.email || "";
  if (wa) {
    $("messageStatus").textContent = "اتحفظت الرسالة، وهيتفتح واتساب عشان توصلي على طول ✓";
    window.open("https://wa.me/" + wa + "?text=" + encodeURIComponent(text), "_blank");
  } else if (email) {
    $("messageStatus").textContent = "اتحفظت الرسالة، وهيتفتح الإيميل عشان توصلي على طول ✓";
    location.href = "mailto:" + email + "?subject=" + encodeURIComponent("رسالة من نظام منوشة") + "&body=" + encodeURIComponent(text);
  } else {
    $("messageStatus").textContent = "اتحفظت الرسالة في النظام ✓";
  }
};

$("saveSettingsBtn").onclick = () => {
  state.settings.whatsapp = $("settingWhatsapp").value.trim();
  state.settings.email = $("settingEmail").value.trim();
  save();
  $("settingsStatus").textContent = "اتحفظت الإعدادات ✓";
};

$("changePasswordBtn").onclick = async () => {
  const pass = $("newPassword").value.trim();
  if (pass.length < 6) { alert("كلمة المرور لازم تكون 6 على الأقل."); return; }
  try {
    cloudDb();
    await firebase.auth().currentUser.updatePassword(pass);
    $("newPassword").value = "";
    alert("اتغيرت كلمة المرور ✓");
  } catch (e) {
    alert("ما عرفناش نغير كلمة المرور، سجلي خروج وادخلي تاني وجربي.");
  }
};

setupLogin();
if (sessionStorage.getItem("monoshaLoggedIn")) {
  cloudDb();
  firebase.auth().onAuthStateChanged(async user => {
    if (user) { await loadCloud(); showAfterLogin(); }
  });
}

// مساعد منوشة الذكي
function addChatMsg(text, who) {
  const div = document.createElement("div");
  div.className = "chat-msg " + who;
  div.textContent = text;
  $("chatBox").appendChild(div);
  $("chatBox").scrollTop = $("chatBox").scrollHeight;
  return div;
}
let chatAttachment = null;
function fileToBase64(file) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}
async function handleChatFile(file) {
  if (!file) return;
  if (file.type.startsWith("image/")) {
    chatAttachment = { mimeType: "image/jpeg", data: await fileToBase64(file), label: "📷 صورة مرفقة" };
  } else if (file.name.endsWith(".pdf")) {
    chatAttachment = { mimeType: "application/pdf", data: await fileToBase64(file), label: "📄 " + file.name };
  } else {
    chatAttachment = { text: await file.text(), label: "📄 " + file.name };
  }
  $("attachPreview").textContent = chatAttachment.label + " جاهزة للإرسال ✓";
}
$("chatCamera").onchange = e => handleChatFile(e.target.files[0]);
$("chatFile").onchange = e => handleChatFile(e.target.files[0]);
let recorder = null, recordChunks = [];
$("recordBtn").onclick = async () => {
  if (recorder && recorder.state === "recording") { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream);
    recordChunks = [];
    recorder.ondataavailable = e => recordChunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      $("recordBtn").textContent = "🎙️";
      const blob = new Blob(recordChunks, { type: recorder.mimeType || "audio/webm" });
      chatAttachment = { mimeType: blob.type.split(";")[0], data: await fileToBase64(blob), label: "🎙️ ريكورد صوتي", audioUrl: URL.createObjectURL(blob) };
      $("attachPreview").textContent = chatAttachment.label + " جاهز للإرسال ✓";
    };
    recorder.start();
    $("recordBtn").textContent = "⏹️";
    $("attachPreview").textContent = "بن سجل... دوسي ⏹️ لما تخلصي";
  } catch (e) { $("attachPreview").textContent = "المايك مش متاح، اتأكدي من الإذن."; }
};
async function sendChat() {
  let text = $("chatInput").value.trim();
  if (!text && !chatAttachment) return;
  if (!text) text = chatAttachment && chatAttachment.mimeType && chatAttachment.mimeType.startsWith("audio") ? "اسمع الريكورد ورد عليا" : "اشرح اللي في المرفق ده";
  $("chatInput").value = "";
  const userMsg = addChatMsg(text, "user");
  if (chatAttachment && chatAttachment.audioUrl) {
    const audio = document.createElement("audio");
    audio.controls = true; audio.src = chatAttachment.audioUrl;
    audio.style.width = "100%"; audio.style.marginTop = "8px";
    userMsg.appendChild(audio);
  }
  state.chat = state.chat || []; state.chat.push({ role: "user", text }); save();
  if (!window.AI_ENDPOINT) {
    addChatMsg("أنا لسه بجهز وهرتبط قريب إن شاء الله ✨", "bot");
    return;
  }
  const waiting = addChatMsg("بفكر في الرد...", "bot");
  try {
    const res = await fetch(window.AI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text + (chatAttachment && chatAttachment.text ? "\n\n" + chatAttachment.text.slice(0, 8000) : ""), attachment: chatAttachment && chatAttachment.data ? { mimeType: chatAttachment.mimeType, data: chatAttachment.data } : null })
    });
    const data = await res.json();
    waiting.textContent = data.reply || data.answer || data.text || "معلش، ما عرفتش أرد المرة دي. جربي تاني.";
    state.chat.push({ role: "bot", text: waiting.textContent }); state.chat = state.chat.slice(-100); save();
  } catch (e) {
    waiting.textContent = "حصلت مشكلة في الاتصال، جربي تاني كمان شوية.";
  }
  chatAttachment = null; $("attachPreview").textContent = "";
  $("chatBox").scrollTop = $("chatBox").scrollHeight;
}
$("attachToggleBtn").onclick = () => $("attachMenu").classList.toggle("hidden");
$("chatSendBtn").onclick = sendChat;
$("clearChatBtn").onclick = () => { state.chat = []; save(); $("chatBox").innerHTML = '<div class="chat-msg bot">أهلًا منوشة ✨ أنا مساعدك الذكي، اسأليني أي حاجة.</div>'; };
$("chatInput").addEventListener("keydown", e => { if (e.key === "Enter") sendChat(); });

(function(){
  var TARGET=new Date("2027-01-01T00:00:00").getTime();
  function remaining(){return TARGET-Date.now();}
  function openSurprise(){
    if(document.getElementById("newyearOverlay"))return;
    var ov=document.createElement("div");ov.id="newyearOverlay";
    ov.innerHTML='<button id="newyearClose">إغلاق ✕</button><iframe src="newyear-preview.html?v=fix2027" allow="autoplay" title="مفاجأة رأس السنة"></iframe>';
    document.body.appendChild(ov);
    document.getElementById("newyearClose").onclick=function(){ov.remove();};
  }
  function tick(){
    var el=document.getElementById("bigCountdown");if(!el)return;
    var d=remaining();if(d<0)d=0;
    var days=Math.floor(d/864e5),h=Math.floor(d/36e5)%24,m=Math.floor(d/6e4)%60,sec=Math.floor(d/1e3)%60;
    el.innerHTML="<div><b>"+days+"</b>يوم</div><div><b>"+h+"</b>ساعة</div><div><b>"+m+"</b>دقيقة</div><div><b>"+sec+"</b>ثانية</div>";
    var hint=document.getElementById("newyearHint");
    if(hint)hint.textContent=remaining()>0?"❄️ دوسي هنا تعرفي فاضل قد إيه على المفاجأة":"🎆 المفاجأة فتحت، دوسي هنا تدخليها يا ملاكي";
    if(remaining()<=0&&!localStorage.getItem("newyearSurpriseOpened2027")){
      localStorage.setItem("newyearSurpriseOpened2027","1");openSurprise();
    }
  }
  var card=document.getElementById("countdownCard");
  if(card){
    var onTap=function(){
      if(remaining()<=0){openSurprise();return;}
      var d=remaining(),days=Math.floor(d/864e5),h=Math.floor(d/36e5)%24,m=Math.floor(d/6e4)%60,sec=Math.floor(d/1e3)%60;
      var hint=document.getElementById("newyearHint");
      if(hint)hint.textContent="❄️ فاضل "+days+" يوم و"+h+" ساعة و"+m+" دقيقة و"+sec+" ثانية على المفاجأة يا ملاكي 🌚";
    };
    card.addEventListener("click",onTap);
    card.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();onTap();}});
  }
  tick();setInterval(tick,1000);
  // light winter snow, pointer-events none
  var cv=document.createElement("canvas");cv.id="winterSnow";document.body.appendChild(cv);
  var ctx=cv.getContext("2d"),flakes=[];
  function resize(){cv.width=innerWidth;cv.height=innerHeight;}
  resize();addEventListener("resize",resize);
  for(var i=0;i<90;i++)flakes.push({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:1+Math.random()*2.6,s:.35+Math.random()*.9,ph:Math.random()*6.28});
  (function snow(t){
    ctx.clearRect(0,0,cv.width,cv.height);ctx.fillStyle="rgba(255,255,255,.9)";
    for(var j=0;j<flakes.length;j++){var f=flakes[j];f.y+=f.s;f.x+=Math.sin(t/900+f.ph)*.35;
      if(f.y>cv.height+4){f.y=-4;f.x=Math.random()*cv.width;}
      ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,7);ctx.fill();}
    requestAnimationFrame(snow);
  })(0);
})();
