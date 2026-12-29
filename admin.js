const $ = id => document.getElementById(id);
function esc(t){return String(t||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

if (!window.FIREBASE_CONFIG) {
  $("adminError").textContent = "لسه إعدادات Firebase ما اتحطتش، فالرسائل الأونلاين مش مفعلة لسه.";
} else {
  firebase.initializeApp(window.FIREBASE_CONFIG);
  const auth = firebase.auth();
  const db = firebase.firestore();

  $("adminLoginBtn").onclick = async () => {
    $("adminError").textContent = "";
    try {
      await auth.signInWithEmailAndPassword($("adminEmail").value.trim(), $("adminPassword").value);
    } catch (e) {
      $("adminError").textContent = "الدخول ما نفعش، اتأكد من الإيميل وكلمة المرور.";
    }
  };
  $("adminPassword").addEventListener("keydown", e => { if (e.key === "Enter") $("adminLoginBtn").click(); });
  $("adminLogoutBtn").onclick = () => auth.signOut();
  $("refreshBtn").onclick = loadMessages;

  const ADMIN_EMAIL = "ahmedwahid7893@gmail.com";
  auth.onAuthStateChanged(user => {
    if (user && user.email !== ADMIN_EMAIL) {
      $("adminError").textContent = "انت داخل بحساب منوشة، سجل دخول بإيميل الأدمن عشان الرسائل تظهر.";
      auth.signOut();
      return;
    }
    $("adminLogin").classList.toggle("hidden", !!user);
    $("adminApp").classList.toggle("hidden", !user);
    if (user) { loadMessages(); loadProjects(); loadHeroPhoto(); loadGalleryStatus(); }
  });

  async function loadMessages() {
    $("adminStatus").textContent = "بنجيب الرسائل...";
    const items = [];
    const seen = new Set();
    const addItem = item => {
      const key = String(item.text || "").trim();
      if (!key || seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };
    let collectionError = null;
    try {
      let snap;
      try { snap = await db.collection("messages").orderBy("createdAt", "desc").limit(200).get(); }
      catch (e1) { snap = await db.collection("messages").limit(200).get(); }
      snap.forEach(doc => addItem({ id: doc.id, ...doc.data() }));
    } catch (e) { collectionError = e; }
    try {
      const [messagesDoc, mainDoc] = await Promise.all([
        db.collection("users").doc("monoshaMessages").get(),
        db.collection("users").doc("monosha").get()
      ]);
      const saved = [
        ...((messagesDoc.exists && messagesDoc.data().messages) || []),
        ...((mainDoc.exists && mainDoc.data().messages) || [])
      ];
      saved.slice().reverse().forEach(m => addItem({ text: m.text, date: m.date || "", read: true, fallback: true }));
    } catch (e) {}
    items.sort((x,y)=>((y.createdAt&&y.createdAt.seconds)||0)-((x.createdAt&&x.createdAt.seconds)||0));
    if (!items.length && collectionError) {
      $("adminStatus").textContent = "حصلت مشكلة وإحنا بنجيب الرسائل (" + (collectionError.code || collectionError.message || "خطأ") + ") — داخل بإيميل: " + ((auth.currentUser && auth.currentUser.email) || "مش معروف");
      return;
    }
    $("adminStatus").textContent = items.length ? ("عندك " + items.length + " رسالة") : "لسه مفيش رسائل وصلت.";
    const unread = items.filter(m => !m.read).length;
    $("messagesFolderCount").textContent = items.length ? (items.length + " رسالة" + (unread ? " • " + unread + " جديدة 🔴" : "") + " — دوس عشان تفتح") : "لسه مفيش رسائل — دوس عشان تفتح";
    $("adminMessages").innerHTML = items.map(m => {
      const date = m.createdAt && m.createdAt.toDate ? (()=>{const n=m.createdAt.toDate();const h=n.getHours()%12||12;return `${n.getDate()} / ${n.getMonth()+1} / ${n.getFullYear()} - ${h}:${String(n.getMinutes()).padStart(2,"0")} ${n.getHours()>=12?"مساءً":"صباحًا"}`;})() : (m.date || "");
      return `<div class="card ${m.read ? "" : "highlight"}">
        <p>${esc(m.text)}</p>
        <p class="status">${esc(date)} ${m.read ? "• اتقرأت" : "• جديدة"}</p>
        ${m.id ? `<div class="row">
          ${m.read ? "" : `<button class="small-btn" onclick="markRead('${m.id}')">تعليم كمقروءة</button>`}
          <button class="small-btn" onclick="deleteMessage('${m.id}')">حذف</button>
        </div>` : ""}
      </div>`;
    }).join("");
  }
  async function loadProjects() {
    try {
      const doc = await db.collection("users").doc("monosha").get();
      const projects = (doc.exists && doc.data().projects) || [];
      $("adminProjects").innerHTML = projects.map((p,i)=>`<div class="row" style="margin-top:10px"><span>${esc(p.title)}</span><button class="small-btn" onclick="deleteAdminProject(${i})">حذف</button></div>`).join("");
    } catch(e) {}
  }
  window.deleteAdminProject = async i => {
    const ref = db.collection("users").doc("monosha");
    const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
    const projects = data.projects || []; projects.splice(i,1);
    await ref.set({ projects }, { merge: true }); loadProjects();
  };
  $("adminProjectFile").onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    if (!$("adminProjectTitle").value) $("adminProjectTitle").value = file.name.replace(/\.[^.]+$/, "");
    file.text().then(t => $("adminProjectCode").value = t);
  };
  $("adminAddProjectBtn").onclick = async () => {
    const title = $("adminProjectTitle").value.trim() || "مشروع HTML";
    const code = $("adminProjectCode").value.trim();
    if (!code) { $("adminProjectStatus").textContent = "حط الكود الأول."; return; }
    try {
      const ref = db.collection("users").doc("monosha");
      const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
      const projects = data.projects || [];
      projects.unshift({ title, code, date: new Date().toISOString().slice(0,10) });
      await ref.set({ projects }, { merge: true });
      $("adminProjectTitle").value = ""; $("adminProjectCode").value = "";
      $("adminProjectStatus").textContent = "اتضاف المشروع وهيظهر عند منوشة ✓";
      loadProjects();
    } catch(e) { $("adminProjectStatus").textContent = "حصلت مشكلة، جرب تاني."; }
  };
  $("adminSendBtn").onclick = async () => {
    const text = $("adminMessageText").value.trim();
    if (!text) return;
    try {
      const now = new Date();
      const hh12 = now.getHours() % 12 || 12;
      const date = `${now.getDate()} / ${now.getMonth() + 1} / ${now.getFullYear()} - ${hh12}:${String(now.getMinutes()).padStart(2, "0")} ${now.getHours() >= 12 ? "مساءً" : "صباحًا"}`;
      const ref = db.collection("users").doc("monosha");
      const inboxRef = db.collection("users").doc("monoshaInbox");
      const [doc, inboxDoc] = await Promise.all([ref.get(), inboxRef.get()]);
      const data = doc.exists ? doc.data() : {};
      const inbox = data.inbox || [];
      if (!inbox.some(m => m.text === text)) inbox.push({ text, date, ts: Date.now() });
      const cloudInbox = (inboxDoc.exists && inboxDoc.data().inbox) || [];
      if (!cloudInbox.some(m => m.text === text)) cloudInbox.push({ text, date, ts: Date.now() });
      await Promise.all([ref.set({ inbox }, { merge: true }), inboxRef.set({ inbox: cloudInbox }, { merge: true })]);
      $("adminMessageText").value = "";
      $("adminSendStatus").textContent = "وصلت رسالتك لمنوشة ✓";
    } catch(e) { $("adminSendStatus").textContent = "حصلت مشكلة، جرب تاني."; }
  };

  let heroPhotoData = "";
  async function loadHeroPhoto() {
    try {
      const doc = await db.collection("users").doc("monosha").get();
      const src = (doc.exists && doc.data().settings && doc.data().settings.heroPhoto) || "";
      if (src) { const img = $("adminHeroPhotoPreview"); img.src = src; img.style.display = "block"; $("adminHeroPhotoStatus").textContent = "في صورة محطوطة في الواجهة دلوقتي ✓"; }
    } catch(e) {}
  }
  $("adminHeroPhotoFile").onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const max = 700, scale = Math.min(1, max / Math.max(im.width, im.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(im.width * scale); canvas.height = Math.round(im.height * scale);
      canvas.getContext("2d").drawImage(im, 0, 0, canvas.width, canvas.height);
      heroPhotoData = canvas.toDataURL("image/jpeg", 0.82);
      const img = $("adminHeroPhotoPreview"); img.src = heroPhotoData; img.style.display = "block";
      $("adminHeroPhotoStatus").textContent = "الصورة جاهزة، دوس «حط الصورة في الواجهة» ✓";
      URL.revokeObjectURL(url);
    };
    im.src = url;
  };
  $("adminHeroPhotoBtn").onclick = async () => {
    if (!heroPhotoData) { $("adminHeroPhotoStatus").textContent = "اختار الصورة الأول."; return; }
    try {
      const ref = db.collection("users").doc("monosha");
      const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
      const settings = Object.assign({}, data.settings || {}, { heroPhoto: heroPhotoData });
      await ref.set({ settings }, { merge: true });
      $("adminHeroPhotoStatus").textContent = "اتحطت الصورة في الواجهة وهتظهر عند منوشة ✓";
    } catch(e) { $("adminHeroPhotoStatus").textContent = "حصلت مشكلة، جرب تاني."; }
  };
  $("adminHeroPhotoDeleteBtn").onclick = async () => {
    try {
      const ref = db.collection("users").doc("monosha");
      const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
      const settings = Object.assign({}, data.settings || {}, { heroPhoto: "" });
      await ref.set({ settings }, { merge: true });
      heroPhotoData = ""; $("adminHeroPhotoPreview").style.display = "none";
      $("adminHeroPhotoStatus").textContent = "اتشالت الصورة من الواجهة ✓";
    } catch(e) { $("adminHeroPhotoStatus").textContent = "حصلت مشكلة، جرب تاني."; }
  };

  let galleryData = [];
  function compressPhoto(file) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const max = 760, scale = Math.min(1, max / Math.max(im.width, im.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(im.width * scale); canvas.height = Math.round(im.height * scale);
        canvas.getContext("2d").drawImage(im, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.74));
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(""); };
      im.src = url;
    });
  }
  async function loadGalleryStatus() {
    try {
      const doc = await db.collection("users").doc("monosha").get();
      const photos = (doc.exists && doc.data().settings && doc.data().settings.galleryPhotos) || [];
      if (photos.length) $("adminGalleryStatus").textContent = "في " + photos.length + " صورة محطوطة في الواجهة دلوقتي ✓";
    } catch(e) {}
  }
  $("adminGalleryFiles").onchange = async e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    $("adminGalleryStatus").textContent = "بنجهز " + files.length + " صورة...";
    galleryData = (await Promise.all(files.map(compressPhoto))).filter(Boolean);
    $("adminGalleryStatus").textContent = galleryData.length + " صورة جاهزة، دوس «حط الصور كلها» ✓";
  };
  $("adminGalleryBtn").onclick = async () => {
    if (!galleryData.length) { $("adminGalleryStatus").textContent = "اختار الصور الأول."; return; }
    try {
      const ref = db.collection("users").doc("monosha");
      const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
      const settings = Object.assign({}, data.settings || {}, { galleryPhotos: galleryData });
      await ref.set({ settings }, { merge: true });
      $("adminGalleryStatus").textContent = "اتحطت " + galleryData.length + " صورة وهتظهر عند منوشة في الرئيسية ✓";
    } catch(e) { $("adminGalleryStatus").textContent = "حصلت مشكلة، جرب تاني."; }
  };
  $("adminGalleryDeleteBtn").onclick = async () => {
    try {
      const ref = db.collection("users").doc("monosha");
      const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
      const settings = Object.assign({}, data.settings || {}, { galleryPhotos: [] });
      await ref.set({ settings }, { merge: true });
      galleryData = [];
      $("adminGalleryStatus").textContent = "اتشالت الصور كلها ✓";
    } catch(e) { $("adminGalleryStatus").textContent = "حصلت مشكلة، جرب تاني."; }
  };
  window.markRead = async id => { await db.collection("messages").doc(id).update({ read: true }); loadMessages(); };
  window.deleteMessage = async id => { if (confirm("متأكد إنك عاوز تحذف الرسالة دي؟")) { await db.collection("messages").doc(id).delete(); loadMessages(); } };
}
