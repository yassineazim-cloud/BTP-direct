// BTP Direct : page d'aperçu d'une offre d'emploi pour LinkedIn, WhatsApp, Facebook…
// Adresse : /o/12  →  affiche le poste, l'entreprise et la ville, puis redirige vers l'offre (/#/emploi/12).
const SUPABASE_URL = "https://lskjyzutmhfezzhzpkxq.supabase.co";
const SUPABASE_KEY = "sb_publishable_RvS7X9Mr9n8PAZwVavmI3A_lavLK8JU"; // clé publique

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = async function handler(req, res) {
  const id = parseInt(String((req.query && req.query.id) || "").replace(/\D/g, ""), 10);
  const host = req.headers["x-forwarded-host"] || req.headers.host || "www.btpdirecte.com";
  const base = "https://" + host;
  let o = null;
  if (id > 0) {
    try {
      const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/apercu_offre", {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ oid: id }),
      });
      if (r.ok) { const rows = await r.json(); o = Array.isArray(rows) ? rows[0] : null; }
    } catch (e) { o = null; }
  }
  // Offre expirée ou retirée : on montre les autres offres
  const cible = o ? base + "/#/emploi/" + id : base + "/#/emplois";
  const titre = o ? o.poste + " · " + (o.ville || "Maroc") + " · " + o.entreprise : "Offres d'emploi du BTP au Maroc · BTP Direct";
  const desc = o
    ? o.entreprise + " recrute. " + [o.contrat, o.experience].filter(Boolean).join(" · ") + ". Voir l'offre et postuler sur BTP Direct."
    : "Les offres d'emploi du BTP, de la construction et de l'architecture au Maroc.";
  const image = base + "/partage.jpg";
  const url = o ? base + "/o/" + id : base + "/";

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
  res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8">
<title>${esc(titre)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="BTP Direct">
<meta property="og:title" content="${esc(titre)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titre)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0;url=${esc(cible)}">
<script>location.replace(${JSON.stringify(cible)})</script>
</head><body style="font-family:sans-serif;text-align:center;padding:40px">
<p>Ouverture de l'offre… <a href="${esc(cible)}">Cliquez ici si rien ne se passe</a>.</p>
</body></html>`);
};
