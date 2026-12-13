// BTP Direct : publie le visuel d'un membre sur SON profil LinkedIn, en un clic.
// Le navigateur envoie le jeton LinkedIn du membre (obtenu quand il connecte son LinkedIn),
// le texte du post et l'image. Ce relais ne garde rien : il transmet à LinkedIn et répond.
const API = "https://api.linkedin.com";

function version() {
  if (process.env.LINKEDIN_VERSION) return process.env.LINKEDIN_VERSION;
  const d = new Date(); d.setUTCMonth(d.getUTCMonth() - 2);
  return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, "0");
}
// Page LinkedIn BTP Direct à taguer dans les posts des membres.
// ID = le numéro visible dans l'adresse de la page en mode admin : linkedin.com/company/123456789/admin/
// NOM = le nom exact de la page, lettre pour lettre (sinon LinkedIn n'affiche pas le tag).
const PAGE_ID = process.env.LINKEDIN_PAGE_ID || "105811852";
const PAGE_NOM = process.env.LINKEDIN_PAGE_NOM || "BTP Direct";
const TAG = "@BTP Direct";

// Format « little text » de LinkedIn : caractères réservés échappés, #mots transformés en hashtags
function littleText(t) {
  return t.split(TAG).map(littleBase).join(PAGE_ID ? "@[" + PAGE_NOM + "](urn:li:organization:" + PAGE_ID + ")" : "BTP Direct");
}
function littleBase(t) {
  return t.split(/(#[\p{L}\p{N}_]+)/u).map(part => {
    if (/^#[\p{L}\p{N}_]+$/u.test(part)) return "{hashtag|\\#|" + part.slice(1) + "}";
    return part.replace(/[\\|{}@\[\]()<>#*_~]/g, c => "\\" + c);
  }).join("");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "methode" });
  const b = req.body || {};
  const token = String(b.token || ""), text = String(b.text || "").trim(), title = String(b.title || "").slice(0, 200);
  const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(String(b.image || ""));
  if (!token || token.length > 2000) return res.status(401).json({ error: "jeton" });
  if (!text || text.length > 2900) return res.status(400).json({ error: "texte" });
  if (!m) return res.status(400).json({ error: "image" });
  const img = Buffer.from(m[2], "base64");
  if (img.length > 4 * 1024 * 1024) return res.status(413).json({ error: "image trop lourde" });

  const H = { Authorization: "Bearer " + token, "LinkedIn-Version": version(), "X-Restli-Protocol-Version": "2.0.0", "Content-Type": "application/json" };
  const fail = async (r, etape) => {
    let d = ""; try { d = (await r.text()).slice(0, 300); } catch (e) {}
    const code = r.status === 401 ? 401 : r.status === 403 ? 403 : 502;
    return res.status(code).json({ error: etape, status: r.status, detail: d });
  };
  try {
    // 1. Qui est le membre ?
    const u = await fetch(API + "/v2/userinfo", { headers: { Authorization: "Bearer " + token } });
    if (!u.ok) return fail(u, "profil");
    const sub = (await u.json()).sub;
    if (!sub) return res.status(401).json({ error: "profil" });
    const author = "urn:li:person:" + sub;

    // 2. Envoi de l'image
    const init = await fetch(API + "/rest/images?action=initializeUpload", { method: "POST", headers: H, body: JSON.stringify({ initializeUploadRequest: { owner: author } }) });
    if (!init.ok) return fail(init, "image-init");
    const v = (await init.json()).value || {};
    const up = await fetch(v.uploadUrl, { method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/octet-stream" }, body: img });
    if (!up.ok) return fail(up, "image-envoi");

    // 3. Création du post
    const post = await fetch(API + "/rest/posts", {
      method: "POST", headers: H,
      body: JSON.stringify({
        author, commentary: littleText(text), visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        content: { media: { title: title || "BTP Direct", id: v.image } },
        lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false
      })
    });
    if (!post.ok) return fail(post, "post");
    const id = post.headers.get("x-restli-id") || "";
    return res.status(200).json({ ok: true, url: id ? "https://www.linkedin.com/feed/update/" + id + "/" : "https://www.linkedin.com/feed/" });
  } catch (e) {
    return res.status(502).json({ error: "reseau" });
  }
};
