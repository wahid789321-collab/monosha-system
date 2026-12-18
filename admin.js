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
    if (user) { loadMessages(); loadProjects(); }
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
  window.markRead = async id => { await db.collection("messages").doc(id).update({ read: true }); loadMessages(); };
  window.deleteMessage = async id => { if (confirm("متأكد إنك عاوز تحذف الرسالة دي؟")) { await db.collection("messages").doc(id).delete(); loadMessages(); } };
}
