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
    if (user) loadMessages();
  });

  async function loadMessages() {
    $("adminStatus").textContent = "بنجيب الرسائل...";
    try {
      const snap = await db.collection("messages").orderBy("createdAt", "desc").limit(200).get();
      const items = [];
      snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
      $("adminStatus").textContent = items.length ? ("عندك " + items.length + " رسالة") : "لسه مفيش رسائل وصلت.";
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
      $("adminStatus").textContent = "حصلت مشكلة وإحنا بنجيب الرسائل، اتأكد من قواعد Firestore.";
    }
  }
  window.markRead = async id => { await db.collection("messages").doc(id).update({ read: true }); loadMessages(); };
  window.deleteMessage = async id => { if (confirm("متأكد إنك عاوز تحذف الرسالة دي؟")) { await db.collection("messages").doc(id).delete(); loadMessages(); } };
}
