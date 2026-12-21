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

  auth.onAuthStateChanged(user => {
    $("adminLogin").classList.toggle("hidden", !!user);
    $("adminApp").classList.toggle("hidden", !user);
    if (user) { loadMessages(); loadProjects(); loadHeroPhoto(); loadGalleryStatus(); }
  });

  async function loadMessages() {
    $("adminStatus").textContent = "بنجيب الرسائل...";
    try {
      let snap;
      try { snap = await db.collection("messages").orderBy("createdAt", "desc").limit(200).get(); }
      catch (e1) { snap = await db.collection("messages").limit(200).get(); }
      const items = [];
      snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
      items.sort((x,y)=>((y.createdAt&&y.createdAt.seconds)||0)-((x.createdAt&&x.createdAt.seconds)||0));
      $("adminStatus").textContent = items.length ? ("عندك " + items.length + " رسالة") : "لسه مفيش رسائل وصلت.";
      const unread = items.filter(m => !m.read).length;
      $("messagesFolderCount").textContent = items.length ? (items.length + " رسالة" + (unread ? " • " + unread + " جديدة 🔴" : "") + " — دوس عشان تفتح") : "لسه مفيش رسائل — دوس عشان تفتح";
      $("adminMessages").innerHTML = items.map(m => {
        const date = m.createdAt && m.createdAt.toDate ? m.createdAt.toDate().toLocaleString("ar-EG") : "";
        return `<div class="card ${m.read ? "" : "highlight"}">
          <p>${esc(m.text)}</p>
          <p class="status">${esc(date)} ${m.read ? "• اتقرأت" : "• جديدة"}</p>
          <div class="row">
            ${m.read ? "" : `<button class="small-btn" onclick="markRead('${m.id}')">تعليم كمقروءة</button>`}
            <button class="small-btn" onclick="deleteMessage('${m.id}')">حذف</button>
          </div>
        </div>`;
      }).join("");
    } catch (e) {
      // بديل: رسائلها محفوظة كمان في users/monosha، فنجيبها من هناك لو قراءة messages اترفضت.
      try {
        const doc = await db.collection("users").doc("monosha").get();
        const saved = ((doc.exists && doc.data().messages) || []).slice().reverse();
        if (saved.length) {
          $("adminStatus").textContent = "عندك " + saved.length + " رسالة";
          $("messagesFolderCount").textContent = saved.length + " رسالة — دوس عشان تفتح";
          $("adminMessages").innerHTML = saved.map(m => `<div class="card"><p>${esc(m.text)}</p><p class="status">${esc(m.date || "")}</p></div>`).join("");
          return;
        }
      } catch (e2) {}
      $("adminStatus").textContent = "حصلت مشكلة وإحنا بنجيب الرسائل (" + (e.code || e.message || "خطأ") + ") — داخل بإيميل: " + ((auth.currentUser && auth.currentUser.email) || "مش معروف");
    }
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
      const ref = db.collection("users").doc("monosha");
      const doc = await ref.get(); const data = doc.exists ? doc.data() : {};
      const inbox = data.inbox || [];
      inbox.push({ text, date: new Date().toLocaleString("ar-EG") });
      await ref.set({ inbox }, { merge: true });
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
