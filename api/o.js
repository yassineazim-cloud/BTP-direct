// BTP Direct : les pages emploi lisibles par Google, LinkedIn, WhatsApp, Facebook…
//   /o/12         →  la page complète de l'offre n° 12 (aperçu LinkedIn, texte entier, bouton pour postuler)
//   /emplois      →  la liste des offres en ligne
//   /sitemap.xml  →  le plan du site pour Google, toujours à jour : rien à refaire à chaque nouvelle offre
// L'adresse mail du recruteur n'est jamais écrite dans ces pages : elle n'est demandée qu'au clic du candidat.
const SUPABASE_URL = "https://lskjyzutmhfezzhzpkxq.supabase.co";
const SUPABASE_KEY = "sb_publishable_RvS7X9Mr9n8PAZwVavmI3A_lavLK8JU"; // clé publique
const SITE = "https://www.btpdirecte.com";
const LINKEDIN = "https://www.linkedin.com/company/btpdirectmaroc/";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (x) => JSON.stringify(x).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const dateFr = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" }) : "");
const initiales = (n) => String(n || "?").replace(/\(.*\)/, "").split(/[\s']+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const sansMail = (t) => String(t || "").replace(/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/gi, "(adresse donnée par le bouton « Copier l'adresse pour postuler »)");

async function base(chemin, corps) {
  const r = await fetch(SUPABASE_URL + "/rest/v1/" + chemin, {
    method: corps ? "POST" : "GET",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  if (!r.ok) throw new Error("Base : " + r.status);
  return r.json();
}
async function lireOffres() {
  const [offres, villes] = await Promise.all([base("rpc/offres_publiques", {}), base("villes?select=id,nom,region")]);
  const V = Object.fromEntries(villes.map((v) => [v.id, v]));
  return offres.map((o) => ({ ...o, description: sansMail(o.description), ville: V[o.ville_id] || null }));
}
const nomVille = (o) => (o.ville ? o.ville.nom : "Plusieurs villes");

/* ---------- Données « JobPosting » pour Google Emploi ---------- */
const TYPES = { CDI: "FULL_TIME", CDD: "TEMPORARY", "Intérim": "TEMPORARY", Stage: "INTERN", "Freelance / mission": "CONTRACTOR" };
// Entreprise qui reste anonyme : Google demande d'écrire « confidential » comme nom d'employeur
const anonyme = (o) => /confidentiel|anonyme/i.test(o.entreprise) || /nom de l['’]entreprise (vous )?sera|notre client[^.\n]{0,60}\brecrute/i.test(o.description);
function texteHtml(t) {
  let h = "", liste = false;
  for (const l of String(t).split(/\r?\n/)) {
    const s = l.trim();
    if (!s) continue;
    const puce = /^[•\-–*▪●]\s*/.test(s);
    if (puce && !liste) h += "<ul>";
    if (!puce && liste) h += "</ul>";
    liste = puce;
    h += puce ? "<li>" + esc(s.replace(/^[•\-–*▪●]\s*/, "")) + "</li>" : "<p>" + esc(s) + "</p>";
  }
  return h + (liste ? "</ul>" : "");
}
function fichePoste(o) {
  const a = { "@type": "PostalAddress", addressCountry: "MA" };
  if (o.ville) { a.addressLocality = o.ville.nom; if (o.ville.region) a.addressRegion = o.ville.region; }
  const f = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: o.poste,
    description: texteHtml(o.description),
    datePosted: o.publie_le,
    validThrough: o.expire_le,
    hiringOrganization: { "@type": "Organization", name: anonyme(o) ? "confidential" : o.entreprise },
    jobLocation: { "@type": "Place", address: a },
    identifier: { "@type": "PropertyValue", name: "BTP Direct", value: String(o.id) },
    url: SITE + "/o/" + o.id,
  };
  if (TYPES[o.contrat]) f.employmentType = TYPES[o.contrat];
  if (o.nb_postes > 1) f.totalJobOpenings = o.nb_postes;
  return f;
}

/* ---------- Mise en page, avec le style du site ---------- */
function page({ titre, apercu, desc, url, index, tete = "", corps }) {
  const lien = (h, t, ici) => `<a href="${h}"${ici ? ' aria-current="page"' : ""}>${t}</a>`;
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)}</title>
<meta name="description" content="${esc(desc)}">
${index ? `<link rel="canonical" href="${esc(url)}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="article">
<meta property="og:site_name" content="BTP Direct">
<meta property="og:title" content="${esc(apercu || titre)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/partage.jpg">
<meta property="og:url" content="${esc(url)}">
<meta property="og:locale" content="fr_FR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(apercu || titre)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}/partage.jpg">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap">
<link rel="stylesheet" href="/style.css">
${tete}</head>
<body>
<header class="top"><div class="wrap">
  <a class="brand" href="/"><img src="/logo.webp" alt="Logo BTP Direct" width="42" height="42"><span><span class="wm"><span class="wm-btp">BTP</span><span class="wm-dir">DIRECT</span></span><span class="wm-sub">Chantiers du Maroc</span></span></a>
  <nav class="main" id="nav">${lien("/", "Accueil")}${lien("/#/chantiers", "Chantiers")}${lien("/#/villes", "Villes")}${lien("/emplois", "Emploi", true)}${lien("/#/partenaires", "Partenaires")}</nav>
  <div class="top-act"><button class="btn menu-btn" aria-label="Menu" onclick="document.getElementById('nav').classList.toggle('open')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div>
</div></header>
<main>${corps}</main>
<footer><div class="wrap">
  <div><p style="margin:0;max-width:320px">La communauté du BTP, de la construction et de l'architecture au Maroc.</p><a href="mailto:contact@btpdirecte.com" style="display:inline-block;margin-top:12px;color:#fff;font-weight:600">✉ contact@btpdirecte.com</a></div>
  <div><h4>Emploi</h4><a href="/emplois">Offres d'emploi</a><a href="/#/recruter">Publier une offre</a></div>
  <div><h4>Communauté</h4><a href="${LINKEDIN}" target="_blank" rel="noopener">BTP Direct sur LinkedIn</a></div>
  <div class="copy">© ${new Date().getFullYear()} BTP Direct · <a href="/confidentialite.html" style="display:inline;color:#9fb2d4">Confidentialité</a></div>
</div></footer>
</body></html>`;
}
const logo = (o, s) => /^data:image\/jpeg;base64,[\w+/=]+$/.test(o.logo || "")
  ? `<img src="${o.logo}" alt="" style="width:${s}px;height:${s}px;object-fit:contain;border-radius:12px;border:1px solid var(--line);background:#fff;flex:none">`
  : `<div class="co-logo" style="width:${s}px;height:${s}px;border-radius:12px;font-size:${Math.round(s * 0.34)}px;background:#0e3468">${esc(initiales(o.entreprise))}</div>`;
const etiquettes = (o) => `<span class="tag">${esc(o.contrat)}</span> <span class="tag">${esc(o.experience)}</span>${o.nb_postes > 1 ? ` <span class="tag">${o.nb_postes} postes</span>` : ""}`;
const boite = (o) => `<a class="off-boite" href="/o/${o.id}"><div class="off-boite-h">${logo(o, 52)}<div><b>${esc(o.entreprise)}</b><small>${esc(nomVille(o))}</small></div></div><h3>${esc(o.poste)}</h3><div class="off-tags">${etiquettes(o)}</div><span class="off-go">Voir l'offre →</span></a>`;
const carte = (o) => `<a class="disc-item off-item" href="/o/${o.id}">${logo(o, 56)}<div style="flex:1;min-width:0"><h3 style="margin-top:0">${esc(o.poste)}</h3><small><b>${esc(o.entreprise)}</b> · ${esc(nomVille(o))} · publiée le ${esc(dateFr(o.publie_le))}</small><div class="off-tags">${etiquettes(o)}</div></div><span class="off-go">Voir l'offre →</span></a>`;
const message = (h1, p, suite = "") => `<div class="wrap"><div class="empty" style="margin:40px 0"><h1 style="font-size:24px;margin-bottom:10px">${h1}</h1>${p}</div>${suite}</div>`;
const bouton = (h, t) => `<p style="margin:16px 0 0"><a class="btn primary lg" href="${h}">${t}</a></p>`;

/* ---------- La page d'une offre ---------- */
// Ce script tourne chez le visiteur : compteur de vues, partage, et adresse de l'entreprise au clic.
function scriptOffre(D) {
  const $ = (s) => document.querySelector(s);
  const E = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const dire = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 3000); };
  // Connecté dans ce navigateur ? La base reconnaît alors l'administrateur et ne compte pas ses visites.
  const jeton = () => { try { const s = JSON.parse(localStorage.getItem("sb-" + new URL(D.base).hostname.split(".")[0] + "-auth-token")); return s && s.access_token && s.expires_at * 1000 > Date.now() + 5000 ? s.access_token : ""; } catch (e) { return ""; } };
  const appel = async (f) => {
    const h = { apikey: D.cle, "Content-Type": "application/json" }, j = jeton();
    if (j) h.Authorization = "Bearer " + j;
    const r = await fetch(D.base + "/rest/v1/rpc/" + f, { method: "POST", headers: h, body: JSON.stringify({ oid: D.id }) });
    const t = await r.text();
    if (!r.ok) throw new Error(t);
    return t ? JSON.parse(t) : null;
  };
  if (!/bot|crawl|spider|google|lighthouse|preview/i.test(navigator.userAgent)) appel("vue_offre").catch(() => {});
  const copier = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };
  const fermer = () => $("#modal").classList.remove("open");
  $("#modal").onclick = (e) => { if (e.target === $("#modal")) fermer(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fermer(); });
  let mail = "";
  $("#postuler").onclick = async () => {
    const b = $("#postuler"); let copie = false;
    if (mail) copie = await copier(mail);
    else {
      b.disabled = true;
      const demande = appel("contact_offre");
      // Safari n'autorise la copie que si elle est lancée pendant le clic
      let presse = null;
      try { presse = navigator.clipboard.write([new ClipboardItem({ "text/plain": demande.then((t) => new Blob([t], { type: "text/plain" })) })]).then(() => true, () => false); } catch (e) {}
      try { mail = await demande; } catch (e) {
        const m = String(e && e.message);
        return dire(/OFFRE_FERMEE/.test(m) ? "Cette offre n'est plus en ligne." : /SANS_ACCORD/.test(m) ? "L'adresse de l'entreprise sera bientôt disponible. Revenez un peu plus tard." : "Impossible d'afficher l'adresse. Réessayez dans un instant.");
      } finally { b.disabled = false; }
      copie = (presse && (await presse)) || (await copier(mail));
    }
    const su = encodeURIComponent("Candidature : " + D.poste), tx = encodeURIComponent("Bonjour,\n\nJe vous adresse ma candidature au poste de " + D.poste + (D.ville ? " à " + D.ville : "") + ", dont j'ai vu l'annonce sur BTP Direct : " + D.url + "\n\nVous trouverez mon CV en pièce jointe.\n\nCordialement,");
    const adr = encodeURIComponent(mail);
    $("#modalC").innerHTML = '<button class="x" id="fermer" aria-label="Fermer">×</button><h2>Envoyez votre CV</h2><p><b>' + E(D.poste) + "</b> · " + E(D.entreprise) + '</p><div class="off-adr"><b id="adr">' + E(mail) + '</b><button class="btn off-bleu" id="adrB">' + (copie ? "✓ Copiée" : "Copier") + "</button></div><p>" + (copie ? "L'adresse est copiée. " : "") + 'Écrivez à cette adresse depuis votre boîte mail et <b>joignez votre CV</b>.</p><div class="off-mails"><a class="btn" href="mailto:' + E(adr.replace(/%40/g, "@") + "?subject=" + su + "&body=" + tx) + '">Ouvrir ma messagerie</a><a class="btn" href="' + E("https://mail.google.com/mail/?view=cm&fs=1&to=" + adr + "&su=" + su + "&body=" + tx) + '" target="_blank" rel="noopener">Ouvrir Gmail</a></div><p class="fine">Le mail s\'ouvre déjà rédigé : il reste à ajouter votre CV et votre nom.</p><div class="off-suivre"><span>Ne ratez pas les prochaines offres.</span><a href="' + E(D.linkedin) + '" target="_blank" rel="noopener">Suivre BTP Direct sur LinkedIn</a></div>';
    $("#modal").classList.add("open");
    $("#fermer").onclick = fermer;
    $("#adrB").onclick = async () => { if (await copier(mail)) $("#adrB").textContent = "✓ Copiée"; else { getSelection().selectAllChildren($("#adr")); dire("Adresse sélectionnée : copiez-la"); } };
  };
  $("#partager").onclick = async () => { try { if (navigator.share) return await navigator.share({ title: D.poste + " · " + D.entreprise, url: D.url }); await navigator.clipboard.writeText(D.url); dire("Lien copié"); } catch (e) {} };
}
function pageOffre(o, offres) {
  const url = SITE + "/o/" + o.id, ville = nomVille(o);
  const apercu = o.poste + " · " + (o.ville ? ville : "Maroc") + " · " + o.entreprise;
  const kv = [["Entreprise", o.entreprise], ["Ville", ville], ["Contrat", o.contrat], ["Expérience", o.experience], ["Nombre de postes", o.nb_postes > 1 ? o.nb_postes : ""], ["Salaire", o.salaire], ["Publiée le", dateFr(o.publie_le)], ["En ligne jusqu'au", dateFr(o.expire_le)]].filter((x) => x[1]);
  const autres = offres.filter((x) => x.id !== o.id).sort((a, b) => (b.ville_id === o.ville_id) - (a.ville_id === o.ville_id)).slice(0, 3);
  const D = { id: o.id, poste: o.poste, entreprise: o.entreprise, ville: o.ville ? ville : "", url, base: SUPABASE_URL, cle: SUPABASE_KEY, linkedin: LINKEDIN };
  return page({
    titre: apercu + " | BTP Direct", apercu, url, index: true,
    desc: o.entreprise + " recrute. " + [o.contrat, o.experience].filter(Boolean).join(" · ") + ". Voir l'offre et postuler sur BTP Direct.",
    tete: `<script type="application/ld+json">${json(fichePoste(o))}</script>\n`,
    corps: `<div class="wrap"><div class="crumbs"><a href="/">Accueil</a> › <a href="/emplois">Offres d'emploi</a> › ${esc(o.poste)}</div>
   <div class="off-h">${logo(o, 76)}<div><h1>${esc(o.poste)}</h1><p><b>${esc(o.entreprise)}</b> · ${esc(ville)}</p><div class="off-tags">${etiquettes(o)}</div></div></div>
   <div class="form-wrap off-detail"><div class="panel"><h2>Le poste</h2><div class="off-txt">${esc(o.description)}</div></div>
   <aside><div class="side-box"><button class="btn primary lg" style="width:100%" id="postuler">Copier l'adresse pour postuler</button><p class="off-ct">Envoyez votre CV directement à l'entreprise, sans inscription.</p><button class="btn" style="width:100%;margin-top:10px" id="partager">Partager l'offre</button></div>
    <div class="side-box"><h3>En résumé</h3>${kv.map(([k, v]) => `<div class="lockrow" style="gap:14px"><span class="muted">${k}</span><b style="text-align:right">${esc(v)}</b></div>`).join("")}</div>
    <div class="side-box"><h3>Restez prudent</h3><p style="margin:0">Un recruteur sérieux ne demande jamais d'argent à un candidat. Si cela arrive, prévenez-nous.</p></div></aside></div>
   ${autres.length ? `<section class="off-autres"><div class="off-band-h"><h2>Autres offres d'emploi</h2><a class="btn" href="/emplois">Toutes les offres (${offres.length})</a></div><div class="off-grille">${autres.map(boite).join("")}</div></section>` : ""}
   <div class="off-plus"><div><h3>BTP Direct, la communauté du BTP au Maroc</h3><p>Suivez les projets en cours, les entreprises et les échanges entre professionnels.</p></div><div class="off-plus-b"><a class="btn" href="/">Découvrir la plateforme</a><a class="btn off-bleu" href="${LINKEDIN}" target="_blank" rel="noopener">Suivre sur LinkedIn</a></div></div></div>
   <div class="modal" id="modal"><div class="modal-c" id="modalC" role="dialog" aria-modal="true"></div></div><div class="toast" id="toast"></div>
   <script>(${scriptOffre.toString()})(${json(D)})</script>`,
  });
}

/* ---------- La liste et le plan du site ---------- */
function pageListe(offres) {
  const n = offres.length;
  return page({
    titre: "Offres d'emploi BTP au Maroc : travaux, études, commerce | BTP Direct", url: SITE + "/emplois", index: true,
    desc: (n ? n + (n > 1 ? " offres" : " offre") + " d'emploi en ligne. " : "") + "Les offres d'emploi du BTP, de la construction et de l'architecture au Maroc. Postulez sans inscription.",
    corps: `<div class="wrap"><div class="crumbs"><a href="/">Accueil</a> › Offres d'emploi</div>
   <div class="page-h"><div><h1>Offres d'emploi du BTP au Maroc</h1><p>Travaux, études, commerce, logistique, direction : tous les métiers du bâtiment et de ses fournisseurs.</p></div><a class="btn primary lg" href="/#/recruter">Publier une offre d'emploi</a></div>
   <div style="margin-bottom:40px">${n ? offres.map(carte).join("") : `<div class="empty">Aucune offre à afficher ici pour le moment.${bouton("/#/emplois", "Ouvrir l'espace emploi")}</div>`}</div></div>`,
  });
}
function plan(offres) {
  const u = (loc, d) => `<url><loc>${loc}</loc>${d ? `<lastmod>${new Date(d).toISOString()}</lastmod>` : ""}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[u(SITE + "/"), u(SITE + "/emplois", offres[0] && offres[0].publie_le), ...offres.map((o) => u(SITE + "/o/" + o.id, o.publie_le))].join("\n")}\n</urlset>\n`;
}

module.exports = async function handler(req, res) {
  const q = req.query || {};
  const id = parseInt(String(q.id || "").replace(/\D/g, ""), 10) || 0;
  const envoyer = (code, type, cache, corps) => {
    res.setHeader("Content-Type", type + "; charset=utf-8");
    res.setHeader("Cache-Control", cache);
    res.status(code).send(corps);
  };
  const FRAIS = "public, s-maxage=300, stale-while-revalidate=600", COURT = "public, s-maxage=60";
  try {
    const offres = await lireOffres();
    if (q.page === "plan") return envoyer(200, "application/xml", FRAIS, plan(offres));
    if (q.page === "emplois") return envoyer(200, "text/html", FRAIS, pageListe(offres));
    const o = offres.find((x) => x.id === id);
    if (o) return envoyer(200, "text/html", FRAIS, pageOffre(o, offres));

    // Offre en ligne mais réservée aux inscrits (Modération > Réglages) : l'aperçu reste, Google ne l'indexe pas
    const a = id ? (await base("rpc/apercu_offre", { oid: id }))[0] : null;
    if (a) {
      const t = a.poste + " · " + (a.ville || "Maroc") + " · " + a.entreprise;
      return envoyer(200, "text/html", COURT, page({ titre: t, url: SITE + "/o/" + id, desc: a.entreprise + " recrute. " + [a.contrat, a.experience].filter(Boolean).join(" · ") + ". Voir l'offre et postuler sur BTP Direct.",
        corps: message(esc(a.poste), esc(a.entreprise + " · " + (a.ville || "Plusieurs villes")) + bouton("/#/emploi/" + id, "Voir l'offre")) }));
    }
    // Offre expirée ou retirée : « 410 » dit à Google de la sortir de ses résultats
    return envoyer(410, "text/html", COURT, page({ titre: "Offres d'emploi du BTP au Maroc · BTP Direct", url: SITE + "/emplois", desc: "Les offres d'emploi du BTP, de la construction et de l'architecture au Maroc.",
      corps: message("Cette offre n'est plus en ligne", "Voici où trouver les autres offres du secteur." + bouton("/emplois", "Voir les offres en ligne"), offres.length ? `<div class="off-grille" style="margin-bottom:40px">${offres.slice(0, 3).map(boite).join("")}</div>` : "") }));
  } catch (e) {
    // Base injoignable : « 503 » demande à Google de revenir plus tard, sans rien retirer
    console.error(e);
    res.setHeader("Retry-After", "600");
    if (q.page === "plan") return envoyer(503, "text/plain", "no-store", "Plan momentanément indisponible");
    return envoyer(503, "text/html", "no-store", page({ titre: "Offres d'emploi · BTP Direct", url: SITE + "/emplois", desc: "Les offres d'emploi du BTP au Maroc.",
      corps: message("Un instant…", "La page n'a pas pu se charger. Réessayez dans une minute." + bouton(id ? "/#/emploi/" + id : "/#/emplois", "Ouvrir sur le site")) }));
  }
};
