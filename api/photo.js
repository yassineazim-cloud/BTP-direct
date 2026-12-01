// BTP Direct : relais pour la photo de profil LinkedIn d'un membre.
// Le navigateur ne peut pas dessiner directement une image de LinkedIn sur le visuel ;
// ce relais la renvoie telle quelle. Seules les photos de media.licdn.com sont acceptées.
module.exports = async function handler(req, res) {
  const u = String((req.query && req.query.u) || "");
  let url;
  try { url = new URL(u); } catch (e) { return res.status(400).send("Adresse invalide"); }
  if (url.protocol !== "https:" || url.hostname !== "media.licdn.com") return res.status(400).send("Adresse non autorisée");
  try {
    const r = await fetch(url.toString());
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\//.test(type)) return res.status(404).send("Photo introuvable");
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) return res.status(413).send("Photo trop lourde");
    res.setHeader("Content-Type", type);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(502).send("Photo indisponible");
  }
};
