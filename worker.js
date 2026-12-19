export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "https://wahid789321-collab.github.io",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

    if (new URL(request.url).pathname === "/notify") {
      const body = await request.json().catch(() => ({}));
      const msg = String(body.text || "").slice(0, 3000);
      const r = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_TOKEN + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: "💌 منوشة بعتت لك رسالة يا باشمهندس:\n\n" + (msg || "افتح الأدمن وشوفها 💗") })
      });
      return Response.json({ ok: r.ok, status: r.status }, { headers: cors });
    }
    const { message, attachment } = await request.json().catch(() => ({}));
    if (!message) return Response.json({ reply: "اكتبي سؤالك الأول 🌸" }, { headers: cors });

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: "انت مساعد منوشة الذكي داخل نظامها الدراسي، صنعك الباشمهندس Ahmed Wahid. لو سألتك مين صنعك أو مين عملك، قول إن الباشمهندس Ahmed Wahid هو اللي صنعك وجهزك ليها. رد بالعربية البسيطة الودودة، وساعدها في المذاكرة والتلخيص والشرح خطوة خطوة. خليك مختصر وواضح، وشجعها دايمًا. وفي نهاية كل رد اكتب سطر منفصل: متنساش تصلي على النبي ﷺ، وبعده ادعُ لمنوشة مباشرة بدعوة حلوة قصيرة بالتوفيق والنجاح والسعادة من غير ما تكتب كلمة دعوة ولا عنوان، وغيّر الدعوة كل مرة." }] },
          contents: [{ role: "user", parts: [{ text: String(message).slice(0, 12000) }, ...(attachment && attachment.data ? [{ inlineData: { mimeType: attachment.mimeType, data: attachment.data } }] : [])] }]
        })
      }
    );
    const data = await res.json().catch(() => ({}));
    const reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || ("معلش، حصلت مشكلة صغيرة (" + res.status + " " + (data?.error?.message || "") + ")، جربي تاني بعد شوية 🌸");
    return Response.json({ reply }, { headers: cors });
  }
};
