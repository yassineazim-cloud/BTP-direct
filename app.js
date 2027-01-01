/* =========================================================
   BTP Direct · Chantiers du Maroc — application
   Données : Supabase (voir config.js) · Carte : Leaflet / OpenStreetMap
   ========================================================= */
"use strict";
const CFG = window.BTP_CONFIG || {};

/* ---------- Constantes ---------- */
const TYPES=["Logement","Bureaux","École","Santé","Route & ouvrage d'art","Équipement sportif","Équipement culturel","Commerce","Hôtellerie","Industrie","Infrastructure","Aménagement urbain","Autre"];
const STATUTS={ao:{l:"Appel d'offres",c:"b-ao",col:"#d19a12"},cours:{l:"En cours",c:"b-cours",col:"#e30a23"},fini:{l:"Terminé",c:"b-fini",col:"#2f7d4f"}};
const ROLES=["Maître d'ouvrage","Maître d'ouvrage délégué","Architecte","Bureau d'études","Bureau de contrôle","Laboratoire","Entreprise générale","Sous-traitant","Fournisseur"];
const SOURCES=["Panneau de chantier photographié","Photo du panneau envoyée par WhatsApp","Avis d'appel d'offres publié sur le portail des marchés publics","Résultats d'appel d'offres (marché public)","Programme prévisionnel des achats publics","Post LinkedIn","Article de presse","Communiqué de presse du maître d'ouvrage","Information recueillie auprès d'un intervenant"];
const PALETTE=["#0e3468","#2f7d4f","#b5562b","#6b4fa0","#a3191f","#8a5a00","#3b6e8f","#4a4f55","#c27b00","#1d6f6a","#33507a","#9a3d64","#2a5f9e","#6d5a3c"];

/* ---------- État ---------- */
/* Offres payantes pour les membres (contacts, abonnement Pro) : mises de côté, la plateforme est gratuite.
   Pour les remettre un jour : ajouter OFFRES_MEMBRES: true, dans config.js. */
const OFFRES_MEMBRES=!!(window.BTP_CONFIG||{}).OFFRES_MEMBRES;
let sb=null, SESSION=null, IS_ADMIN=false, SITE_PUBLIC=false, PUBS_ON=false, ANNUAIRE_ON=false, FICHES_SQL=false, READY=false;
let VILLES={}, CO={}, CH=[];
let ADM={sig:[],dem:[],ins:[],mem:[],off:[]};
let OFFRES=[],OFFRES_SQL=false,OFF_REG={ouvert:true,jours:30,mention:""};
const PROFILS=["Entreprise générale / BTP","Architecte","Bureau d'études","Bureau de contrôle","Promoteur / maître d'ouvrage","Fournisseur / fabricant","Sous-traitant / artisan","Loueur de matériel","Particulier","Étudiant","Autre"];
const INTERETS=["Trouver des chantiers et des clients","Suivre les appels d'offres","Contacter les décideurs","Faire connaître mon entreprise","Veille du marché","Simple curiosité"];

/* ---------- Utilitaires ---------- */
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>(n||0).toLocaleString("fr-FR");
const vNom=v=>VILLES[v]?VILLES[v].n:"";
const badge=st=>STATUTS[st]?`<span class="badge ${STATUTS[st].c}">${STATUTS[st].l}</span>`:"";
const initials=n=>String(n||"?").replace(/\(.*\)/,"").split(/[\s']+/).filter(w=>w.length>2||/^[A-Z]/.test(w)).slice(0,2).map(w=>w[0]).join("").toUpperCase()||"?";
const coLogo=(id,cls="")=>CO[id]&&CO[id].logo?`<div class="co-logo ${cls}" style="background:#fff;border:1px solid var(--line)"><img src="${esc(CO[id].logo)}" alt=""></div>`:`<div class="co-logo ${cls}" style="background:${esc(CO[id]?.col||"#4a4f55")}">${esc(initials(CO[id]?.n))}</div>`;
const slugify=s=>String(s).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)||"x";
const norm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
const llOf=c=>(c.lat!=null&&c.lng!=null)?[c.lat,c.lng]:(VILLES[c.v]?VILLES[c.v].ll:[32.2,-6.4]);
const PUB=()=>CH.filter(c=>c.publie);
const rtf=new Intl.RelativeTimeFormat("fr",{numeric:"auto"});
function ago(d){
  if(!d)return"";const s=(new Date(d)-Date.now())/1000,a=Math.abs(s);
  if(a<3600)return rtf.format(Math.round(s/60),"minute");
  if(a<86400)return rtf.format(Math.round(s/3600),"hour");
  if(a<86400*7)return rtf.format(Math.round(s/86400),"day");
  if(a<86400*30)return rtf.format(Math.round(s/604800),"week");
  if(a<86400*365)return rtf.format(Math.round(s/2592000),"month");
  return rtf.format(Math.round(s/31536000),"year");
}
const dateFr=d=>d?new Date(d).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"}):"";
const isNew=c=>Date.now()-new Date(c.created)<7*86400e3;
/* Fiche modifiée dans les 7 derniers jours. La base ne change cette date que si la fiche est modifiée, jamais pour une simple visite. */
const isMaj=c=>!isNew(c)&&!!c.updated&&Date.now()-new Date(c.updated)<7*86400e3;
const recentTxt=c=>isNew(c)?"Nouveau":isMaj(c)?"Mis à jour cette semaine":"";
/* Le nombre de vues est réservé à l'administrateur : ni les visiteurs ni les membres ne le voient. */
const vuesTxt=c=>IS_ADMIN?`${fmt(c.vues)} vue${c.vues>1?"s":""}`:"";
const pin='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const lockI='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const verI='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 2.1 3.2-.3.9 3.1 2.8 1.6-1.1 3 1.1 3-2.8 1.6-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1-2.8-1.6 1.1-3-1.1-3 2.8-1.6.9-3.1 3.2.3z"/><path d="M8 12.5l2.6 2.6L16 9.7" stroke="#fff" stroke-width="2" fill="none"/></svg>';
const waI='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("show"),3000)}
const waLink=txt=>CFG.WHATSAPP?`https://wa.me/${String(CFG.WHATSAPP).replace(/\D/g,"")}?text=${encodeURIComponent(txt)}`:"";

/* Illustration de chantier (utilisée quand il n'y a pas encore de photo) */
function rnd(seed){let s=seed*9301+49297;return()=>{s=(s*9301+49297)%233280;return s/233280}}
function scene(seed,v){
  const r=rnd(seed*7+v*13);
  const skies=[["#9cc7e8","#e9f1f6"],["#f2b98a","#f7e4cf"],["#7fa9cf","#dbe7ef"],["#b9c7d3","#eef1f3"]];
  const sk=skies[(seed+v)%skies.length];
  const floors=5+Math.floor(r()*8), fh=14, bw=120+r()*90, bx=60+r()*(v===1?40:120), base=200;
  const top=base-floors*fh;
  let s=`<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="g${seed}${v}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sk[0]}"/><stop offset="1" stop-color="${sk[1]}"/></linearGradient></defs><rect width="400" height="260" fill="url(#g${seed}${v})"/>`;
  for(let i=0;i<5;i++){const w=40+r()*50,h=40+r()*70,x=i*90-20+r()*30;s+=`<rect x="${x}" y="${base-h}" width="${w}" height="${h}" fill="#c9ced3" opacity=".7"/>`;
    for(let k=0;k<Math.floor(h/16);k++)s+=`<rect x="${x+6}" y="${base-h+6+k*16}" width="${w-12}" height="5" fill="#b3b9bf" opacity=".7"/>`}
  s+=`<rect x="${bx}" y="${top}" width="${bw}" height="${floors*fh}" fill="#8d9399" opacity=".25"/>`;
  const cols=Math.max(3,Math.round(bw/26));
  for(let f=0;f<=floors;f++){const y=base-f*fh;s+=`<rect x="${bx-4}" y="${y-3}" width="${bw+8}" height="4" fill="#9ea4a9"/>`}
  for(let c=0;c<=cols;c++){const x=bx+c*bw/cols;s+=`<rect x="${x-2}" y="${top}" width="4" height="${floors*fh}" fill="#a9aeb3"/>`}
  s+=`<rect x="${bx}" y="${top-10}" width="${bw*0.6}" height="8" fill="#d98c3a"/>`;
  const cx=bx+bw+20+r()*30, ch=Math.max(150,base-top+70), ct=base-ch;
  s+=`<g stroke="#e2a10f" stroke-width="2" fill="none"><path d="M${cx-5} ${base}V${ct}M${cx+5} ${base}V${ct}"/>`;
  for(let y=base;y>ct;y-=10)s+=`<path d="M${cx-5} ${y}L${cx+5} ${y-10}"/>`;
  s+=`<path d="M${cx-150} ${ct}H${cx+50}M${cx-150} ${ct+7}H${cx+5}M${cx} ${ct-22}L${cx-150} ${ct}M${cx} ${ct-22}L${cx+50} ${ct}"/></g>`;
  s+=`<rect x="${cx+30}" y="${ct-2}" width="18" height="12" fill="#6b7177"/><rect x="${cx-8}" y="${ct-6}" width="12" height="10" fill="#e2a10f"/>`;
  s+=`<rect y="${base}" width="400" height="60" fill="#b9a68a"/><rect y="${base+8}" width="400" height="34" fill="#f4f4f2"/>`;
  for(let i=0;i<10;i++)s+=`<rect x="${i*40}" y="${base+8}" width="40" height="34" fill="none" stroke="#c9c9c4"/>`;
  s+=`<rect y="${base+8}" width="400" height="5" fill="#e30a23"/><rect x="${150+v*30}" y="${base+16}" width="70" height="22" fill="#f4c430" stroke="#1a1a1a"/><rect x="${156+v*30}" y="${base+21}" width="58" height="3" fill="#1a1a1a"/><rect x="${156+v*30}" y="${base+28}" width="40" height="2" fill="#1a1a1a"/><rect x="${156+v*30}" y="${base+32}" width="48" height="2" fill="#1a1a1a"/>`;
  s+=`<rect y="${base+42}" width="400" height="20" fill="#7d7468"/></svg>`;
  return s;
}
const imgOr=(url,seed,v,alt="")=>url?`<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" onerror="this.onerror=null;this.outerHTML=scene(${+seed||1},${+v||0})">`:scene(seed,v);

/* ---------- Chargement des données ---------- */
/* Ordre des chantiers : rang choisi par l'administrateur (le plus grand en haut), sinon le plus récent */
const rangCmp=(a,b)=>((b.rang??-1e15)-(a.rang??-1e15))||(new Date(b.created)-new Date(a.created));
function mapChantier(r){
  return {id:r.id,nom:r.nom,type:r.type,v:r.ville_id,q:r.quartier||"",lat:r.lat,lng:r.lng,st:r.statut,debut:r.debut||"n.c.",fin:r.fin||"n.c.",
    av:r.avancement||0,montant:r.montant||"n.c.",pub:r.marche_public,surf:r.surface||"n.c.",niv:r.gabarit||"n.c.",desc:r.description||"",
    src:{t:r.source_titre||"",by:r.source_par||"",d:r.source_date||"",url:r.source_url||""},
    ints:(r.chantier_intervenants||[]).sort((a,b)=>a.ordre-b.ordre).map(i=>[i.role,i.intervenant_id]).filter(i=>CO[i[1]]),
    photos:r.photos||[],vues:r.vues||0,publie:r.publie,rang:r.rang,created:r.created_at,updated:r.updated_at,seed:r.id,raw:r};
}
/* Fiche simple (gratuite) : nom, métier, ville, chantiers. Fiche complète : tout le reste.
   Tant que le fichier 26 n'est pas passé dans Supabase, les profils vérifiés comptent comme complets. */
const uneCo=x=>!!x.une_jusqu&&x.une_jusqu>=new Date().toISOString().slice(0,10);
function mapCo(x){
  const full="fiche_complete" in x?!!x.fiche_complete:!!x.verifie,f=v=>full?v||"":"";
  return {n:x.nom,k:x.categorie,v:x.ville_id,col:x.couleur,full,tel:full&&!!x.contact_visible,ver:full&&!!x.verifie,since:f(x.depuis),eff:f(x.effectif),d:f(x.description),
    logo:full||uneCo(x)?x.logo||"":"",site:f(x.site),li:f(x.linkedin),spec:f(x.specialites),real:f(x.realisations),masque:!!x.masque,raw:x};
}
async function loadAll(){
  const [rg,v,i,c]=await Promise.all([
    sb.from("reglages").select("site_public").eq("id",1).maybeSingle(),
    sb.from("villes").select("*").order("ordre"),
    sb.from("intervenants").select("*").order("nom"),
    sb.from("chantiers").select("*,chantier_intervenants(role,intervenant_id,ordre)").order("created_at",{ascending:false})
  ]);
  const err=rg.error||v.error||i.error||c.error; if(err)throw err;
  SITE_PUBLIC=!!(rg.data&&rg.data.site_public);
  try{const {data,error}=await sb.from("reglages").select("pubs_visibles").eq("id",1).maybeSingle();PUBS_ON=!error&&!!(data&&data.pubs_visibles)}catch(e){PUBS_ON=false}
  /* Annuaire caché tant que l'interrupteur de Modération > Réglages est éteint */
  try{const {data,error}=await sb.from("reglages").select("annuaire_visible").eq("id",1).maybeSingle();ANNUAIRE_ON=!error&&!!(data&&data.annuaire_visible)}catch(e){ANNUAIRE_ON=false}
  
  VILLES={};[...v.data].sort((a,b)=>a.nom.localeCompare(b.nom,"fr")).forEach(x=>VILLES[x.id]={n:x.nom,r:x.region,ll:[x.lat,x.lng],z:x.zoom,o:x.ordre});
  FICHES_SQL=i.data.some(x=>"fiche_complete" in x);
  CO={};i.data.forEach(x=>CO[x.id]=mapCo(x));
  CH=c.data.map(mapChantier).sort(rangCmp);
  await Promise.all([loadCounts(),loadPubs(),loadOffres()]);
}
/* Compteurs J'aime / commentaires pour les cartes */
let LIKES={}, NCOM={};
let PUBS=[];
async function loadPubs(){try{const {data,error}=await sb.from("publicites").select("*").order("created_at",{ascending:false});PUBS=error?[]:(data||[])}catch(e){PUBS=[]}}
async function loadCounts(){
  LIKES={};NCOM={};
  const [l,m]=await Promise.all([sb.from("jaimes").select("chantier_id,user_id"),sb.from("commentaires").select("chantier_id")]);
  (l.data||[]).forEach(x=>(LIKES[x.chantier_id]=LIKES[x.chantier_id]||[]).push(x.user_id));
  (m.data||[]).forEach(x=>NCOM[x.chantier_id]=(NCOM[x.chantier_id]||0)+1);
}
let MEMBRE=null;
async function checkAdmin(){
  IS_ADMIN=false;MEMBRE=null;
  if(!SESSION)return;
  const [a,m]=await Promise.all([
    sb.from("admins").select("user_id").eq("user_id",SESSION.user.id).maybeSingle(),
    sb.from("membres").select("*").eq("user_id",SESSION.user.id).maybeSingle()
  ]);
  IS_ADMIN=!!a.data;MEMBRE=m.data||null;
}
/* Accès aux chantiers : admin, membre validé, ou site ouvert à tous */
const ACCESS=()=>IS_ADMIN||(MEMBRE&&MEMBRE.statut==="valide")||SITE_PUBLIC;
/* ---------- Alertes « Pour vous » ---------- */
const villeId=n=>Object.keys(VILLES).find(k=>norm(VILLES[k].n)===norm(n||""))||null;
function alertePrefs(m){
  m=m||{};const vs=(m.alerte_villes||[]).filter(k=>VILLES[k]);
  return {villes:vs.length?vs:(villeId(m.ville)?[villeId(m.ville)]:[]),types:m.alerte_types||[],ao:!!m.alerte_ao};
}
const matchAlerte=(c,p)=>(!p.villes.length||p.villes.includes(c.v))&&(!p.types.length||p.types.includes(c.type))&&(!p.ao||c.st==="ao");
const pubLe=c=>(c.raw&&c.raw.publie_le)||c.created;
const vuLe=m=>m.vu_le||m.valide_le||m.created_at||"1970-01-01";
function nbNouveaux(){
  if(!MEMBRE||MEMBRE.statut!=="valide")return 0;
  const p=alertePrefs(MEMBRE),t=new Date(vuLe(MEMBRE));
  return PUB().filter(c=>matchAlerte(c,p)&&new Date(pubLe(c))>t).length;
}
const CAN_SIGNAL=()=>IS_ADMIN||(MEMBRE&&MEMBRE.statut==="valide");
/* ---------- Centre de notifications (cloche) ---------- */
let NOTIFS=[],MES_PUB={};
const NOTIF_JOURS=30;
async function loadNotifs(){
  NOTIFS=[];MES_PUB={};
  if(!MEMBRE||MEMBRE.statut!=="valide")return;
  const me=MEMBRE.user_id,lim=Date.now()-NOTIF_JOURS*864e5;
  const [mp,ds]=await Promise.all([
    sb.rpc("mes_publications").then(r=>r,()=>({error:1})),
    sb.from("discussions").select("id,titre,categorie,auteur,user_id,created_at,masque").order("created_at",{ascending:false}).limit(30).then(r=>r,()=>({error:1}))
  ]);
  if(!mp.error)(mp.data||[]).forEach(x=>MES_PUB[x.chantier_id]=x.publie_le);
  PUB().forEach(c=>{if(c.raw&&c.raw.auteur_id===me&&!MES_PUB[c.id])MES_PUB[c.id]=pubLe(c)});
  const p=alertePrefs(MEMBRE),L=[];
  PUB().forEach(c=>{
    const d=pubLe(c);if(!d||new Date(d)<lim)return;
    if(MES_PUB[c.id])L.push({k:"ok",d:MES_PUB[c.id],ic:"✅",t:`Votre chantier <b>${esc(c.nom)}</b> a été approuvé et publié.`,s:"Partagez-le sur LinkedIn",h:"#/chantier/"+c.id});
    else L.push({k:"ch",d,ic:"🏗️",t:`Nouveau chantier signalé : <b>${esc(c.nom)}</b>`,s:vNom(c.v)+" · "+c.type+(matchAlerte(c,p)?" · correspond à vos alertes":""),al:matchAlerte(c,p),h:"#/chantier/"+c.id});
  });
  Object.entries(MES_PUB).forEach(([id,d])=>{if(new Date(d)>=lim&&!L.some(x=>x.h==="#/chantier/"+id)){const c=CH.find(x=>String(x.id)===String(id));if(c)L.push({k:"ok",d,ic:"✅",t:`Votre chantier <b>${esc(c.nom)}</b> a été approuvé et publié.`,s:"Partagez-le sur LinkedIn",h:"#/chantier/"+c.id})}});
  if(!ds.error)(ds.data||[]).forEach(x=>{if(x.masque||x.user_id===me||new Date(x.created_at)<lim)return;
    L.push({k:"disc",d:x.created_at,ic:"💬",t:`Nouveau sujet dans les Discussions : <b>${esc(x.titre)}</b>`,s:"Par "+(x.auteur||"un membre")+" · "+x.categorie,h:"#/discussion/"+x.id})});
  NOTIFS=L.sort((a,b)=>new Date(b.d)-new Date(a.d)).slice(0,25);
}
function nbNotifs(){const t=new Date(vuLe(MEMBRE||{}));return NOTIFS.filter(n=>new Date(n.d)>t).length}
const NOTIF_CSS=`.notif-panel{position:fixed;right:16px;width:380px;max-width:calc(100vw - 24px);max-height:min(560px,calc(100vh - 90px));display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.18);z-index:1100;overflow:hidden}
.notif-h{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid var(--line);font-size:16px}
.notif-x{background:none;border:0;font-size:16px;cursor:pointer;color:var(--muted);padding:4px 6px}
.notif-list{overflow-y:auto;flex:1}
.notif{display:flex;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);color:var(--ink);text-decoration:none;align-items:flex-start}
.notif:hover{background:var(--bg)}
.notif.neuf{background:var(--accent-soft)}
.notif.neuf .notif-t::after{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--accent);margin-left:6px;vertical-align:middle}
.notif-ic{font-size:20px;line-height:1.2;flex:none}
.notif-t{display:block;font-size:14px;line-height:1.35}
.notif small{display:block;color:var(--muted);font-size:12.5px;margin-top:3px}
.notif-vide{padding:26px 18px;text-align:center;color:var(--muted);font-size:14px;line-height:1.5}
.notif-f{display:block;text-align:center;padding:11px;font-weight:600;color:var(--accent);text-decoration:none;border-top:1px solid var(--line)}
@media (max-width:560px){.notif-panel{right:12px;left:12px;width:auto}}`;
function toggleNotifs(e){
  if(e){e.preventDefault();e.stopPropagation()}
  if(!document.getElementById("notifCss")){const st=document.createElement("style");st.id="notifCss";st.textContent=NOTIF_CSS;document.head.appendChild(st)}
  let pn=$("#notifPanel");
  if(pn){pn.remove();return}
  const t=new Date(vuLe(MEMBRE||{}));
  pn=document.createElement("div");pn.id="notifPanel";pn.className="notif-panel";
  pn.innerHTML=`<div class="notif-h"><b>Notifications</b><button class="notif-x" aria-label="Fermer" onclick="toggleNotifs()">✕</button></div>
   <div class="notif-list">${NOTIFS.length?NOTIFS.map(n=>`<a class="notif ${new Date(n.d)>t?"neuf":""}" href="${n.h}" onclick="toggleNotifs()"><span class="notif-ic">${n.ic}</span><span><span class="notif-t">${n.t}</span><small>${esc(n.s)} · ${esc(ago(n.d))}</small></span></a>`).join(""):`<div class="notif-vide">Aucune notification pour le moment.<br>Vous serez prévenu ici des nouveaux chantiers, de vos publications approuvées et des nouveaux sujets de discussion.</div>`}</div>
   <a class="notif-f" href="#/pour-vous" onclick="toggleNotifs()">🔔 Régler mes alertes chantiers</a>`;
  document.body.appendChild(pn);
  const hd=document.querySelector("header.top");pn.style.top=((hd?hd.getBoundingClientRect().bottom:60)+6)+"px";
  setTimeout(()=>document.addEventListener("click",notifDehors),0);
  marquerVu();
}
function notifDehors(e){const pn=$("#notifPanel");if(!pn){document.removeEventListener("click",notifDehors);return}if(!pn.contains(e.target)&&!e.target.closest(".bell")){pn.remove();document.removeEventListener("click",notifDehors)}}
async function loadAdmin(){
  const [s,d,n,m,o]=await Promise.all([
    sb.from("signalements").select("*").order("created_at",{ascending:false}).limit(500),
    sb.from("demandes").select("*").order("created_at",{ascending:false}).limit(500),
    sb.from("inscriptions").select("*").order("created_at",{ascending:false}).limit(5000),
    sb.from("membres").select("*").order("created_at",{ascending:false}).limit(5000),
    sb.from("offres_emploi").select("*").order("created_at",{ascending:false}).limit(1000)
  ]);
  ADM.sig=s.data||[];ADM.dem=d.data||[];ADM.ins=n.data||[];ADM.mem=m.data||[];ADM.off=o.data||[];
}
async function refresh(){await loadAll();if(IS_ADMIN){await loadAdmin();majApercus()}try{await loadNotifs()}catch(e){NOTIFS=[]}updateNav();}
/* Visiteur sans compte : il voit toutes les rubriques. Accueil, Emploi et Partenaires s'ouvrent librement ;
   les autres lui demandent de s'inscrire, sans quitter la page qu'il lisait. */
const RUB_INSCRITS={chantiers:["tous les chantiers","Les fiches complètes, la carte et les intervenants de chaque chantier au Maroc."],villes:["les chantiers par ville","Casablanca, Rabat, Tanger… tous les chantiers, ville par ville."],entreprises:["l'annuaire des entreprises","Les sociétés du BTP, leur métier, leur ville et leurs chantiers."],discussions:["les discussions","Posez vos questions et échangez avec les professionnels du BTP."]};
const rubFermee=r=>!SESSION&&!!RUB_INSCRITS[r]&&(!ACCESS()||r==="discussions");
function demandeInscription(r){
  const [t,d]=RUB_INSCRITS[r];$("#nav").classList.remove("open");
  openModal(`<h2>Inscrivez-vous pour voir ${t}</h2><p>${d} L'inscription est gratuite.</p>
   <div class="ins-acts"><a class="btn primary lg" href="#/inscription" onclick="closeModal()">S'inscrire</a><a class="btn lg" href="#/connexion" onclick="closeModal()">J'ai déjà un compte</a></div>
   <p class="ins-fin"><button type="button" onclick="closeModal()">Continuer sans m'inscrire</button></p>`);
}
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("nav.main a[data-r]");if(a&&READY&&rubFermee(a.dataset.r)){e.preventDefault();demandeInscription(a.dataset.r)}});
function updateNav(){
  const nM=(ADM.mem||[]).filter(x=>x.statut==="attente").length;
  const n=ADM.sig.filter(s=>s.etat==="nouveau").length+ADM.dem.filter(d=>!d.traite).length+nM+(ADM.off||[]).filter(o=>o.etat==="attente").length;
  $("#navAdmin").hidden=!IS_ADMIN;
  $("#navAdmin").innerHTML="Modération"+(n?` <span class="tag" style="background:var(--accent);color:#fff;padding:1px 7px">${n}</span>`:"");
  const acc=ACCESS();
  $$("nav.main a:not(#navAdmin):not(#navOut):not(#navDisc):not(#navProfil)").forEach(a=>{if(a.dataset.r==="emplois")a.hidden=!OFFRES_SQL;else if(a.dataset.r==="partenaires"||a.dataset.r==="home")a.hidden=false;else a.hidden=(SESSION&&!acc)||(a.dataset.r==="entreprises"&&!ANNUAIRE_ON)});
  const nd=$("#navDisc");if(nd)nd.hidden=SESSION?!(acc&&DISC_MEMBRE()):false;
  $$(".acc-only").forEach(x=>x.hidden=!acc);
  $$(".off-only").forEach(x=>x.hidden=!OFFRES_SQL);
  const fo=$("#ftPlans");if(fo)fo.style.display=OFFRES_MEMBRES?"":"none";
  const fa=$("#ftAnn");if(fa)fa.style.display=ANNUAIRE_ON?"":"none";
  let np=$("#navProfil");if(!np){np=document.createElement("a");np.id="navProfil";np.href="#/profil";np.dataset.r="profil";np.className="nav-sm";np.textContent="Mon profil";$("#navOut").before(np)}
  np.hidden=!(SESSION&&MEMBRE);
  $("#navOut").hidden=!SESSION;
  const plus='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 5v14M5 12h14"/></svg>';
  const menu=`<button class="btn menu-btn" aria-label="Menu" onclick="document.getElementById('nav').classList.toggle('open')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>`;
  let h;
  const nb=nbNotifs();
  const bell=MEMBRE&&MEMBRE.statut==="valide"?`<a class="btn bell" href="#/pour-vous" onclick="toggleNotifs(event)" title="Notifications" aria-label="Notifications${nb?", "+nb+" non lues":""}">🔔${nb?`<span class="n">${nb>99?"99+":nb}</span>`:""}</a>`:"";
  const prof=MEMBRE?`<a class="btn hide-sm" href="#/profil" title="Modifier mon profil">👤 ${esc(String(MEMBRE.nom||"").trim().split(/\s+/)[0]||"Mon profil")}</a>`:"";
  if(CAN_SIGNAL())h=`${bell}${prof}${MEMBRE?"":`<a class="btn hide-sm" href="#/" onclick="logout();return false">Se déconnecter</a>`}<a class="btn primary" href="#/signaler">${plus}<span>Signaler un chantier</span></a>`;
  else if(SESSION)h=`${prof}<a class="btn hide-sm" href="#/" onclick="logout();return false">Se déconnecter</a><a class="btn primary" href="#/">${MEMBRE&&MEMBRE.statut==="refuse"?"Accès refusé":"Compte en attente"}</a>`;
  else h=`<a class="btn hide-sm" href="#/connexion">Se connecter</a><a class="btn primary" href="#/inscription"><span>Inscrivez-vous pour y accéder</span><b class="sm-only">S'inscrire</b></a>`;
  $("#topAct").innerHTML=h+menu;
}

/* ---------- Carte ---------- */
let maps=[];
function makeMap(el,list,center,zoom){
  if(!el)return;
  if(!window.L){el.innerHTML='<div class="map-fallback">La carte (OpenStreetMap) s\'affiche avec une connexion internet.</div>';return}
  const m=L.map(el,{scrollWheelZoom:false}).setView(center,zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(m);
  list.forEach(c=>{
    L.circleMarker(llOf(c),{radius:9,color:"#fff",weight:2,fillColor:STATUTS[c.st].col,fillOpacity:1}).addTo(m)
     .bindPopup(`<div class="pop"><b>${esc(c.nom)}</b>${esc(c.q)}${c.q?", ":""}${esc(vNom(c.v))}<br>${STATUTS[c.st].l} · ${esc(c.type)}<br><a href="#/chantier/${c.id}">Voir la fiche →</a></div>`);
  });
  maps.push(m);
  return m;
}
const legend=`<div class="legend">${Object.values(STATUTS).map(s=>`<span><i style="background:${s.col}"></i>${s.l}</span>`).join("")}</div>`;
const fitTo=(m,l,pad=40)=>{if(m&&l.length>1)m.fitBounds(l.map(llOf),{padding:[pad,pad],maxZoom:13})};

/* ---------- Blocs communs ---------- */
function cardHome(c){return card(c,true)}
function cardBar(c){
  const me=SESSION&&SESSION.user.id, L=LIKES[c.id]||[], liked=me&&L.includes(me), n=NCOM[c.id]||0;
  return `<div class="card-soc" onclick="event.preventDefault();event.stopPropagation()">
   <button type="button" class="${liked?"on":""}" onclick="likeCard(${c.id},this)" aria-label="J'aime">${liked?"♥":"♡"} <span>${L.length||""}</span></button>
   <button type="button" onclick="comCard(${c.id})" aria-label="Commentaires">💬 <span>${n||""}</span></button>
   <button type="button" onclick="openShare(${c.id})" aria-label="Partager">↗ <span>Partager</span></button></div>`;
}
function inviteSignup(){toast("Réservé aux membres : rejoignez la communauté");location.hash=SESSION?"#/":"#/inscription"}
async function likeCard(cid,btn){
  if(!CAN_SIGNAL())return inviteSignup();
  const me=SESSION.user.id, L=LIKES[cid]||[], liked=L.includes(me);
  LIKES[cid]=liked?L.filter(x=>x!==me):[...L,me];
  btn.className=liked?"":"on";btn.innerHTML=`${liked?"♡":"♥"} <span>${LIKES[cid].length||""}</span>`;
  const r=liked?await sb.from("jaimes").delete().eq("chantier_id",cid).eq("user_id",me):await sb.from("jaimes").insert({chantier_id:cid,user_id:me});
  if(r.error){toast("Erreur : "+r.error.message);await loadCounts();route()}
}
let GO_COM=false;
function comCard(cid){GO_COM=true;location.hash="#/chantier/"+cid}
function card(c,soc){
  return `<a class="card" href="#/chantier/${c.id}"><div class="thumb">${imgOr(c.photos[0],c.seed,0,c.nom)}${badge(c.st)}${recentTxt(c)?`<span class="new${isNew(c)?"":" maj"}">${recentTxt(c)}</span>`:""}</div>
   <div class="card-b"><span class="tag" style="align-self:flex-start">${esc(c.type)}</span><h3>${esc(c.nom)}</h3>
   <div class="loc">${pin}${esc(c.q)}${c.q?", ":""}${esc(vNom(c.v))}</div>${IS_ADMIN?`<div class="loc">👁 ${vuesTxt(c)}</div>`:""}
   <div class="card-f"><span>${c.montant!=="n.c."?"<b>"+esc(c.montant)+"</b>":"Montant n.c."}</span><span>${esc(ago(c.updated))}</span></div>${soc?cardBar(c):""}</div></a>`;
}
function adSlot(side){return PUBS_ON?pubBanner(side?"cote":"accueil",null,side):""}
/* ---------- Bannières publicitaires ---------- */
const EMPS={haut:["Accueil · grande bannière en haut","1200 × 250 px"],accueil:["Accueil · au milieu des chantiers","1200 × 200 px"],liste:["Liste des chantiers · toutes les 6 fiches","1200 × 200 px"],
  ville:["Page d'une ville","1200 × 200 px"],cote:["Colonne de côté (liste et fiche chantier)","600 × 500 px"],bas:["Bas de page · toutes les pages","1200 × 200 px"]};
const jour=()=>new Date().toLocaleDateString("sv");
const pubLive=p=>p.actif&&p.debut<=jour()&&(!p.fin||p.fin>=jour());
const pubEtat=p=>!p.actif?"En pause":p.debut>jour()?"Programmée":(p.fin&&p.fin<jour())?"Terminée":"En ligne";
const lienOk=u=>/^https?:\/\//i.test(u||"")?u:"";
function pubBanner(emp,v,side){
  const l=PUBS.filter(p=>p.emplacement===emp&&(emp!=="ville"||p.ville_id===v)&&pubLive(p));
  if(!l.length){
    const t=emp==="ville"&&VILLES[v]?`Touchez les pros du BTP à ${esc(VILLES[v].n)}`:emp==="haut"?"Votre bannière en haut de BTP Direct":"Votre marque ici";
    return `<div class="ad ${side?"side":""}"><span class="lbl">Espace partenaire</span><div class="logo">Vous</div><div><b>${t}</b><p>Fournisseurs, fabricants, loueurs de matériel : touchez les décideurs des chantiers en cours au Maroc.</p></div><a class="btn" href="#/" onclick="openPub();return false">Annoncer ici</a></div>`;
  }
  const p=l[Math.floor(Math.random()*l.length)],u=lienOk(p.lien);
  return `<a class="pubb pubb-${emp}" href="${esc(u||"#/")}" ${u?'target="_blank" rel="noopener sponsored"':""} onclick="pubClic(${+p.id})${u?"":";return false"}"><span class="lbl">Publicité</span><img src="${esc(p.image)}" alt="${esc(p.annonceur)}" loading="lazy"></a>`;
}
function pubClic(id){if(!IS_ADMIN)sb.rpc("pub_clic",{pid:id}).then(()=>{},()=>{})}
function drawPubBas(show){const el=$("#pubBas");if(el)el.innerHTML=show&&PUBS_ON?`<div class="wrap">${pubBanner("bas")}</div>`:""}
function ctaBlock(){
  const wa=waLink("Bonjour BTP Direct, je vous signale un chantier :");
  return `<div class="cta"><div><h2>Vous passez devant un chantier ? Signalez-le.</h2><p>Une photo du panneau (ou un PDF) suffit. Notre équipe vérifie les informations et publie la fiche, avec votre nom si vous le souhaitez.</p>
   <div class="acts"><a class="btn primary lg" href="#/signaler">Signaler un chantier</a>${wa?`<a class="btn wa lg" href="${wa}" target="_blank" rel="noopener">${waI}Par WhatsApp</a>`:""}</div></div>
   <ol class="steps"><li><span class="n">1</span><div><b>Photographiez le panneau</b><span class="muted">photo JPEG ou PDF, ou collez le lien d'un article, d'un post LinkedIn, d'un appel d'offres.</span></div></li>
   <li><span class="n">2</span><div><b>On vérifie</b><span class="muted">Recoupement des intervenants et de la source sous 48 h.</span></div></li>
   <li><span class="n">3</span><div><b>C'est publié</b><span class="muted">Fiche en ligne, carte mise à jour, relais sur LinkedIn.</span></div></li></ol></div>`;
}
const emptyBox=t=>`<div class="empty">${t}<br><a href="#/signaler" style="color:var(--accent);font-weight:600">Vous connaissez un chantier ? Signalez-le.</a></div>`;
const draftNote=()=>"";

/* Classement des contributeurs (accueil + page dédiée) */
const RECOMP=`<div class="top-rec"><b>🎁 Ce que gagnent les meilleurs contributeurs</b><ul><li><b>Mis à l'honneur sur LinkedIn</b> : un post « Contributeur du mois » avec votre photo et votre société.</li><li><b>Un badge</b> Bronze, Argent ou Or, affiché à côté de votre nom dans le classement et sur les chantiers que vous avez partagés.</li><li><b>Votre société « à la une »</b> sur la page d'accueil pendant un mois.</li></ul></div>`;
async function loadAutFiche(cid){
  const el=$("#ficheAut");if(!el)return;
  try{const {data,error}=await sb.rpc("auteur_chantier",{cid});const a=!error&&data&&data[0];if(!a||!$("#ficheAut"))return;
    const nv=NIVEAU(a.r_score);
    el.innerHTML=`<div class="aut-badge">📷 Partagé par <b>${esc(a.r_nom||"un membre")}</b>${a.r_societe?" ("+esc(a.r_societe)+")":""}${nv!=="—"?` <span class="niv">${nv}</span>`:""} · <a href="#/classement">membre contributeur</a></div>`}catch(e){}
}

let TOP_P="mois",TOP_AUTO=true;
const debutMois=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1).toISOString()};
const rangIc=i=>i===0?"🥇":i===1?"🥈":i===2?"🥉":`<span class="top-n">${i+1}</span>`;
async function fetchTop(p,nb){try{const {data,error}=await sb.rpc("classement_contributeurs",{depuis:p==="mois"?debutMois():null,nb});return error?null:(data||[])}catch(e){return null}}
function topRows(L){return L.map((x,i)=>`<div class="top-row"><div class="top-r">${rangIc(i)}</div><div class="top-who"><b>${esc(x.r_nom||"Membre")}</b>${x.r_societe?`<small>${esc(x.r_societe)}</small>`:""}</div><div class="top-nb">${x.r_chantiers} chantier${x.r_chantiers>1?"s":""}</div><div class="top-sc"><b>${x.r_score}</b> pts<small>${NIVEAU(x.r_score)}</small></div></div>`).join("")}
function topSeg(fn){return `<div class="seg"><button type="button" aria-pressed="${TOP_P==="mois"}" onclick="TOP_P='mois';TOP_AUTO=false;${fn}">Ce mois-ci</button><button type="button" aria-pressed="${TOP_P==="tout"}" onclick="TOP_P='tout';TOP_AUTO=false;${fn}">Depuis le début</button></div>`}
async function loadTopCt(){
  const el=$("#topCt");if(!el)return;
  let L=await fetchTop(TOP_P,7);
  if(L===null){el.remove();const h=$(".home-split");if(h&&!OFFRES_SQL)h.classList.remove("with-top");return}
  if(!L.length&&TOP_P==="mois"&&TOP_AUTO){TOP_P="tout";L=await fetchTop("tout",7)||[]}
  if(!$("#topCt"))return;
  el.innerHTML=`<div class="ts-h"><h2>🏆 TOP contributeurs</h2><div class="ts-seg"><button type="button" aria-pressed="${TOP_P==="mois"}" onclick="TOP_P='mois';TOP_AUTO=false;loadTopCt()">Ce mois-ci</button><button type="button" aria-pressed="${TOP_P==="tout"}" onclick="TOP_P='tout';TOP_AUTO=false;loadTopCt()">Depuis le début</button></div></div>
   ${L.length?`<ol class="ts-list">${L.map((x,i)=>`<li><span class="ts-r ${i<3?"m"+(i+1):""}">${i+1}</span><span class="ts-who"><b>${esc(x.r_nom||"Membre")}</b>${x.r_societe?`<small>${esc(x.r_societe)}</small>`:""}</span><span class="ts-pts"><b>${x.r_score}</b><small>pts</small></span></li>`).join("")}</ol>`
     :`<p class="muted ts-empty">${TOP_P==="mois"?"Personne n'est encore classé ce mois-ci : la première place est à prendre !":"Le classement démarre : soyez le premier !"}</p>`}
   <div class="ts-f"><a href="#/classement">Classement complet →</a>${CAN_SIGNAL()?`<a class="btn primary" href="#/signaler">📷 Partager un chantier</a>`:""}</div>`;
}
function vClassement(){
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Classement</div>
   <div class="page-h"><div><h1>🏆 Classement des contributeurs</h1><p>Chaque chantier partagé et publié rapporte des points. Les meilleurs contributeurs sont mis en avant chaque mois.</p></div></div>
   <div class="layout"><aside class="filters"><h3>Comment gagner des points</h3><ul style="margin:0;padding-left:18px;line-height:1.7;font-size:14.5px"><li>Chantier partagé et publié : <b>+10</b></li><li>Premier à le signaler : <b>+5</b></li><li>Intervenants renseignés (architecte, BET, entreprise) : <b>+5</b></li></ul><h3>Niveaux</h3><p style="margin:0;font-size:14.5px;line-height:1.7">🥉 Bronze dès 10 points<br>🥈 Argent dès 100 points<br>🥇 Or dès 250 points</p>${CAN_SIGNAL()?`<a class="btn primary" style="width:100%;margin-top:16px" href="#/signaler">📷 Partager un chantier</a>`:""}<p class="muted" style="font-size:13px;margin:12px 0 0">Seuls les membres qui acceptent que leur nom soit cité apparaissent ici.</p></aside>
   <div><div class="toolbar">${topSeg("route()")}</div><div class="panel top-box" id="topAll"><div class="loading"><div class="spin"></div>Chargement…</div></div><div class="panel" style="margin-top:16px">${RECOMP}</div></div></div></div>`;
}
async function loadClassement(){
  const L=await fetchTop(TOP_P,50);const el=$("#topAll");if(!el)return;
  el.innerHTML=L&&L.length?topRows(L):`<p class="muted" style="margin:12px 0">${L===null?"Le classement n'est pas encore disponible.":"Personne n'est encore classé sur cette période."}</p>`;
}

/* ---------- Discussions ---------- */
const DISC_CATS=["Technique","Prix des matériaux","Appels d'offres","Réglementation","Emploi et partenariats","Autre"];
let DISC_F="",DISC_OK=false;
const DISC_MEMBRE=()=>IS_ADMIN||(MEMBRE&&MEMBRE.statut==="valide");
const discTexte=t=>esc(t||"").replace(/\n/g,"<br>");
async function discDroits(){try{const b=await sb.rpc("peut_lancer_discussion");DISC_OK=!b.error&&!!b.data}catch(e){DISC_OK=IS_ADMIN}}
function discLock(){
  return DISC_OK?`<button class="btn primary" onclick="openSujet()">✍️ Lancer un sujet</button>`:`<p class="muted" style="margin:0">Vous pouvez lire et répondre à tous les sujets.</p>`;
}
function vDiscussions(){
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Discussions</div>
   <div class="page-h"><div><h1>💬 Discussions</h1><p>L'espace d'échange des professionnels du BTP au Maroc : questions techniques, prix des matériaux, appels d'offres, réglementation.</p></div></div>
   <div class="layout"><aside class="filters"><h3>Thèmes</h3><div class="disc-cats"><button type="button" aria-pressed="${!DISC_F}" onclick="DISC_F='';drawDisc()">Tous les thèmes</button>${DISC_CATS.map(k=>`<button type="button" aria-pressed="${DISC_F===k}" onclick="DISC_F=this.dataset.k;drawDisc()" data-k="${esc(k)}">${esc(k)}</button>`).join("")}</div>
    <div class="disc-regles"><h3>Règles</h3><p class="muted" style="font-size:13.5px;margin:0">Restez courtois et professionnel. Pas de publicité ni de démarchage. L'équipe peut masquer un message hors sujet.</p></div></aside>
   <div><div id="discAct" style="margin-bottom:16px"></div><div id="discList"><div class="loading"><div class="spin"></div>Chargement…</div></div></div></div></div>`;
}
let DISC_L=[];
async function loadDiscussions(){
  await discDroits();
  if($("#discAct"))$("#discAct").innerHTML=discLock();
  const {data,error}=await sb.from("discussions").select("*").order("dernier_msg",{ascending:false}).limit(200);
  DISC_L=error?[]:(data||[]);
  if(error&&$("#discList")){$("#discList").innerHTML=`<div class="empty">Les discussions ne sont pas encore disponibles.</div>`;return}
  drawDisc();
}
function drawDisc(){
  const el=$("#discList");if(!el)return;
  $$(".disc-cats button").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.k||"")===DISC_F)));
  const L=DISC_L.filter(d=>!DISC_F||d.categorie===DISC_F);
  el.innerHTML=L.length?L.map(d=>`<a class="disc-item ${d.masque?"masq":""}" href="#/discussion/${d.id}"><div><span class="tag">${esc(d.categorie)}</span>${d.masque?' <span class="tag" style="background:var(--ao-soft);color:var(--ao)">Masqué</span>':""}<h3>${esc(d.titre)}</h3><small>Par <b>${esc(d.auteur||"Membre")}</b>${d.auteur_info?" · "+esc(d.auteur_info):""} · ${esc(ago(d.created_at))}</small></div><div class="disc-n"><b>${d.nb_reponses}</b><small>réponse${d.nb_reponses>1?"s":""}</small><small>${esc(ago(d.dernier_msg))}</small></div></a>`).join("")
   :`<div class="empty">${DISC_F?"Aucun sujet dans ce thème pour le moment.":"Aucun sujet pour le moment. Lancez le premier !"}</div>`;
}
function openSujet(){
  openModal(`<h2>Lancer un sujet</h2><p>Posez une question ou ouvrez un débat utile à la profession.</p><form onsubmit="saveSujet(event)"><div id="sjErr"></div>
   <div class="field"><label for="sjK">Thème</label><select id="sjK">${DISC_CATS.map(k=>`<option>${esc(k)}</option>`).join("")}</select></div>
   <div class="field"><label for="sjT">Titre <span class="req">*</span></label><input id="sjT" required minlength="5" maxlength="160" placeholder="Ex. : Quel prix du rond à béton à Casablanca ce mois-ci ?"></div>
   <div class="field"><label for="sjX">Votre message <span class="req">*</span></label><textarea id="sjX" required maxlength="5000" style="min-height:140px"></textarea></div>
   <button class="btn primary lg" style="width:100%" id="sjB">Publier le sujet</button></form>`);
}
async function saveSujet(e){
  e.preventDefault();const b=$("#sjB");b.disabled=true;
  const {data,error}=await sb.from("discussions").insert({categorie:$("#sjK").value,titre:$("#sjT").value.trim(),texte:$("#sjX").value.trim()}).select("id").single();
  if(error){$("#sjErr").innerHTML=`<div class="err">${/row-level|policy/i.test(error.message)?"Le lancement de sujets est réservé aux membres inscrits.":"Le sujet n'a pas pu être publié. Vérifiez le titre (5 caractères minimum) et réessayez."}</div>`;b.disabled=false;return}
  closeModal();toast("Sujet publié");location.hash="#/discussion/"+data.id;
}
function vDiscussion(){return `<div class="wrap" id="discOne"><div class="loading"><div class="spin"></div>Chargement…</div></div>`}
async function loadDiscussion(id){
  const [d,m]=await Promise.all([sb.from("discussions").select("*").eq("id",id).maybeSingle(),sb.from("discussion_messages").select("*").eq("discussion_id",id).order("created_at",{ascending:true})]);
  const el=$("#discOne");if(!el)return;
  if(d.error||!d.data){el.innerHTML=vNotFound();return}
  const s=d.data,M=m.data||[];
  const adm=(t,x)=>IS_ADMIN?`<button class="btn" style="padding:4px 10px;font-size:13px" onclick="masquerDisc('${t}',${x.id},${!x.masque},${s.id})">${x.masque?"Réafficher":"Masquer"}</button>`:"";
  const msg=(x,first)=>`<div class="disc-msg ${x.masque?"masq":""} ${first?"first":""}"><div class="disc-who"><b>${esc(x.auteur||"Membre")}</b>${x.auteur_info?`<small>${esc(x.auteur_info)}</small>`:""}<small>${esc(ago(x.created_at))}</small>${x.masque?'<span class="tag" style="background:var(--ao-soft);color:var(--ao)">Masqué</span>':""}${adm(first?"discussions":"discussion_messages",x)}</div><div class="disc-txt">${discTexte(x.texte)}</div></div>`;
  el.innerHTML=`<div class="crumbs"><a href="#/">Accueil</a> › <a href="#/discussions">Discussions</a> › ${esc(s.categorie)}</div>
   <div style="max-width:820px"><span class="tag">${esc(s.categorie)}</span><h1 style="margin:10px 0 16px">${esc(s.titre)}</h1>
   ${msg(s,true)}
   <h2 style="font-size:18px;margin:24px 0 10px">${s.nb_reponses} réponse${s.nb_reponses>1?"s":""}</h2>
   ${M.map(x=>msg(x,false)).join("")||'<p class="muted">Soyez le premier à répondre.</p>'}
   ${s.masque&&!IS_ADMIN?"":`<form class="panel" style="margin-top:18px" onsubmit="saveReponse(event,${s.id})"><div class="field" style="margin:0 0 10px"><label for="rpX">Votre réponse</label><textarea id="rpX" required maxlength="3000" style="min-height:100px" placeholder="Partagez votre expérience, un conseil, une info utile…"></textarea></div><button class="btn primary" id="rpB">Répondre</button></form>`}
   <p style="margin-top:18px"><a href="#/discussions">← Toutes les discussions</a></p></div>`;
}
async function saveReponse(e,id){
  e.preventDefault();const b=$("#rpB");b.disabled=true;
  const {error}=await sb.from("discussion_messages").insert({discussion_id:id,texte:$("#rpX").value.trim()});
  if(error){toast("La réponse n'a pas pu être publiée. Réessayez.");b.disabled=false;return}
  toast("Réponse publiée");loadDiscussion(id);
}
async function masquerDisc(t,id,v,sid){
  const {error}=await sb.from(t).update({masque:v}).eq("id",id);
  if(error)return toast("Erreur : "+error.message);
  toast(v?"Masqué : les membres ne le voient plus":"Réaffiché");loadDiscussion(sid);
}

/* ---------- Écrans publics ---------- */
function vHome(){
  const P=PUB();
  const latest=P.slice(0,8);
  const cityKeys=Object.keys(VILLES);
  const byCity=cityKeys.map(k=>({k,n:P.filter(c=>c.v===k).length})).sort((a,b)=>b.n-a.n||VILLES[a.k].o-VILLES[b.k].o);
  const withCh=byCity.filter(c=>c.n);
  const cities=(withCh.length?withCh:byCity.slice(0,10));
  const nCo=new Set(P.flatMap(c=>c.ints.map(i=>i[1]))).size;
  return `${draftNote()}
  <section class="hero"><div class="wrap">
    <div>
      <h1>${titreAccueil()}</h1>
      <p class="lead">Qui construit quoi, où et avec qui. Maître d'ouvrage, architecte, bureau d'études, entreprises : chaque chantier est vérifié et sourcé.</p>
      <form class="citysearch" onsubmit="goSearch(event)">
        <input id="hq" list="dlc" placeholder="Une ville, un quartier, une entreprise…" aria-label="Rechercher">
        <datalist id="dlc">${Object.values(VILLES).map(c=>`<option value="${esc(c.n)}">`).join("")}</datalist>
        <select id="ht" aria-label="Type"><option value="">Tous types</option>${TYPES.map(t=>`<option>${esc(t)}</option>`).join("")}</select>
        <button class="btn primary">Rechercher</button>
      </form>
      <div class="quick">${cities.slice(0,6).map(c=>`<a href="#/ville/${c.k}">${esc(VILLES[c.k].n)}${c.n?" · "+c.n:""}</a>`).join("")}</div>
    </div>
    <div class="hero-card">
      <h3>La communauté BTP Direct</h3>
      <div class="stats">
        <div class="stat" style="grid-column:1/-1"><b>${fmt(P.length)}</b><span>chantiers référencés</span></div>
        <div class="stat"><b>${withCh.length}</b><span>villes couvertes</span></div>
        <div class="stat"><b>${fmt(nCo)}</b><span>entreprises citées</span></div>
      </div>
      <div class="li"><svg viewBox="0 0 24 24" fill="#fff"><rect width="24" height="24" rx="4" fill="#0a66c2"/><path d="M7 10h2v7H7zM8 6.6a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4zM11 10h2v1c.4-.7 1.2-1.2 2.3-1.2 2 0 2.7 1.2 2.7 3.2v4h-2v-3.6c0-1-.2-1.8-1.2-1.8s-1.4.8-1.4 1.8V17h-2z" fill="#fff"/></svg><span>Chaque nouveau chantier est relayé sur LinkedIn.</span></div>
    </div>
  </div></section>

  ${offEncart("mob")}
  ${PUBS_ON?`<section class="blk" style="padding-bottom:0"><div class="wrap">${pubBanner("haut")}</div></section>`:""}

  ${uneBloc()}
  <section class="blk"><div class="wrap">
    <div class="sec-h"><div><h2>La carte des chantiers</h2><p>Cliquez sur un point pour ouvrir la fiche.</p></div><a class="more" href="#/chantiers">Voir la liste complète →</a></div>
    <div class="mapbox"><div class="map" id="map1"></div>${legend}</div>
  </div></section>

  <section class="blk" style="padding-top:0"><div class="wrap home-split ${SESSION||OFFRES_SQL?"with-top":""}"><div>
    <div class="sec-h"><div><h2>Derniers chantiers ajoutés</h2><p>Vérifiés par l'équipe avant publication.</p></div><a class="more" href="#/chantiers">Tous les chantiers →</a></div>
    ${(()=>{const k=SESSION||OFFRES_SQL?3:4;return latest.length?(PUBS_ON?`<div class="grid">${latest.slice(0,k).map(cardHome).join("")}</div>
    <div style="margin:22px 0">${adSlot()}</div>
    ${latest.length>k?`<div class="grid">${latest.slice(k,2*k).map(cardHome).join("")}</div>`:""}`:`<div class="grid">${latest.slice(0,2*k).map(cardHome).join("")}</div>`):emptyBox("Les premiers chantiers arrivent très bientôt.")})()}
  </div>${SESSION||OFFRES_SQL?`<div class="home-cote">${SESSION?`<aside class="top-side" id="topCt"><div class="loading"><div class="spin"></div></div></aside>`:""}${offEncart("cote")}</div>`:""}</div></section>

  ${offBloc()}
  ${mpListe().length?`<section class="blk" style="padding-top:0"><div class="wrap">
    <div class="sec-h"><div><h2>Marchés publics attribués</h2><p>Qui a gagné, et pour quel chantier.</p></div><a class="more" href="#/marches-publics">Tous les marchés →</a></div>
    <div class="grid">${mpListe().slice(0,4).map(cardHome).join("")}</div>
  </div></section>`:""}

  <section class="blk" style="padding-top:0"><div class="wrap">
    <div class="sec-h"><div><h2>Parcourir par ville</h2></div><a class="more" href="#/villes">Toutes les villes →</a></div>
    <div class="cities">${cities.map(c=>`<a class="city" href="#/ville/${c.k}"><div><b>${esc(VILLES[c.k].n)}</b><small>${esc(VILLES[c.k].r)}</small></div><span class="n">${c.n}</span></a>`).join("")}</div>
  </div></section>

  <section class="blk" style="padding-top:0"><div class="wrap">${partBande()}${ctaBlock()}</div></section>`;
}

let F={types:new Set(),st:new Set(),tri:"recent",view:"liste",q:""};
function matchQ(c,q){
  if(!q)return true;
  const hay=norm([c.nom,c.q,vNom(c.v),c.type,c.desc,...c.ints.map(i=>CO[i[1]]?.n)].join(" "));
  return norm(q).split(/\s+/).every(w=>hay.includes(w));
}
function vList(cityKey){
  const city=cityKey?VILLES[cityKey]:null;
  const base=PUB().filter(c=>!cityKey||c.v===cityKey);
  const cnt=(k,v)=>base.filter(c=>c[k]===v).length;
  return `${draftNote()}<div class="wrap">
   <div class="crumbs"><a href="#/">Accueil</a> › ${city?`<a href="#/villes">Villes</a> › ${esc(city.n)}`:"Tous les chantiers"}</div>
   <div class="page-h"><div><h1>${city?"Chantiers à "+esc(city.n):"Tous les chantiers"}</h1><p>${city?esc(city.r)+" · ":""}<span id="nres">${base.length}</span> chantiers référencés${F.q?` · recherche « ${esc(F.q)} » <a href="#/" onclick="F.q='';route();return false" style="color:var(--accent)">effacer</a>`:""}</p></div>
    ${city?`<select class="btn" onchange="location.hash='#/ville/'+this.value" aria-label="Changer de ville">${Object.entries(VILLES).map(([k,c])=>`<option value="${k}" ${k===cityKey?"selected":""}>${esc(c.n)}</option>`).join("")}</select>`:""}</div>
   ${city&&PUBS_ON?`<div style="margin:0 0 20px">${pubBanner("ville",cityKey)}</div>`:""}
   <div class="layout">
    <aside class="filters">
     <h3>Statut</h3>${Object.entries(STATUTS).map(([k,s])=>`<label class="opt"><input type="checkbox" data-f="st" value="${k}" ${F.st.has(k)?"checked":""}><span class="badge ${s.c}">${s.l}</span><span class="c">${cnt("st",k)}</span></label>`).join("")}
     <h3>Type de chantier</h3>${TYPES.filter(t=>cnt("type",t)||F.types.has(t)).map(t=>`<label class="opt"><input type="checkbox" data-f="types" value="${esc(t)}" ${F.types.has(t)?"checked":""}>${esc(t)}<span class="c">${cnt("type",t)}</span></label>`).join("")||'<p class="muted" style="font-size:13px;margin:0">Aucun chantier pour le moment.</p>'}
     ${!city?`<h3>Ville</h3><select onchange="if(this.value)location.hash='#/ville/'+this.value"><option value="">Toutes les villes</option>${Object.entries(VILLES).map(([k,c])=>`<option value="${k}">${esc(c.n)}</option>`).join("")}</select>`:""}
     <h3>Montant</h3><label class="opt"><input type="checkbox" id="fMont">Marchés publics uniquement</label>
     ${PUBS_ON?`<div style="margin-top:16px">${adSlot(true)}</div>`:""}
    </aside>
    <div>
     <div class="toolbar">
      <div class="seg" id="segV"><button data-v="liste" aria-pressed="${F.view==="liste"}">Liste</button><button data-v="carte" aria-pressed="${F.view==="carte"}">Carte</button></div>
      <label class="muted" style="font-size:14px">Trier par <select id="tri" style="border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:var(--surface)"><option value="recent">Plus récents</option><option value="vues">Plus consultés</option><option value="av">Avancement</option></select></label>
     </div>
     <div id="res"></div>
    </div>
   </div></div>`;
}
function bindList(cityKey){
  const city=cityKey?VILLES[cityKey]:null;
  const draw=()=>{
    maps.forEach(m=>m.remove());maps=[];
    let l=PUB().filter(c=>(!cityKey||c.v===cityKey)&&(!F.types.size||F.types.has(c.type))&&(!F.st.size||F.st.has(c.st))&&(!$("#fMont").checked||c.pub)&&matchQ(c,F.q));
    l.sort((a,b)=>F.tri==="vues"?b.vues-a.vues:F.tri==="av"?b.av-a.av:rangCmp(a,b));
    $("#nres").textContent=l.length;
    const r=$("#res");
    if(!l.length){r.innerHTML=emptyBox("Aucun chantier ne correspond pour le moment.");return}
    if(F.view==="carte"){r.innerHTML=`<div class="mapbox"><div class="map" id="map2" style="height:560px"></div>${legend}</div>`;
      fitTo(makeMap($("#map2"),l,city?city.ll:[32.4,-6.6],city?city.z:6),l);}
    else{const hasPub=PUBS.some(p=>p.emplacement==="liste"&&pubLive(p));
      r.innerHTML=`<div class="grid">${l.map((c,i)=>card(c)+(PUBS_ON&&(i+1)%6===0&&i<l.length-1&&(hasPub||i===5)?`<div class="pub-row">${pubBanner("liste")}</div>`:"")).join("")}</div>`;}
  };
  $$(".filters input[data-f]").forEach(i=>i.onchange=()=>{const s=F[i.dataset.f];i.checked?s.add(i.value):s.delete(i.value);draw()});
  $("#fMont").onchange=draw;
  $("#tri").value=F.tri;$("#tri").onchange=e=>{F.tri=e.target.value;draw()};
  $("#segV").onclick=e=>{const b=e.target.closest("button");if(!b)return;F.view=b.dataset.v;$$("#segV button").forEach(x=>x.setAttribute("aria-pressed",x===b));draw()};
  draw();
}

function vVilles(){
  const P=PUB();
  const list=Object.entries(VILLES).map(([k,c])=>({k,c,n:P.filter(x=>x.v===k).length})).sort((a,b)=>b.n-a.n||a.c.o-b.c.o);
  return `${draftNote()}<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Villes</div>
   <div class="page-h"><div><h1>Chantiers par ville</h1><p>${list.filter(x=>x.n).length} villes avec des chantiers référencés.</p></div></div>
   <div class="mapbox" style="margin-bottom:22px"><div class="map" id="map1"></div>${legend}</div>
   <div class="cities">${list.map(({k,c,n})=>`<a class="city" href="#/ville/${k}"><div><b>${esc(c.n)}</b><small>${esc(c.r)}</small></div><span class="n">${n}</span></a>`).join("")}</div></div>`;
}

function vDetail(id){
  const c=CH.find(x=>x.id==id); if(!c||(!c.publie&&!IS_ADMIN)) return vNotFound();
  const city=VILLES[c.v]||{n:"",r:""};
  const phases=c.st==="ao"?[["Annonce du projet","done"],["Appel d'offres en cours","now"],["Attribution",""],["Démarrage des travaux",""],["Livraison",""]]
   :c.st==="cours"?[["Appel d'offres / consultation","done"],["Démarrage des travaux · "+c.debut,"done"],["Travaux en cours · "+c.av+" %","now"],["Livraison prévue · "+c.fin,""]]
   :[["Démarrage des travaux · "+c.debut,"done"],["Travaux","done"],["Réception · "+c.fin,"done"]];
  const similar=PUB().filter(x=>x.id!==c.id&&(x.v===c.v||x.type===c.type)).slice(0,3);
  const ph=c.photos, n=ph.length;
  const cap=c.src.d?`Photo · ${esc(c.src.d)}`:"Photo";
  let gal;
  if(!n) gal=`<div class="gallery"><div>${scene(c.seed,0)}<span class="cap">Illustration · photo à venir</span></div><div>${scene(c.seed,1)}</div><div>${scene(c.seed,2)}</div></div>`;
  else if(n===1) gal=`<div class="gallery g1"><div><img src="${esc(ph[0])}" alt="${esc(c.nom)}" onclick="openLb(${c.id},0)"><span class="cap">${cap}</span></div></div>`;
  else if(n===2) gal=`<div class="gallery g2"><div><img src="${esc(ph[0])}" alt="${esc(c.nom)}" onclick="openLb(${c.id},0)"><span class="cap">${cap}</span></div><div><img src="${esc(ph[1])}" alt="" onclick="openLb(${c.id},1)"></div></div>`;
  else gal=`<div class="gallery"><div><img src="${esc(ph[0])}" alt="${esc(c.nom)}" onclick="openLb(${c.id},0)"><span class="cap">${cap}</span></div><div><img src="${esc(ph[1])}" alt="" onclick="openLb(${c.id},1)"></div><div><img src="${esc(ph[2])}" alt="" onclick="openLb(${c.id},2)">${n>3?`<span class="cnt">+ ${n-3} photo${n>4?"s":""}</span>`:""}</div></div>`;
  const avecContact=OFFRES_MEMBRES||(SESSION&&c.ints.some(i=>CO[i[1]].tel&&!CO[i[1]].masque));
  return `<div class="wrap">
   <div class="crumbs"><a href="#/">Accueil</a> › <a href="#/ville/${c.v}">${esc(city.n)}</a> › ${esc(c.nom)}</div>
   ${!c.publie?`<div class="draft" style="margin-bottom:12px">Brouillon : cette fiche n'est pas visible du public. <a href="#/admin/edit/${c.id}">Modifier</a></div>`:IS_ADMIN?`<div style="text-align:right;margin-bottom:8px"><a class="btn" href="#/admin/edit/${c.id}">✎ Modifier cette fiche</a></div>`:""}
   ${gal}
   ${canPhotoP(c)&&n>1?`<p style="margin:-6px 0 14px;font-size:14px"><a href="#/" onclick="openPhotoP(${c.id});return false" style="color:var(--accent);font-weight:600">⭐ Choisir la photo principale</a> <span class="muted">(celle qui s'affiche sur la carte du chantier)</span></p>`:""}
   <div class="detail">
    <div>
     <div class="d-h">${badge(c.st)}<span class="tag">${esc(c.type)}</span>${c.pub?'<span class="tag" style="background:var(--fini-soft);color:var(--fini)">Marché public</span>':'<span class="tag">Projet privé</span>'}${recentTxt(c)?`<span class="tag tag-maj">${recentTxt(c)}</span>`:""}</div>
     <h1>${esc(c.nom)}</h1>
     <p class="sub">${pin.replace("<svg",'<svg width="16" height="16"')}${esc(c.q)}${c.q?", ":""}${esc(city.n)} · ${esc(city.r)} · Mis à jour ${esc(ago(c.updated))}${IS_ADMIN?` · <b>${vuesTxt(c)}</b> (visible par l'administrateur seulement)`:""}</p>
     <div id="ficheAut"></div>
     <div class="facts">
      <div class="fact"><span>Montant</span><b>${esc(c.montant)}</b></div>
      <div class="fact"><span>Démarrage</span><b>${esc(c.debut)}</b></div>
      <div class="fact"><span>${c.st==="fini"?"Livré":"Livraison"}</span><b>${esc(c.fin)}</b></div>
      <div class="fact"><span>Surface / taille</span><b>${esc(c.surf)}</b></div>
      <div class="fact"><span>Gabarit</span><b>${esc(c.niv)}</b></div>
     </div>
     ${mpPanel(c)}
     ${c.desc?`<div class="panel"><h2>Le projet</h2><p style="margin:0;white-space:pre-line">${esc(c.desc)}</p></div>`:""}
     <div class="panel" id="social" data-cid="${c.id}"><div class="social-bar"><button class="sbtn" disabled>♡ J'aime</button><button class="sbtn" disabled>💬 Commenter</button><button class="sbtn" onclick="openShare(${c.id})">↗ Partager</button></div></div>
     <div class="panel"><h2>Intervenants</h2>
      ${c.ints.length?`<table class="ints"><thead><tr><th>Rôle</th><th>Société</th>${avecContact?`<th class="c-contact">Contact</th>`:""}</tr></thead><tbody>
      ${c.ints.map(([r,id])=>`<tr><td class="role">${esc(r)}</td><td>${CO[id].masque&&!IS_ADMIN?`<b>${esc(CO[id].n)}</b>`:`<a href="#/entreprise/${esc(id)}">${esc(CO[id].n)}</a>`} ${CO[id].ver?`<span class="ver" title="Profil vérifié">${verI}</span>`:""}</td>${avecContact?`<td class="c-contact">${CO[id].tel&&SESSION&&!CO[id].masque?`<a href="#/entreprise/${esc(id)}" style="font-weight:600">Voir le contact</a>`:OFFRES_MEMBRES?`<button class="lock" onclick="openContact(${c.id},'${esc(id)}')">${lockI}<span class="blur">+212 6 •• •• •• ••</span></button>`:""}</td>`:""}</tr>`).join("")}
      </tbody></table>`:'<p class="muted" style="margin:0">Intervenants en cours d\'identification.</p>'}
      <p class="muted" style="font-size:13px;margin:12px 0 0">Vous êtes intervenant sur ce chantier et n'apparaissez pas ? <a href="#/" onclick="openCorrection(${c.id},true);return false" style="color:var(--accent);font-weight:600">Ajoutez votre société</a></p>
     </div>
     <div class="panel" id="etapes"><h2>Avancement</h2><ul class="timeline">${phases.map(([t,s])=>`<li class="${s}">${esc(t)}</li>`).join("")}</ul></div>
     <div class="panel"><h2>Localisation</h2><div class="mapbox"><div class="map sm" id="map1"></div></div><p class="muted" style="font-size:13px;margin:8px 0 0">Position approximative, ${esc(c.q)}${c.q?", ":""}${esc(city.n)}.</p></div>
     <div class="panel"><h2>Source</h2>
      <div class="source"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3h7v7M21 3l-9 9M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/></svg><div><b>${esc(c.src.t||"Source BTP Direct")}</b><br>${esc(c.src.by)}${c.src.by&&c.src.d?" · ":""}${esc(c.src.d)}${c.src.url&&/^https?:\/\//i.test(c.src.url)?`<br><a href="${esc(c.src.url)}" target="_blank" rel="noopener nofollow" style="color:var(--brand);font-weight:600">Consulter la source ↗</a>`:""}<br><span class="muted">Vérifié par l'équipe BTP Direct avant publication.</span></div></div>
      <p class="muted" style="font-size:13px;margin:12px 0 0">Une information est inexacte ? <a href="#/" onclick="openCorrection(${c.id});return false" style="color:var(--accent);font-weight:600">Proposer une correction</a></p>
     </div>
    </div>
    <aside>
     ${c.ints.filter(i=>i[0]!=="Sous-traitant"&&i[0]!=="Fournisseur").length?`<div class="panel" style="padding:4px;background:var(--panel);border:0">
      <div class="panneau-in">
       <div class="panneau-h"><strong>${esc(c.nom)}</strong><span class="ar">لوحة الورش</span></div>
       ${c.ints.filter(i=>i[0]!=="Sous-traitant"&&i[0]!=="Fournisseur").map(([r,id])=>`<div class="prow"><i>${esc(r)}</i><span>${esc(CO[id].n)}</span></div>`).join("")}
       <div class="prow"><i>Délai</i><span>${esc(c.debut)} → ${esc(c.fin)}</span></div>
      </div>
     </div>`:""}
     ${canVisuel(c)?`<div class="panel" style="border:2px solid #0a66c2"><h2>Partager sur LinkedIn</h2><p class="muted" style="font-size:14px;margin:0 0 12px">${IS_ADMIN?"Créez l'image LinkedIn de ce chantier, avec le nom du membre qui l'a partagé.":"Votre chantier est publié ! Créez une image aux couleurs de BTP Direct, avec votre nom et votre photo."}</p><button class="btn primary" style="width:100%" onclick="openVisuel(${c.id})">🎨 Créer mon visuel LinkedIn</button></div>`:""}
     <div class="panel"><h2>Suivre ce chantier</h2><p class="muted" style="font-size:14px;margin:0 0 12px">Recevez une alerte à chaque mise à jour (attribution, avancement, livraison).</p>
      <div class="share"><button class="btn" onclick="openAlerte(${c.id})">🔔 Suivre</button><button class="btn" onclick="openShare(${c.id})">Partager</button></div></div>
     ${PUBS_ON?`<div style="margin-top:16px">${adSlot(true)}</div>`:""}
    </aside>
   </div>
   ${similar.length?`<section class="blk"><div class="sec-h"><h2>Chantiers similaires</h2></div><div class="grid">${similar.map(card).join("")}</div></section>`:""}
  </div>`;
}

const chOf=id=>PUB().filter(c=>c.ints.some(i=>i[1]===id));
function vCompany(id){
  const co=CO[id]; if(!co||(co.masque&&!IS_ADMIN)) return vNotFound();
  const list=chOf(id);
  const roles=[...new Set(list.flatMap(c=>c.ints.filter(i=>i[1]===id).map(i=>i[0])))];
  const villes=[...new Set(list.map(c=>vNom(c.v)))];
  return `${draftNote()}<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › ${ANNUAIRE_ON?`<a href="#/entreprises">Annuaire</a>`:`<a href="#/chantiers">Tous les chantiers</a>`} › ${esc(co.n)}</div>
   <div class="co-h">${coLogo(id)}<div><h1>${esc(co.n)} ${co.ver?`<span class="ver">${verI}Profil vérifié</span>`:""}</h1>
    <div class="meta"><span>${esc(co.k)}</span>${co.v&&VILLES[co.v]?`<span>Siège : ${esc(vNom(co.v))}</span>`:""}${co.since?`<span>Depuis ${esc(co.since)}</span>`:""}${co.eff?`<span>${esc(co.eff)} salariés</span>`:""}</div>
    ${co.spec?`<p style="margin:8px 0 0">${esc(co.spec)}</p>`:""}
    ${lienOk(co.site)||lienOk(co.li)?`<div class="co-links">${lienOk(co.site)?`<a class="btn" href="${esc(co.site)}" target="_blank" rel="noopener nofollow">Site web ↗</a>`:""}${lienOk(co.li)?`<a class="btn" href="${esc(co.li)}" target="_blank" rel="noopener nofollow">LinkedIn ↗</a>`:""}</div>`:""}</div>
    <div class="acts">${IS_ADMIN?`<button class="btn" onclick="editCo('${esc(id)}')">✎ Modifier</button>`:""}${(co.tel&&SESSION)||OFFRES_MEMBRES?`<button class="btn primary" onclick="${co.tel&&SESSION?`document.getElementById('coCoord').scrollIntoView({behavior:'smooth',block:'center'})`:`openContact(null,'${esc(id)}')`}">${co.tel&&SESSION?"Voir les coordonnées":"Obtenir le contact"}</button>`:""}</div></div>
   <div class="co-stats">
    <div class="fact"><span>Chantiers référencés</span><b>${list.length}</b></div>
    <div class="fact"><span>En cours</span><b>${list.filter(c=>c.st==="cours").length}</b></div>
    <div class="fact"><span>Terminés</span><b>${list.filter(c=>c.st==="fini").length}</b></div>
    <div class="fact"><span>Villes</span><b>${villes.length}</b></div>
   </div>
   ${co.full?"":`<div class="claim"><div><b>C'est votre entreprise ?</b><p>Votre entreprise est déjà vue sur BTP Direct. Complétez votre fiche pour qu'on puisse vous contacter : logo, présentation, références, liens, badge vérifié et coordonnées visibles par tous les membres${ANNUAIRE_ON?", et votre place dans l'annuaire":""}.</p></div><button class="btn brand" onclick="openClaim('${esc(id)}')">Compléter ma fiche</button></div>`}
   <div class="detail" style="margin-top:0">
    <div>
     <div class="sec-h"><div><h2>Ses chantiers</h2>${roles.length?`<p>Rôles : ${esc(roles.join(", "))}</p>`:""}</div></div>
     ${list.length?`<div class="grid">${list.map(card).join("")}</div>`:'<div class="empty">Aucun chantier publié pour le moment.</div>'}
    </div>
    <aside>
     <div id="coPriv"></div>
     ${co.d?`<div class="panel"><h2>À propos</h2><p style="margin:0;font-size:14px;white-space:pre-line">${esc(co.d)}</p></div>`:""}
     ${co.real?`<div class="panel"><h2>Références</h2><p style="margin:0;font-size:14px;white-space:pre-line">${esc(co.real)}</p></div>`:""}
     <div class="panel"><h2>Implantation</h2><div class="mapbox"><div class="map sm" id="map1" style="height:220px"></div></div></div>
     ${co.tel&&SESSION?`<div class="panel" id="coCoord"><h2>Coordonnées</h2><div class="loading"><div class="spin"></div></div></div>`:!OFFRES_MEMBRES?"":`<div class="panel contact-box"><h2>Coordonnées</h2>
      <div class="lockrow"><span>Téléphone</span><span class="lock">${lockI}<span class="blur">+212 5 •• •• •• ••</span></span></div>
      <div class="lockrow"><span>E-mail</span><span class="lock">${lockI}<span class="blur">contact@••••••.ma</span></span></div>
      <div class="lockrow"><span>Dirigeant</span><span class="lock">${lockI}<span class="blur">M. •••••• ••••••</span></span></div>
      <button class="btn primary" onclick="openContact(null,'${esc(id)}')">Débloquer les coordonnées</button></div>`}
    </aside>
   </div></div>`;
}

/* Récompense du contributeur du mois : sa société en avant sur l'accueil */
function uneBloc(){
  const l=Object.keys(CO).filter(id=>!CO[id].masque&&uneCo(CO[id].raw));
  return l.length?`<section class="blk" style="padding-bottom:0"><div class="wrap"><div class="co-une" style="margin:0"><h2 style="font-size:19px;margin:6px 0 12px">⭐ À la une</h2><div class="co-list">${l.map(id=>`<a class="co-item" href="#/entreprise/${esc(id)}">${coLogo(id)}<div><b>${esc(CO[id].n)} ${CO[id].ver?`<span class="ver">${verI}</span>`:""}</b><small>${esc(CO[id].k||"")}${CO[id].v&&VILLES[CO[id].v]?" · "+esc(vNom(CO[id].v)):""} · Contributeur du mois</small></div></a>`).join("")}</div></div></div></section>`:"";
}
function vCompanies(){
  const n=id=>chOf(id).length;
  const ids=Object.keys(CO).filter(id=>!CO[id].masque&&CO[id].full); /* seulement les entreprises qui ont la fiche complète */
  const cats=[...ROLES,...new Set(ids.map(id=>CO[id].k).filter(k=>!ROLES.includes(k)))];
  const groups=cats.map(r=>[r,ids.filter(id=>CO[id].k===r)]).filter(g=>g[1].length);
  const today=new Date().toISOString().slice(0,10),une=ids.filter(id=>{const u=(CO[id].raw||{}).une_jusqu;return u&&u>=today});
  const plural=r=>r.startsWith("Maître d'ouvrage")?r.replace("Maître","Maîtres"):r.replace(/^(\S+)/,"$1s").replace("Bureaus","Bureaux");
  return `${draftNote()}<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Annuaire</div>
   <div class="page-h"><div><h1>Annuaire des entreprises</h1><p>Maîtres d'ouvrage, architectes, bureaux d'études, entreprises : chaque société a son profil, ses références et ses chantiers.</p></div></div>
   ${groups.length?`<div class="co-filtres"><input id="cfQ" type="search" placeholder="Rechercher une société, une spécialité…" oninput="filtreCo()"><select id="cfK" onchange="filtreCo()"><option value="">Tous les métiers</option>${groups.map(([r])=>`<option value="${esc(r)}">${esc(r)}</option>`).join("")}</select><select id="cfV" onchange="filtreCo()"><option value="">Toutes les villes</option>${Object.entries(VILLES).filter(([k])=>ids.some(id=>CO[id].v===k)).map(([k,c])=>`<option value="${k}">${esc(c.n)}</option>`).join("")}</select></div><p class="muted" id="cfN" style="font-size:13.5px"></p>`:""}
   ${une.length?`<div class="co-une"><h2 style="font-size:19px;margin:6px 0 12px">⭐ À la une</h2><div class="co-list">${une.map(id=>`<a class="co-item" href="#/entreprise/${esc(id)}">${coLogo(id)}<div><b>${esc(CO[id].n)} ${CO[id].ver?`<span class="ver">${verI}</span>`:""}</b><small>${esc(CO[id].k||"")}${CO[id].v&&VILLES[CO[id].v]?" · "+esc(vNom(CO[id].v)):""} · Contributeur du mois</small></div></a>`).join("")}</div></div>`:""}
   ${groups.length?groups.map(([r,ids])=>`<div class="co-grp"><h2 style="font-size:19px;margin:22px 0 12px">${esc(plural(r))}</h2><div class="co-list">${ids.map(id=>`<a class="co-item" href="#/entreprise/${esc(id)}" data-k="${esc(CO[id].k)}" data-v="${esc(CO[id].v||"")}" data-n="${esc(norm([CO[id].n,CO[id].spec,CO[id].real].join(" ")))}">${coLogo(id)}<div><b>${esc(CO[id].n)} ${CO[id].ver?`<span class="ver">${verI}</span>`:""}</b><small>${CO[id].v&&VILLES[CO[id].v]?esc(vNom(CO[id].v))+" · ":""}${n(id)?`${n(id)} chantier${n(id)>1?"s":""}`:"Profil complet"}</small></div></a>`).join("")}</div></div>`).join(""):'<div class="empty">Les premières entreprises arrivent bientôt.</div>'}
  </div>`;
}

/* ---------- Signaler un chantier ---------- */
let SIG_POS=null;
function vSignal(){
  SIG_POS=null;SIG_PH=[];SIG_LECT++;
  const wa=waLink("Bonjour BTP Direct, je vous signale un chantier. Voici la photo du panneau et la localisation :");
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Signaler un chantier</div>
   <div class="page-h"><div><h1>Signaler un chantier</h1><p>Chaque signalement est vérifié par l'équipe avant publication, en général sous 48 h.</p></div></div>
   <div class="form-wrap">
    <form class="form" id="sigForm" onsubmit="submitSignal(event)">
     <div id="sigErr"></div>
     <h2>1. Photos du chantier <span class="muted" style="font-family:var(--f-body);font-weight:500;font-size:14px">(jusqu'à 4)</span></h2>
     <label class="drop" id="sDrop" style="border-color:var(--accent);background:#fffdf5;padding:24px 22px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="1"/><path d="M7 16v4M17 16v4M7 8h10M7 12h6"/></svg><b style="font-size:17px">Ajoutez jusqu'à 4 photos</b><br>Le panneau de chantier, la maquette ou des photos de l'avancement des travaux. JPEG, PNG ou PDF.<input type="file" id="sPh" accept="image/*,application/pdf,.pdf" multiple onchange="sigAjout(this)"></label>
     <div class="thumbs" id="sThumbs"></div><p class="muted" id="sThumbsH" style="font-size:12.5px;margin:6px 0 0" hidden>Cliquez sur une photo pour en faire la <b>photo principale</b> du chantier (sinon, c'est le panneau).</p>
     <div id="sAuto"><p class="muted" style="font-size:13px;margin:8px 0 0">📸 <b>Commencez par le panneau, photographié de face et de près</b>, bien net. Le site le repère parmi vos photos et remplit automatiquement le nom du projet et les intervenants (panneau en français ou en arabe). Vous pourrez les vérifier.</p></div>
     <h2>2. Le chantier</h2>
     <div class="field"><label for="sNom">Nom ou description du projet</label><input id="sNom" required minlength="2" maxlength="300" placeholder="Ex. : Immeuble R+8 boulevard Zerktouni"></div>
     <div class="row">
      <div class="field"><label for="sType">Type</label><select id="sType">${TYPES.map(t=>`<option>${esc(t)}</option>`).join("")}</select></div>
      <div class="field"><label for="sVille">Ville</label><select id="sVille">${Object.entries(VILLES).map(([k,c])=>`<option value="${k}">${esc(c.n)}</option>`).join("")}</select></div>
     </div>
     <div class="field"><label for="sQ">Quartier ou adresse <span class="hint">(ou position GPS)</span></label><div style="display:flex;gap:8px"><input id="sQ" maxlength="300" placeholder="Ex. : Maârif, angle rue X"><button type="button" class="btn" onclick="getPos(this)">📍 Ma position</button></div></div>
     <div class="field"><span class="lab">Statut</span><div class="radios">${Object.entries(STATUTS).map(([k,s],i)=>`<label><input type="radio" name="st" value="${k}" ${i===1?"checked":""}>${s.l}</label>`).join("")}<label><input type="radio" name="st" value="">Je ne sais pas</label></div></div>
     <h2>3. Source <span class="muted" style="font-family:var(--f-body);font-weight:500;font-size:14px">(facultatif)</span></h2>
     <div class="field"><label for="sSrc">Lien vers une source <span class="hint">(article, post LinkedIn, avis d'appel d'offres)</span></label><input id="sSrc" type="url" maxlength="1000" placeholder="https://"></div>
     <h2>4. Intervenants <span class="muted" style="font-family:var(--f-body);font-weight:500;font-size:14px">(facultatif)</span></h2>
     <div class="row">${["Maître d'ouvrage","Architecte","Bureau d'études","Entreprise générale"].map((r,i)=>`<div class="field"><label for="sI${i}">${r}</label><input id="sI${i}" data-role="${esc(r)}" maxlength="200" placeholder="Nom de la société"></div>`).join("")}</div>
     <div class="row" id="sIx"></div>
     <div class="field"><label for="sNote">Autres informations</label><textarea id="sNote" maxlength="5000" placeholder="Montant, dates, sous-traitants, avancement…"></textarea></div>
     <h2>5. Vous</h2>
     <div class="row"><div class="field"><label for="sName">Nom</label><input id="sName" maxlength="200" placeholder="Prénom Nom" value="${esc(MEMBRE&&MEMBRE.nom||"")}"></div><div class="field"><label for="sTel">Téléphone ou e-mail</label><input id="sTel" maxlength="200" placeholder="Pour vous recontacter si besoin" value="${esc(MEMBRE&&(MEMBRE.telephone||MEMBRE.email)||"")}"></div></div>
     <label class="check"><input type="checkbox" id="sCite" checked>Citer mon nom comme contributeur sur la fiche publiée</label>
     <button class="btn primary lg" style="width:100%" id="sBtn">Envoyer pour vérification</button>
    </form>
    <aside>
     ${wa?`<div class="side-box wa-box"><h3>Plus rapide : WhatsApp</h3><p>Envoyez simplement la photo du panneau et la localisation. On s'occupe du reste.</p>
      <a class="btn wa lg" href="${wa}" target="_blank" rel="noopener">${waI}Envoyer sur WhatsApp</a></div>`:""}
     <div class="side-box"><h3>Comment c'est vérifié</h3>
      <ol class="steps"><li><span class="n">1</span><div><b>Réception</b><span class="muted">Le signalement arrive dans la file de modération.</span></div></li>
      <li><span class="n">2</span><div><b>Recoupement</b><span class="muted">Panneau, autorisation, presse, contact des intervenants.</span></div></li>
      <li><span class="n">3</span><div><b>Publication</b><span class="muted">La fiche est mise en ligne avec sa source et relayée sur LinkedIn.</span></div></li></ol></div>
     <div class="side-box"><h3>Contributeurs du mois</h3><p style="margin:0">Les meilleurs contributeurs sont mis en avant dans le post LinkedIn mensuel.</p></div>
    </aside>
   </div></div>`;
}
function getPos(btn){
  if(!navigator.geolocation){toast("Localisation non disponible sur cet appareil");return}
  btn.disabled=true;btn.textContent="📍 …";
  navigator.geolocation.getCurrentPosition(p=>{
    SIG_POS=[+p.coords.latitude.toFixed(6),+p.coords.longitude.toFixed(6)];
    const q=$("#sQ"); if(!q.value)q.value=`Position GPS ${SIG_POS[0]}, ${SIG_POS[1]}`;
    btn.disabled=false;btn.textContent="📍 Position ✓";toast("Position récupérée");
  },()=>{btn.disabled=false;btn.textContent="📍 Ma position";toast("Impossible de récupérer la position")},{enableHighAccuracy:true,timeout:15000});
}
/* Logo BTP Direct incrusté sur chaque photo envoyée */
let LOGO_IMG=null;
function logoImg(){
  if(!LOGO_IMG)LOGO_IMG=new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src="logo.webp"});
  return LOGO_IMG;
}
async function fileImage(file){
  if(isPdf(file))return (await pdfPage(file)).canvas;
  try{return await createImageBitmap(file)}catch(e){}
  return await new Promise((res,rej)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);res(i)};i.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("Format d'image non pris en charge : "+file.name))};i.src=u});
}
async function compress(file,max=1600,sansLogo=false){
  const img=await fileImage(file);
  const s=Math.min(1,max/Math.max(img.width,img.height));
  const cv=document.createElement("canvas");cv.width=Math.round(img.width*s);cv.height=Math.round(img.height*s);
  const x=cv.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,cv.width,cv.height);x.drawImage(img,0,0,cv.width,cv.height);
  const lg=sansLogo?null:await logoImg();
  if(lg){
    const w=Math.max(48,Math.round(Math.min(cv.width,cv.height)*.2)),m=Math.round(w*.15);
    x.globalAlpha=.9;x.drawImage(lg,cv.width-w-m,cv.height-w-m,w,w);x.globalAlpha=1;
  }
  const b=await new Promise(r=>cv.toBlob(r,"image/jpeg",.82));
  if(!b)throw new Error("Impossible de préparer la photo : "+file.name);
  return b;
}
async function uploadPhoto(file,folder){
  const blob=await compress(file,folder==="entreprises"?600:1600,folder==="publicites"||folder==="entreprises");
  const path=`${folder}/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.jpg`;
  const {error}=await sb.storage.from("photos").upload(path,blob,{contentType:blob.type||"image/jpeg",upsert:false});
  if(error)throw error;
  return sb.storage.from("photos").getPublicUrl(path).data.publicUrl;
}
async function submitSignal(e){
  e.preventDefault();
  const btn=$("#sBtn");btn.disabled=true;btn.textContent="Envoi en cours…";$("#sigErr").innerHTML="";
  try{
    const rang=x=>x.principale?2:(!SIG_PH.some(y=>y.principale)&&x.panneau?1:0);
    const files=[...SIG_PH].sort((a,b)=>rang(b)-rang(a)).slice(0,4).map(x=>x.f);
    const photos=[];
    for(const f of files){btn.textContent=`Envoi des photos (${photos.length+1}/${files.length})…`;photos.push(await uploadPhoto(f,"signalements"))}
    const ints={};$$("[data-role]").forEach(i=>{if(i.value.trim())ints[i.dataset.role]=i.value.trim()});
    const st=(document.querySelector('input[name="st"]:checked')||{}).value||null;
    const nom=$("#sNom").value.trim(), v=$("#sVille").value;
    const {error}=await sb.from("signalements").insert({nom,type:$("#sType").value,ville_id:v,quartier:$("#sQ").value.trim()||null,
      lat:SIG_POS?SIG_POS[0]:null,lng:SIG_POS?SIG_POS[1]:null,statut:st,source_url:$("#sSrc").value.trim()||null,intervenants:ints,
      note:$("#sNote").value.trim()||null,contributeur_nom:$("#sName").value.trim()||null,contributeur_contact:$("#sTel").value.trim()||null,
      citer:$("#sCite").checked,photos});
    if(error)throw error;
    $("#sigForm").outerHTML=`<div class="form success"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="border:0;padding:0;margin:0;font-size:24px">Merci, c'est reçu !</h2><p>« ${esc(nom)} » à ${esc(vNom(v))} est en attente de vérification par l'équipe. La fiche sera publiée dès qu'elle sera validée.</p><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn" href="#/">Retour à l'accueil</a><a class="btn primary" href="#/signaler" onclick="setTimeout(route,0)">Signaler un autre chantier</a></div></div>`;
    window.scrollTo({top:0,behavior:"smooth"});
  }catch(err){
    console.error(err);
    $("#sigErr").innerHTML=`<div class="err">L'envoi n'a pas abouti : ${esc(err.message||err)}. Réessayez, ou envoyez-nous la photo par WhatsApp.</div>`;
    btn.disabled=false;btn.textContent="Envoyer pour vérification";window.scrollTo({top:0,behavior:"smooth"});
  }
}

/* ---------- Lecture du panneau de chantier (gratuite, dans le navigateur) ---------- */
const PAN_LAB=[
 ["mod",/^(maitre|maitrise) d.?ouvrage delegu\w*|^m\.? ?o\.? ?d\b/],
 ["mo",/^(maitre|maitrise) d.?ouvrage|^m\.? ?o\b|^proprietaire|^promoteur|^amenageur/],
 ["archi",/^(cabinet d.?)?architectes?\b|^(maitre|maitrise) d.?(oe|œ)uvre/],
 ["bc",/^bureaux? de contr\w*|^contr\w* (technique|topographique)|^topograph\w*|^geometre/],
 ["bet",/^bureaux? d.?etudes?( techniques?)?|^b\.? ?e\.? ?t\b|^ingenieurs?( conseils?)?\b|^etudes? techniques?|^bureaux? d.?assistance techniques?|^assistance technique|^a\.? ?m\.? ?o\b|^bureaux? d.?ingenierie/],
 ["labo",/^laboratoire\w*/],
 ["st",/^sous.?traitan\w*|^lot\b[^:]*/],
 ["ent",/^entreprises?( generale| titulaire| adjudicataire)?|^titulaire|^adjudicataire|^entrepreneur|^realisation|^travaux realises par/],
 ["nom",/^(projet|objet|intitule|operation|nature (des|du) (travaux|projet)|designation)\s*:/],
 ["adr",/^adresse|^situation|^localisation|^lieu|^site|^emplacement/],
 ["ville",/^(commune( urbaine| rurale)?|ville|province)( de)?\s*:/],
 ["aut",/^(n\w? ?d.?)?autorisation\w*|^permis de construire|^marche n\w*|^appel d.?offres?/],
 ["mt",/^montant\w*|^cout\w*|^budget/],
 ["delai",/^delai\w*|^duree\w*|^date (de )?(debut|demarrage|commencement|ouverture)|^demarrage/],
 ["fin",/^date (de )?(fin|livraison|achevement)/],
];
/* Libellés en arabe (texte normalisé : sans voyelles, أ/إ/آ → ا, ة → ه, ى → ي) */
const E="(?=[\\s:.\\-]|$)";
const PAN_LAB_AR=[
 ["mod",new RegExp("^(صاحب )?المشروع (المنتدب|المتندب)"+E)],
 ["mo",new RegExp("^(صاحب المشروع|صاحبه المشروع|المالك|الجهه المالكه|المنعش العقاري)"+E)],
 ["archi",new RegExp("^(ال)?مهندس(ه)? (ال)?معماري(ه)?"+E+"|^التصميم الهندسي( والمعماري)?")],
 ["bc",new RegExp("^مكتب (ال)?مراقب(ه|ة)"+E)],
 ["bet",new RegExp("^مكتب (ال)?دراسات( التقنيه)?"+E)],
 ["labo",new RegExp("^(ال)?مختبر"+E)],
 ["ent",new RegExp("^(ال)?مقاول(ه)?( المكلفه( بالانجاز)?)?|^(ال)?شركه (المكلفه )?(بال)?انجاز")],
 ["nom",/^(المشروع|مشروع|الموضوع|موضوع)\s*:/],
 ["adr",new RegExp("^(العنوان|الموقع)"+E)],
 ["ville",/^(الجماعه|جماعه|المدينه|العماله|عماله|الاقليم|اقليم)\s*:/],
 ["aut",new RegExp("^(رقم )?(رخصه البناء|رخصه|الصفقه رقم|صفقه رقم)"+E)],
 ["mt",new RegExp("^(المبلغ|مبلغ الصفقه|الكلفه|التكلفه|كلفه المشروع)"+E)],
 ["delai",new RegExp("^(المده|مده الانجاز|اجل الانجاز|تاريخ (بدء|انطلاق) الاشغال)"+E)],
];
const arNorm=s=>String(s||"").normalize("NFC").replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/\s+/g," ").trim();
const VILLES_AR={"الدار البيضاء":"Casablanca","البيضاء":"Casablanca","الرباط":"Rabat","طنجه":"Tanger","مراكش":"Marrakech","فاس":"Fès","مكناس":"Meknès","اكادير":"Agadir","وجده":"Oujda","تطوان":"Tétouan","القنيطره":"Kénitra","سلا":"Salé","تماره":"Témara","المحمديه":"Mohammedia","الجديده":"El Jadida","بني ملال":"Béni Mellal","اسفي":"Safi","الناظور":"Nador","العيون":"Laâyoune","خريبكه":"Khouribga","سطات":"Settat","برشيد":"Berrechid","الداخله":"Dakhla","ورزازات":"Ouarzazate","الحسيمه":"Al Hoceïma","تازه":"Taza","الصويره":"Essaouira","افران":"Ifrane","بنسليمان":"Benslimane","الخميسات":"Khémisset","العرائش":"Larache","القصر الكبير":"Ksar El Kébir","تارودانت":"Taroudant","الرشيديه":"Errachidia","بوزنيقه":"Bouznika","دار بوعزه":"Dar Bouazza","بوسكوره":"Bouskoura","المضيق":"M'diq","الفنيدق":"Fnideq"};
const PAN_ROLE={mo:"Maître d'ouvrage",mod:"Maître d'ouvrage délégué",archi:"Architecte",bet:"Bureau d'études",bc:"Bureau de contrôle",labo:"Laboratoire",ent:"Entreprise générale",st:"Sous-traitant"};
const PAN_TYPES=[["École",/مدرس|ثانوي|اعدادي|جامع|كليه|ecole|lycee|college|scolaire|universit|faculte|creche|enseignement/],["Santé",/مستشفي|مركز صحي|مستوصف|hopital|hospital|sante|clinique|dispensaire|medical/],["Hôtellerie",/فندق|hotel|touristique|riad|resort/],["Bureaux",/bureaux|siege|administrati/],["Commerce",/commerc|magasin|mall|souk|marche couvert|centre commercial/],["Équipement sportif",/sport|stade|piscine|salle couverte|terrain de/],["Équipement culturel",/cultur|theatre|musee|bibliotheque|mosquee|cinema/],["Industrie",/usine|industri|entrepot|hangar|logistique/],["Route & ouvrage d'art",/طريق|قنطره|route|autoroute|pont|tremie|echangeur|ouvrage d.?art|voirie/],["Aménagement urbain",/amenagement|lotissement|mise a niveau|requalification|place|parc urbain|corniche/],["Infrastructure",/assainissement|eau potable|station|reseau|barrage|gare|port|aeroport|tramway/],["Logement",/سكن|عماره|اقامه|شقق|logement|habitation|residen|immeuble|villa|appartement|r ?\+ ?\d/]];
const panTrim=s=>String(s||"").replace(/^[\s:;.,\-–—|_=»«"']+/,"").replace(/[|_=»«]+/g," ").replace(/\s{2,}/g," ").replace(/[\s:;.,\-–—]+$/,"").trim();
const panClean=s=>panTrim(String(s||"").replace(/^[A-Z][a-z]?\s+(?=[A-Z][A-Za-z]{3})/,"").replace(/\b(t[eé]l|gsm|fax|e-?mail)\b.*$/i,"").replace(/(\+?\d[\d .\-]{7,}\d)/g,"").replace(/(\s+[^\sA-Za-zÀ-ÿ\u0621-\u064A]{1,4})+\s*$/,""));
const panOk=s=>s.length>=2&&s.length<=160&&(s.match(/[A-Za-zÀ-ÿ\u0621-\u064A]/g)||[]).length>=Math.max(2,s.length*.5);
const PAN_ROLE_KEYS=["mod","mo","archi","bc","bet","labo","ent","st"];
const PAN_ADDR=/\b(rue|bd|boulevard|avenue|av|angle|tel|tél|fax|gsm|mail|email|e-mail|www|http|imm|immeuble|res|résidence|residence|rdc|appt?|bp|n°|lot|km|route de|quartier|hay|cite|cité)\b|@|\.com|\.ma\b|\d{5}/i;
const PAN_NOISE=/royaume|excus|gene occasionn|gêne occasionn|chantier interdit|port du casque|danger|interdit au public|panneau de chantier|المملكه المغربيه|نعتذر/i;
const PAN_ENTETE=/ministere|ministère|region|région|prefecture|préfecture|wilaya/i;
const PAN_TITRE=/^(projet|travaux|construction|reconstruction|realisation|amenagement|extension|rehabilitation|edification|creation|mise a niveau|renforcement|achevement|equipement|elargissement|dedoublement|refection|restructuration|programme)\b|^(مشروع|اشغال|بناء|تشييد|انجاز|تهيئه|اعاده)/;
const PAN_LIAISON=/(\b(de|du|des|la|le|les|et|en|a|au|aux|pour|sur|d|l)|[,'’\-&])$/i;
const isAr=s=>/[؀-ۿ]/.test(s);
const nAny=s=>isAr(s)?arNorm(s):norm(s).replace(/[’`´]/g,"'");
/* Texte brut (PDF, tests) → lignes sans position */
function panLignes(src){
  if(Array.isArray(src))return src;
  return String(src||"").split(/\n/).map(s=>s.trim()).filter(s=>s.length>1).map((t,i)=>({w:t.split(/\s+/).map((x,j)=>({t:x,c:90,x0:j*100,x1:j*100+90,y0:i*40,y1:i*40+30})),i}));
}
/* Résultat Tesseract → lignes avec mots, positions et confiance ; on retire les mots douteux en bord de ligne */
function panDepuisOcr(data){
  const L=[];
  for(const b of (data&&data.blocks)||[])for(const p of b.paragraphs||[])for(const l of p.lines||[]){
    let w=(l.words||[]).filter(x=>x.text&&x.text.trim()).map(x=>({t:x.text.trim(),c:x.confidence,x0:x.bbox.x0,x1:x.bbox.x1,y0:x.bbox.y0,y1:x.bbox.y1}));
    while(w.length&&w[0].c<50)w.shift();while(w.length&&w[w.length-1].c<50)w.pop();
    w=w.filter(x=>x.c>=15);
    if(w.length&&w.map(x=>x.t).join("").replace(/[^A-Za-zÀ-ÿء-ي0-9]/g,"").length>=2)L.push({w});
  }
  return L;
}
function panPrep(L){
  L.forEach(l=>{while(l.w.length>1&&(!/[A-Za-zÀ-ÿ\u0621-\u064A0-9]/.test(l.w[0].t)||(l.w[0].t.length===1&&!/\d/.test(l.w[0].t))))l.w.shift();while(l.w.length>1&&!/[A-Za-zÀ-ÿ\u0621-\u064A0-9)]/.test(l.w[l.w.length-1].t))l.w.pop()});
  L.forEach((l,i)=>{l.i=i;l.t=l.w.map(x=>x.t).join(" ");l.x0=Math.min(...l.w.map(x=>x.x0));l.x1=Math.max(...l.w.map(x=>x.x1));
    l.y0=Math.min(...l.w.map(x=>x.y0));l.y1=Math.max(...l.w.map(x=>x.y1));l.yc=(l.y0+l.y1)/2;
    const hs=l.w.filter(x=>/[A-Za-zÀ-ÿء-ي]{2}/.test(x.t)).map(x=>x.y1-x.y0).sort((a,b)=>a-b);l.h=hs.length?hs[hs.length>>1]:l.y1-l.y0;
    l.conf=l.w.reduce((a,x)=>a+x.c,0)/l.w.length;l.used=false;l.labs=panLabels(l)});
  return L;
}
/* Cherche les rubriques dans une ligne (au début, ou plusieurs côte à côte : « MAÎTRE D'OEUVRE   BUREAU D'ÉTUDE   BUREAU DE CONTRÔLE ») */
function panMatch(str,mid){
  const n0=norm(str).replace(/[\u200e\u200f]/g,"");
  const mm=n0.match(/^\(m\.?o\.?(d)?\)/);if(mm)return {k:mm[1]?"mod":"mo",len:mm[0].length};
  if(isAr(str.slice(0,6))){for(const [k,re] of PAN_LAB_AR){if(mid&&!PAN_ROLE_KEYS.includes(k))continue;const m=arNorm(str).match(re);if(m)return {k,len:m[0].length}}return null}
  const n=nAny(str);
  for(const [k,re] of PAN_LAB){if(mid&&!PAN_ROLE_KEYS.includes(k))continue;const m=n.match(re);if(m){if(mid&&m[0].replace(/[^a-z]/g,"").length<7)continue;return {k,len:m[0].length}}}
  const m=n.match(/^(d.?)?ouvrage( delegu\w*)?\s*:/);if(m)return {k:m[2]?"mod":"mo",len:m[0].length-1};
  return null;
}
function panLabels(l){
  const out=[],w=l.w;
  for(let j=0;j<w.length;j++){
    const rest=w.slice(j).map(x=>x.t).join(" ");const m=panMatch(rest,j>0);if(!m)continue;
    let n=0,acc=0;const nr=isAr(rest)?arNorm(rest):nAny(rest);
    while(j+n<w.length&&acc<m.len){acc+=nAny(w[j+n].t).length+(n?1:0);n++}
    if(j>0&&!out.length&&!/:\s*$/.test(w[j+n-1].t)&&!(w[j+n]&&/^:/.test(w[j+n].t))){
      /* une rubrique au milieu d'une ligne n'est retenue que s'il y en a une autre (colonnes) */
      out.push({k:m.k,j,n,x0:w[j].x0,x1:w[j+n-1].x1,mid:true});j+=n-1;continue;
    }
    out.push({k:m.k,j,n,x0:w[j].x0,x1:w[j+n-1].x1});
    const after=w.slice(j+n).map(x=>x.t).join(" ");
    if(/^\s*:?\s*[^\s:]/.test(after)&&(/^\s*:/.test(after)||/:\s*$/.test(w[j+n-1].t)))break; /* « Rubrique : valeur » → on s'arrête */
    j+=n-1;
  }
  if(out.length===1&&out[0].mid)return [];
  return out;
}
const PAN_GENERIQUE=/^(amenagement|ville|commune|region|province|prefecture|ministere|direction|societe|entreprise|groupe|architecture|etudes?|ingenierie|maroc|projet|travaux)$/;
const panNomOk=s=>/[A-Za-zÀ-ÿ]{3}|[\u0621-\u064A]{3}/.test(s)&&!PAN_GENERIQUE.test(norm(s).replace(/[^a-z]/g,""))&&panOk(s)&&!PAN_ADDR.test(s)&&!PAN_NOISE.test(nAny(s))&&!/^(d['’]|de |du |des )/i.test(s);
/* Coupe un morceau de ligne en noms séparés quand il y a un grand espace entre les mots */
function panSegW(ws){
  const seg=[];let cur=[];
  ws.forEach(x=>{if(cur.length){const p=cur[cur.length-1],gap=x.x0>p.x1?x.x0-p.x1:p.x0-x.x1,h=Math.max(p.y1-p.y0,x.y1-x.y0);if(gap>h*3)seg.push(cur),cur=[]}cur.push(x)});
  if(cur.length)seg.push(cur);
  return seg;
}
const panSegments=ws=>panSegW(ws).map(s=>s.map(x=>x.t).join(" "));
function analysePanneau(src){
  const L=panPrep(panLignes(src));
  const d={intervenants:[],nom:null,ville:null,quartier:null,type:null,montant:null,delai:null,autorisation:null,nb:0};
  const other={},vu=new Set();
  const addInt=(k,v)=>{v.split(/\s+[\/+]\s+|\s*;\s*/).map(panClean).filter(panNomOk).forEach(n=>{const key=k+"|"+nAny(n);if(!vu.has(key)){vu.add(key);d.intervenants.push({role:PAN_ROLE[k],nom:n})}})};
  const setVal=(k,v)=>{if(!v)return false;if(PAN_ROLE[k]){const n0=d.intervenants.length;addInt(k,v);return d.intervenants.length>n0}if(!other[k]){other[k]=v;return true}return false};
  const fit=(k,s)=>{if(PAN_ROLE[k]){const c=panClean(s);return panNomOk(c)&&(c.match(/[A-Za-zÀ-ÿء-ي]/g)||[]).length>=3}if(k==="mt"||k==="aut")return /\d/.test(s);if(k==="delai")return /\d|mois|jour|an|شهر|يوم|سن/.test(nAny(s));return s.length>1&&/[A-Za-zÀ-ÿء-ي0-9]/.test(s)&&!PAN_NOISE.test(nAny(s))};
  const clean=(k,s)=>{let v=PAN_ROLE[k]?panClean(s):panTrim(s);if(k==="aut")v=v.replace(/^(n\s*[°ºo]|رقم)\s*[:.]?\s*/i,"");return v};
  const libre=m=>!m.labs.length&&!m.used;
  const vides=[];
  /* 1) « Rubrique : valeur » sur la même ligne (avec suite éventuelle à la ligne) */
  for(const l of L){
    if(!l.labs.length)continue;
    d.nb+=l.labs.length;l.used=true;
    if(l.labs.length>=2){l.labs.forEach(b=>vides.push({b,l}));continue}
    const b=l.labs[0];
    let v=clean(b.k,l.w.slice(b.j+b.n).map(x=>x.t).join(" ").replace(/^\s*[:：]/,""));
    if(b.k==="st"&&/^lot\b/.test(nAny(l.t))){const c=l.t.indexOf(":");v=c>0?clean(b.k,l.t.slice(c+1)):""}
    if(!fit(b.k,v)){vides.push({b,l,colon:/:/.test(l.t)});continue}
    for(let i=l.i+1,n=0;i<L.length&&n<3;i++,n++){
      const m=L[i];if(!libre(m))break;
      const court=m.w.length<=2&&v===v.toUpperCase()&&/^[A-ZÀ-Ý' ]+$/.test(m.t)&&Math.abs(m.x0-l.x0)<l.h*2.5;
      if(!(PAN_LIAISON.test(v)||court))break;
      if(Math.abs(m.h-l.h)>l.h*.6||m.y0-l.y1>l.h*1.5)break;
      v+=" "+m.t;m.used=true;
    }
    setVal(b.k,clean(b.k,v));
  }
  /* 2) « Rubrique : » sans valeur : la valeur est à droite, sur une ligne voisine (panneau penché) */
  const reste=[];
  for(const e of vides){
    const {b,l}=e,H=Math.max(l.h,8);let best=null;
    if(e.colon)for(const m of L){if(!libre(m))continue;
      const ws=m.w.filter(x=>x.x0>=b.x1-H);if(!ws.length||ws.reduce((a,x)=>a+x.c,0)/ws.length<65)continue;
      const dy=Math.abs(m.yc-l.yc);if(dy>H*1.6)continue;
      const s=ws.map(x=>x.t).join(" ");if(!fit(b.k,clean(b.k,s)))continue;
      if(!best||dy<best.dy)best={m,s,dy};}
    if(best){best.m.used=true;setVal(b.k,clean(b.k,best.s))}else reste.push(e);
  }
  /* 3) Rubrique au-dessus du nom (colonnes) : chaque mot va à la rubrique la plus proche sur la même rangée */
  for(const e of reste){
    const {b,l}=e,H=Math.max(l.h,8),cx=(b.x0+b.x1)/2,bw=b.x1-b.x0;
    const rang=reste.filter(o=>Math.abs(o.l.yc-l.yc)<H*1.5).map(o=>(o.b.x0+o.b.x1)/2);
    const proche=xc=>rang.reduce((a,c)=>Math.abs(c-xc)<Math.abs(a-xc)?c:a,cx)===cx&&Math.abs(xc-cx)<Math.max(bw*1.6,H*6);
    const sous=L.filter(m=>libre(m)&&m.yc>l.yc+H*.5&&m.y0-l.y1<H*7).sort((a,c)=>a.yc-c.yc);
    const pris=m=>panSegW(m.w).filter(s=>proche((Math.min(...s.map(x=>x.x0))+Math.max(...s.map(x=>x.x1)))/2));
    for(const m of sous){
      const sw=pris(m);if(!sw.length)continue;const ws=sw.flat();
      const segs=sw.filter(s=>s.reduce((a,x)=>a+x.c,0)/s.length>=65).map(s=>s.map(x=>x.t).join(" ")).filter(s=>fit(b.k,clean(b.k,s)));
      if(segs.length){segs.forEach(s=>setVal(b.k,clean(b.k,s)));if(ws.length===m.w.length)m.used=true;
        /* noms voisins sur la même rangée (deux sociétés sous une même rubrique) */
        sous.filter(o=>o!==m&&!o.used&&Math.abs(o.yc-m.yc)<m.h*1.6).forEach(o=>{pris(o).filter(s=>s.reduce((a,x)=>a+x.c,0)/s.length>=65).map(s=>s.map(x=>x.t).join(" ")).filter(s=>fit(b.k,clean(b.k,s))).forEach(s=>setVal(b.k,clean(b.k,s)))});
        break}
    }
  }
  /* Nom du projet : rubrique « Projet : », sinon le grand titre du panneau */
  let nom=other.nom||null;if(nom)d.nomQ=5;
  if(!nom){
    const okT=l=>!l.labs.length&&l.conf>=55&&!PAN_NOISE.test(nAny(l.t))&&!PAN_ENTETE.test(nAny(l.t))&&!PAN_ADDR.test(l.t);
    const runs=[];let cur=null;
    L.forEach(l=>{
      const lettres=(l.t.match(/[A-Za-zÀ-ÿء-ي]/g)||[]).length;
      if(!okT(l)||lettres<3||lettres<l.t.replace(/\s/g,"").length*.6){cur=null;return}
      if(cur){const p=cur[cur.length-1];if(Math.abs(l.h-p.h)>p.h*.45||l.y0-p.y1>p.h*1.6||l.yc<p.yc){cur=null}}
      if(!cur){cur=[];runs.push(cur)}cur.push(l);
    });
    const hmax=Math.max(1,...L.map(l=>l.h));
    const sc=r=>{const k=norm(arNorm(r.map(l=>l.t).join(""))).replace(/\s/g,"");return (/projet|travaux|construction|amenagement|realisation|rehabilitation|extension|edification|creation|reconstruction|مشروع|اشغال|بناء|تهيئه/.test(k)?2:0)+Math.max(...r.map(l=>l.h))/hmax-(r.every(l=>isAr(l.t))?.6:0)};
    const t=runs.filter(r=>r.map(l=>l.t).join(" ").length>=12).sort((a,c)=>sc(c)-sc(a))[0];
    if(t&&sc(t)>=1.6){const tl=t.slice(0,4).sort((p,q)=>Math.abs(p.yc-q.yc)<Math.min(p.h,q.h)*.7?p.x0-q.x0:0);nom=tl.map(l=>l.t).join(" ");d.nomQ=sc(t)+tl.reduce((a,l)=>a+l.conf,0)/tl.length/50}
  }
  if(nom){nom=panTrim(nom.replace(/[\u200e\u200f]/g,"").replace(/\s+-\s*$/,"").replace(/^projet\s*:\s*/i,"")).slice(0,250);
    const mots=nom.split(/\s+/),bad=mots.filter(m=>!/^[A-Za-zÀ-ÿ\u0621-\u064A][A-Za-zÀ-ÿ\u0621-\u064A'’\-]{2,}[,.:]?$|^(de|du|la|le|et|en|au|a|à|d'|l'|des|les|n°|pk|rn\d+|\d+[+\/.,\d]*)$/i.test(m)).length;
    d.nomQ=(d.nomQ||1)-bad/mots.length*3+Math.min(mots.length,8)/8}
  d.nom=nom||null;d.quartier=other.adr||null;d.montant=other.mt||null;d.autorisation=other.aut||null;
  d.delai=[other.delai,other.fin&&"fin : "+other.fin].filter(Boolean).join(", ")||null;
  /* Ville : la ville du Maroc citée (rubrique, titre, puis le reste du panneau) */
  const esc2=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const cnt={},ajoute=(txt,poids)=>{const n0=norm(txt),a0=arNorm(txt);
    Object.keys(VILLES).forEach(k=>{const re=new RegExp("\\b"+esc2(norm(VILLES[k].n))+"\\b","g");const n=(n0.match(re)||[]).length;if(n)cnt[VILLES[k].n]=(cnt[VILLES[k].n]||0)+n*poids});
    Object.keys(VILLES_AR).forEach(x=>{const n=a0.split(x).length-1;if(n)cnt[VILLES_AR[x]]=(cnt[VILLES_AR[x]]||0)+n*poids})};
  ajoute(other.ville||"",5);ajoute(nom||"",3);ajoute(L.map(l=>l.t).join(" \n "),1);
  const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1]||b[0].length-a[0].length)[0];if(best)d.ville=best[0];
  const t=PAN_TYPES.find(([,re])=>re.test(norm(arNorm(d.nom||""))));if(t)d.type=t[0];
  d.nature=d.intervenants.length||(d.nom&&d.nb>=2)?"panneau":"autre";
  return d;
}
/* Fusionne deux lectures du même panneau (réglages différents) en gardant le meilleur de chacune */
function fusionPanneau(a,b){
  if(!a)return b;if(!b)return a;
  const r={...a,intervenants:[...a.intervenants]};
  ["nom","ville","quartier","type","montant","delai","autorisation"].forEach(k=>{if(!r[k]&&b[k])r[k]=b[k]});
  if(b.nom&&(!a.nom||(b.nomQ||0)>(a.nomQ||0))){r.nom=b.nom;r.nomQ=b.nomQ;if(b.type)r.type=b.type}
  /* union des intervenants, sans doublons (« ALPHA ETUDES » et « ALPHA ETUDES SARL ») */
  const key=s=>norm(s).replace(/[^a-z0-9ء-ي]+/g," ").trim();const sec=s=>key(s).replace(/ /g,"");
  b.intervenants.forEach(i=>{const k=key(i.nom);
    const j=r.intervenants.findIndex(o=>{const ko=key(o.nom);return ko===k||sec(o.nom)===sec(i.nom)||` ${ko} `.includes(` ${k} `)||` ${k} `.includes(` ${ko} `)||(k.length>=6&&ko.length>=6&&(ko.endsWith(k)||k.endsWith(ko)))});
    if(j<0)r.intervenants.push(i);else if(k.length>key(r.intervenants[j].nom).length&&!/^\S{1,2}\s/.test(i.nom))r.intervenants[j]=i;});
  r.nb=Math.max(a.nb,b.nb);r.nature=r.intervenants.length||(r.nom&&r.nb>=2)?"panneau":"autre";
  return r;
}
const OCR_W={};
function ocrWorker(lang){
  if(!OCR_W[lang])OCR_W[lang]=new Promise((res,rej)=>{
    const go=()=>Tesseract.createWorker(lang.split("+")).then(res,rej);
    if(window.Tesseract)return go();
    const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js";
    s.onload=go;s.onerror=()=>rej(new Error("Le module de lecture n'a pas pu être chargé (connexion ?)."));document.head.appendChild(s);
  }).catch(e=>{delete OCR_W[lang];throw e});
  return OCR_W[lang];
}
/* PDF : on lit la 1re page (texte intégré si présent, sinon image de la page) */
const isPdf=f=>f&&(f.type==="application/pdf"||/\.pdf$/i.test(f.name||""));
const PDF_CDN="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/";
let PDFJS=null;
function pdfjs(){
  if(!PDFJS)PDFJS=import(PDF_CDN+"pdf.min.mjs").then(m=>{m.GlobalWorkerOptions.workerSrc=PDF_CDN+"pdf.worker.min.mjs";return m}).catch(e=>{PDFJS=null;throw new Error("Le lecteur PDF n'a pas pu être chargé (connexion ?).")});
  return PDFJS;
}
const PDF_PAGE=new WeakMap();
function pdfPage(file){
  if(!PDF_PAGE.has(file))PDF_PAGE.set(file,(async()=>{
    const lib=await pdfjs();
    let doc;try{doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise}catch(e){throw new Error("Ce PDF ne s'ouvre pas : "+file.name)}
    const pg=await doc.getPage(1),v1=pg.getViewport({scale:1}),sc=Math.min(4,2200/Math.max(v1.width,v1.height));
    const vp=pg.getViewport({scale:sc}),cv=document.createElement("canvas");cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
    const x=cv.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,cv.width,cv.height);
    await pg.render({canvasContext:x,viewport:vp}).promise;
    let text="";try{const tc=await pg.getTextContent();text=tc.items.map(i=>(i.str||"")+(i.hasEOL?"\n":" ")).join("")}catch(e){}
    return {canvas:cv,text};
  })().catch(e=>{PDF_PAGE.delete(file);throw e}));
  return PDF_PAGE.get(file);
}
/* Lit le texte de la photo dans le navigateur du membre (gratuit, rien n'est envoyé à un service extérieur) */
/* Image préparée pour la lecture : niveaux de gris + contraste renforcé, à la taille voulue */
async function panImage(file,max,agrandir){
  const img=await fileImage(file);
  const s=agrandir?Math.min(3,max/Math.max(img.width,img.height)):Math.min(1,max/Math.max(img.width,img.height));
  const cv=document.createElement("canvas");cv.width=Math.round(img.width*s);cv.height=Math.round(img.height*s);
  const x=cv.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,cv.width,cv.height);x.imageSmoothingQuality="high";x.drawImage(img,0,0,cv.width,cv.height);
  const id=x.getImageData(0,0,cv.width,cv.height),p=id.data,h=new Array(256).fill(0),n=p.length/4;
  for(let i=0;i<p.length;i+=4){const g=(p[i]*299+p[i+1]*587+p[i+2]*114)/1000|0;p[i]=g;h[g]++}
  let lo=0,hi=255,c=0;while(lo<255&&(c+=h[lo])<n*.01)lo++;c=0;while(hi>0&&(c+=h[hi])<n*.01)hi--;
  const k=hi>lo?255/(hi-lo):1;
  for(let i=0;i<p.length;i+=4){const v=Math.max(0,Math.min(255,(p[i]-lo)*k));p[i]=p[i+1]=p[i+2]=v}
  x.putImageData(id,0,0);
  return cv;
}
async function ocrPasse(lang,img,psm){
  const w=await ocrWorker(lang);
  await w.setParameters({tessedit_pageseg_mode:String(psm)});
  const r=await w.recognize(img,{rotateAuto:true},{blocks:true,text:true});
  return analysePanneau(panDepuisOcr(r.data));
}
/* Lit le panneau en plusieurs passes (réglages différents) et garde le meilleur de chacune.
   etape(d,n,total) est appelé après chaque passe pour remplir le formulaire au fur et à mesure. */
async function lirePanneau(file,etape){
  if(isPdf(file)){const {text}=await pdfPage(file);if(text.replace(/\s/g,"").length>40){const d=analysePanneau(text);if(d.nature==="panneau"&&d.intervenants.length)return d}}
  const grand=await panImage(file,3000,true),normal=await panImage(file,2000,false);
  const passes=[["fra",grand,6],["fra",grand,3],["fra",normal,3]];
  let d=null;
  for(let i=0;i<passes.length;i++){
    d=fusionPanneau(d,await ocrPasse(...passes[i]));
    if(etape)etape(d,i+1,passes.length);
  }
  /* Panneau surtout en arabe : passe supplémentaire français + arabe */
  const roles=new Set(d.intervenants.map(i=>i.role));
  if(d.intervenants.length<3||!(roles.has("Entreprise générale")||roles.has("Bureau d'études")||roles.has("Architecte"))){
    if(etape)etape(d,passes.length,passes.length+1);
    d=fusionPanneau(d,await ocrPasse("fra+ara",normal,3));
  }
  return d;
}
/* Rapprochement avec l'annuaire : « Ste ALPHA BTP SARL » = « Alpha BTP » */
const coKey=s=>norm(s).replace(/[^a-z0-9]+/g," ").replace(/\b(ste|societe|sarl|sa|au|sas|groupe|group|ets|etablissements|cabinet|agence|cie|maroc)\b/g," ").replace(/\s+/g," ").trim();
function matchCo(name){
  const n=norm(name),k=coKey(name),ids=Object.keys(CO);
  let id=ids.find(i=>norm(CO[i].n)===n)||(k.length>=3&&ids.find(i=>coKey(CO[i].n)===k));
  if(!id&&k.length>=5){
    const c=ids.filter(i=>{const x=coKey(CO[i].n);return x.length>=5&&(` ${k} `.includes(` ${x} `)||` ${x} `.includes(` ${k} `))});
    if(c.length===1)id=c[0];
  }
  return id||null;
}
function matchVille(v){
  const n=norm(v);if(!n)return null;
  const ks=Object.keys(VILLES).filter(k=>{const x=norm(VILLES[k].n);return x===n||n.includes(x)||x.includes(n)});
  return ks.sort((a,b)=>VILLES[b].n.length-VILLES[a].n.length)[0]||null;
}
/* Regroupe les intervenants par rôle, avec le nom exact de l'annuaire quand la société existe déjà */
function intsPanneau(d){
  const g={};let connus=0;
  (d.intervenants||[]).forEach(i=>{const nm=String(i.nom||"").trim();if(!nm)return;const id=matchCo(nm);if(id)connus++;
    const v=id?CO[id].n:nm;(g[i.role]=g[i.role]||[]);if(!g[i.role].includes(v))g[i.role].push(v)});
  return {g,connus,nb:Object.values(g).reduce((a,l)=>a+l.length,0)};
}
/* Remplit un champ s'il est vide (ou déjà rempli automatiquement) et le surligne en jaune */
function autoSet(el,v){
  if(!el||v==null||v==="")return false;
  if(el.tagName!=="SELECT"&&el.value.trim()&&!el.dataset.auto)return false;
  el.value=v;el.dataset.auto="1";el.style.background="#fff8e1";
  el.addEventListener(el.tagName==="SELECT"?"change":"input",()=>{el.style.background="";delete el.dataset.auto},{once:true});
  return true;
}
function msgPanneau(d,res){
  if(d.nature!=="panneau")return "<b>Aucun texte de panneau reconnu</b> : rien n'a été rempli. Si c'est une perspective ou une maquette d'architecte, c'est normal. Complétez à la main, ou ajoutez une photo du panneau prise de face et bien nette.";
  return `<b>✓ Panneau lu</b> : ${res.nb} intervenant${res.nb>1?"s":""} trouvé${res.nb>1?"s":""}${res.connus?` (dont ${res.connus} déjà dans l'annuaire)`:""}. Les champs en jaune ont été remplis automatiquement : <b>vérifiez-les et corrigez si besoin</b>.${(d.intervenants||[]).some(i=>/[\u0600-\u06FF]/.test(i.nom))||/[\u0600-\u06FF]/.test(d.nom||"")?" Certains noms sont en arabe : réécrivez-les en français si vous connaissez leur nom habituel.":""}`;
}
const AUTO_BOX=(t,ok)=>`<div style="margin-top:10px;padding:10px 12px;border-radius:10px;font-size:14px;line-height:1.45;text-align:left;background:${ok?"#fff8e1":"var(--bg)"}">${t}</div>`;
const AUTO_WAIT=AUTO_BOX('<span class="spin" style="display:inline-block;width:14px;height:14px;vertical-align:-2px;margin:0 6px 0 0"></span>Lecture du panneau en cours… (jusqu’à une minute sur téléphone ; vous pouvez continuer à remplir)');

const AUTO_ETAPE=(n,t)=>AUTO_BOX(`<span class="spin" style="display:inline-block;width:14px;height:14px;vertical-align:-2px;margin:0 6px 0 0"></span>Lecture du panneau… étape ${Math.min(n+1,t)} sur ${t}. Les champs se remplissent au fur et à mesure ; vous pouvez continuer à remplir.`);
/* Formulaire « Signaler un chantier » */
/* Jusqu'à 4 photos (panneau, maquette, avancement) : le site repère celle du panneau et la lit */
let SIG_PH=[],SIG_LECT=0;
function sigThumbs(){
  const el=$("#sThumbs");if(!el)return;
  el.innerHTML=SIG_PH.map((p,i)=>`<div class="ph" title="Cliquez pour en faire la photo principale" style="cursor:pointer;outline:${p.principale?"3px solid var(--accent)":"none"};outline-offset:-3px" onclick="if(event.target.tagName!=='BUTTON'&&!event.target.classList.contains('main'))sigPrincipale(${i})">${p.principale?'<span style="position:absolute;top:3px;left:3px;background:var(--accent);color:#fff;font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px">★ Principale</span>':""}${p.url?`<img src="${esc(p.url)}" alt="">`:`<div style="display:grid;place-items:center;height:100%;font-weight:700;color:#0e3468">PDF</div>`}${p.panneau?'<span class="main">Panneau</span>':`<span class="main" style="background:rgba(0,0,0,.55);cursor:pointer" title="Cliquez si c’est la photo du panneau : elle sera lue" onclick="sigChoix(${i})">Panneau ?</span>`}<button type="button" title="Retirer" onclick="sigRetire(${i})">×</button></div>`).join("");
  const hh=$("#sThumbsH");if(hh)hh.hidden=SIG_PH.length<2;
  const b=$("#sDrop b");if(b)b.textContent=SIG_PH.length?(SIG_PH.length<4?`✓ ${SIG_PH.length} photo${SIG_PH.length>1?"s":""} · en ajouter (${4-SIG_PH.length} de plus max)`:"✓ 4 photos (maximum atteint)"):"Ajoutez jusqu'à 4 photos";
}
function sigAjout(inp){
  const fs=[...inp.files];inp.value="";
  const place=4-SIG_PH.length;
  if(fs.length>place)toast(place>0?`Maximum 4 photos : seules ${place} ont été ajoutées`:"Maximum 4 photos : retirez-en une pour en ajouter une autre");
  fs.slice(0,Math.max(0,place)).forEach(f=>SIG_PH.push({f,url:isPdf(f)?"":URL.createObjectURL(f),panneau:false}));
  sigThumbs();
  if(!SIG_PH.some(p=>p.panneau))sigCherche();
}
function sigRetire(i){
  const p=SIG_PH.splice(i,1)[0];if(p&&p.url)URL.revokeObjectURL(p.url);
  sigThumbs();
  if(p&&p.panneau){SIG_LECT++;$("#sAuto").innerHTML="";if(SIG_PH.length)sigCherche()}
}
function sigPrincipale(i){SIG_PH.forEach((p,j)=>p.principale=j===i);sigThumbs()}
function sigChoix(i){SIG_PH.forEach((p,j)=>p.panneau=j===i);sigThumbs();sigLire(SIG_PH[i])}
/* Lecture rapide de chaque nouvelle photo pour trouver le panneau, puis lecture complète de celle-ci */
async function sigCherche(){
  const box=$("#sAuto"),jeton=++SIG_LECT,cands=SIG_PH.filter(p=>!p.essai);
  if(!cands.length||!box)return;
  box.innerHTML=AUTO_BOX('<span class="spin" style="display:inline-block;width:14px;height:14px;vertical-align:-2px;margin:0 6px 0 0"></span>Recherche du panneau parmi vos photos…');
  let best=null;
  try{
    for(const p of cands){
      if(jeton!==SIG_LECT)return;
      if(SIG_PH.length===1){best={p,sc:1};break}
      const d=await ocrPasse("fra",await panImage(p.f,1600,false),3);p.essai=true;
      const sc=d.nb*2+d.intervenants.length+(d.nom?1:0);
      if(sc>0&&(!best||sc>best.sc))best={p,sc};
    }
  }catch(e){console.error(e)}
  if(jeton!==SIG_LECT)return;
  if(!best){box.innerHTML=AUTO_BOX("<b>Aucun panneau de chantier repéré</b> dans ces photos : rien n'a été rempli. Si vous avez une photo du panneau, ajoutez-la (de face et de près), ou cliquez sur « Lire » sur la bonne photo.");return}
  SIG_PH.forEach(p=>p.panneau=p===best.p);sigThumbs();sigLire(best.p,jeton);
}
async function sigLire(p,jeton){
  const box=$("#sAuto");if(!box||!p)return;
  if(jeton==null)jeton=++SIG_LECT;
  const f=p.f,actuel=()=>jeton===SIG_LECT&&SIG_PH.includes(p);
  box.innerHTML=AUTO_WAIT;
  const remplir=d=>{
    const res=intsPanneau(d);
    if(d.nature==="panneau"){
      autoSet($("#sNom"),d.nom);autoSet($("#sQ"),d.quartier);
      if(d.type&&TYPES.includes(d.type))autoSet($("#sType"),d.type);
      const v=matchVille(d.ville);if(v)autoSet($("#sVille"),v);
      $$("#sIx input").forEach(i=>{if(i.dataset.auto||!i.value.trim())i.closest(".field").remove()});
      Object.entries(res.g).forEach(([role,l])=>{
        let el=$$("#sigForm [data-role]").find(i=>i.dataset.role===role);
        if(!el){$("#sIx").insertAdjacentHTML("beforeend",`<div class="field"><label>${esc(role)}</label><input data-role="${esc(role)}" maxlength="200" placeholder="Nom de la société"></div>`);el=$$("#sIx input").pop()}
        autoSet(el,l.join(" / "));
      });
      const nt=[d.montant&&"Montant : "+d.montant,d.delai&&"Délai : "+d.delai,d.autorisation&&"Autorisation : "+d.autorisation].filter(Boolean).join("\n");
      if(nt)autoSet($("#sNote"),nt);
    }
    return res;
  };
  try{
    const d=await lirePanneau(f,(d,n,t)=>{if(!actuel())return;remplir(d);box.innerHTML=AUTO_ETAPE(n,t)});if(!actuel())return;
    box.innerHTML=AUTO_BOX(msgPanneau(d,remplir(d)),d.nature==="panneau");
  }catch(e){console.error(e);if(actuel())box.innerHTML=AUTO_BOX("La lecture automatique n'a pas fonctionné ("+esc(e.message||e)+"). Remplissez les champs à la main.")}
}

/* Éditeur de chantier (équipe) */
async function edPanneau(inp){
  const f=inp.files[0];inp.value="";if(!f)return;const box=$("#eAuto");
  box.innerHTML=AUTO_WAIT;
  try{
    const d=await lirePanneau(f,(x,n,t)=>{box.innerHTML=AUTO_ETAPE(n,t)});const res=intsPanneau(d);
    if(d.nature==="panneau"){
      autoSet($("#eNom"),d.nom);autoSet($("#eQ"),d.quartier);autoSet($("#eMt"),d.montant);
      if(d.type&&TYPES.includes(d.type))autoSet($("#eType"),d.type);
      const v=matchVille(d.ville);if(v&&autoSet($("#eVille"),v))edCity();
      ED.ints=ED.ints.filter(i=>String(i[1]||"").trim());
      Object.entries(res.g).forEach(([role,l])=>l.forEach(n=>{if(!ED.ints.some(i=>norm(i[1])===norm(n)))ED.ints.push([role,n])}));
      if(!ED.ints.length)ED.ints=[["Maître d'ouvrage",""],["Architecte",""],["Entreprise générale",""]];
      drawInts();
      const nt=[d.delai&&"Délai : "+d.delai,d.autorisation&&"Autorisation : "+d.autorisation].filter(Boolean).join("\n");
      if(nt&&!$("#eDesc").value.trim())autoSet($("#eDesc"),nt);
    }
    box.innerHTML=AUTO_BOX(msgPanneau(d,res),d.nature==="panneau");
  }catch(e){console.error(e);box.innerHTML=AUTO_BOX("La lecture automatique n'a pas fonctionné ("+esc(e.message||e)+").")}
}

/* ---------- Demandes (contact, abonnement, alerte, pub, correction, revendication) ---------- */
function openModal(html){$("#modalC").innerHTML=`<button class="x" onclick="closeModal()" aria-label="Fermer">×</button>`+html;$("#modal").classList.add("open")}
function closeModal(){$("#modal").classList.remove("open")}
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeModal();closeLb()}if($("#lb").classList.contains("open")){if(e.key==="ArrowLeft")lbGo(-1);if(e.key==="ArrowRight")lbGo(1)}});
let DEM={};
function demandeForm(o){
  DEM=o;
  const f=o.fields||["nom","societe","telephone","email","message"];
  const L={nom:["Nom et prénom","text",true],societe:["Société","text",!!o.societeRequise],telephone:["Téléphone","tel",false],email:["E-mail","email",!!o.emailRequis],message:[o.msgLabel||"Message","area",!!o.msgRequired]};
  return `<form id="demForm" onsubmit="sendDemande(event)"><div id="demErr"></div>
   <div class="row">${f.filter(k=>k!=="message").map(k=>`<div class="field"><label for="d_${k}">${L[k][0]}</label><input id="d_${k}" type="${L[k][1]}" maxlength="200" ${L[k][2]?"required":""}></div>`).join("")}</div>
   ${f.includes("message")?`<div class="field"><label for="d_message">${L.message[0]}</label><textarea id="d_message" maxlength="5000" ${L.message[2]?"required":""} placeholder="${esc(o.msgPh||"")}"></textarea></div>`:""}
   <button class="btn primary lg" style="width:100%" id="demBtn">${esc(o.btn||"Envoyer")}</button>
   <p class="fine">Vos coordonnées sont uniquement utilisées par l'équipe BTP Direct pour vous répondre.</p></form>`;
}
async function sendDemande(e){
  e.preventDefault();
  const g=k=>{const el=$("#d_"+k);return el?el.value.trim()||null:null};
  if(!g("telephone")&&!g("email")&&DEM.type!=="correction"){$("#demErr").innerHTML='<div class="err">Indiquez au moins un téléphone ou un e-mail pour qu\'on puisse vous répondre.</div>';return}
  const btn=$("#demBtn");btn.disabled=true;btn.textContent="Envoi…";
  const {error}=await sb.from("demandes").insert({type:DEM.type,chantier_id:DEM.chantier_id||null,intervenant_id:DEM.intervenant_id||null,offre:DEM.offre||null,
    nom:g("nom"),societe:g("societe"),telephone:g("telephone"),email:g("email"),message:g("message")});
  if(error){console.error(error);$("#demErr").innerHTML=`<div class="err">L'envoi n'a pas abouti. Réessayez dans un instant.</div>`;btn.disabled=false;btn.textContent=DEM.btn||"Envoyer";return}
  $("#modalC").innerHTML=`<button class="x" onclick="closeModal()" aria-label="Fermer">×</button><div class="success" style="padding:20px 0"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="padding:0">Demande envoyée</h2><p>${esc(DEM.ok||"Merci ! L'équipe BTP Direct vous recontacte très vite.")}</p><button class="btn" onclick="closeModal()">Fermer</button></div>`;
}
function openContact(cid,coid){
  if(!OFFRES_MEMBRES)return;
  const c=cid?CH.find(x=>x.id===cid):null;
  const who=coid&&CO[coid]?CO[coid].n:(c?"les intervenants de « "+c.nom+" »":"");
  openModal(`<h2>Obtenir le contact</h2><p>Accédez aux coordonnées de ${esc(who)} : nom du décideur, téléphone, e-mail.</p>
   <div class="plans">
    <div class="plan"><b>Mise en relation</b><ul><li>1 contact vérifié</li><li>Mise en relation par l'équipe</li></ul><button class="btn" onclick="contactStep(${cid||"null"},${coid?`'${esc(coid)}'`:"null"},'Mise en relation')">Choisir</button></div>
    <div class="plan best"><b>Abonnement Pro</b><ul><li>Contacts illimités</li><li>Alertes appels d'offres par ville</li><li>Export Excel</li></ul><button class="btn primary" onclick="contactStep(${cid||"null"},${coid?`'${esc(coid)}'`:"null"},'Abonnement Pro')">Essai gratuit 14 jours</button></div>
   </div><p class="fine">Laissez vos coordonnées à l'étape suivante, l'équipe vous recontacte pour finaliser.</p>`);
}
function contactStep(cid,coid,offre){
  const c=cid?CH.find(x=>x.id===cid):null;
  openModal(`<h2>${esc(offre)}</h2><p>${c?"Chantier : « "+esc(c.nom)+" ». ":""}${coid&&CO[coid]?"Société : "+esc(CO[coid].n)+". ":""}Laissez vos coordonnées, on vous recontacte rapidement.</p>`+
   demandeForm({type:offre==="Abonnement Pro"?"abonnement":"contact",chantier_id:cid,intervenant_id:coid,offre,btn:"Envoyer ma demande",msgLabel:"Votre besoin (facultatif)",msgPh:"Ex. : je suis fournisseur d'aluminium et je cherche le responsable achats",ok:"Merci ! L'équipe BTP Direct vous recontacte sous 24 h pour la mise en relation."}));
}
function openPlans(){
  if(!OFFRES_MEMBRES)return;
  openModal(`<h2>Abonnement Pro</h2><p>Pour les fournisseurs, sous-traitants et bureaux d'études qui cherchent des chantiers : contacts des décideurs, alertes et exports.</p>
   <div class="plans">
    <div class="plan"><b>Mise en relation</b><ul><li>1 contact vérifié</li><li>Mise en relation par l'équipe</li></ul><button class="btn" onclick="contactStep(null,null,'Mise en relation')">Choisir</button></div>
    <div class="plan best"><b>Abonnement Pro</b><ul><li>Contacts illimités</li><li>Alertes appels d'offres par ville</li><li>Export Excel</li></ul><button class="btn primary" onclick="contactStep(null,null,'Abonnement Pro')">Essai gratuit 14 jours</button></div>
   </div>`);
}
function openAlerte(cid){const c=CH.find(x=>x.id===cid);openModal(`<h2>Suivre ce chantier</h2><p>« ${esc(c.nom)} » : on vous prévient à chaque mise à jour.</p>`+demandeForm({type:"alerte",chantier_id:cid,fields:["nom","telephone","email"],btn:"Activer l'alerte",ok:"C'est noté, vous serez prévenu des mises à jour de ce chantier."}))}
function openPub(){location.hash="#/partenaires"}
/* ---------- Page publique #/partenaires ----------
   Aucun prix ni détail de formule ici : ce fichier est lisible par tout le monde. */
function vPartenaires(){
  return `<section class="hero pk-hero"><div class="wrap"><div>
    <h1>Devenir <em>partenaire</em></h1>
    <p class="lead">BTP Direct réunit les professionnels du BTP, de la construction et de l'architecture au Maroc. Les entreprises du secteur peuvent s'associer à la communauté, sur le site et sur notre page LinkedIn, suivie par environ 12 000 abonnés.</p>
    <button class="btn primary lg" onclick="openPartenaire()">Nous contacter</button></div>
  </div></section>
  <div class="wrap">
   <section class="blk"><div class="sec-h"><div><h2>Ce que permet un partenariat</h2><p>Exemples de présentation.</p></div></div>
    <div class="pk-ou"><figure><div class="pk-post"><div class="pk-post-h"><img src="logo.webp" alt="" width="40" height="40"><div><b>BTP Direct</b><small>Publication en partenariat</small></div></div><p>Votre actualité, votre produit ou votre savoir-faire, présenté aux professionnels du BTP.</p><div class="pk-vis"><span>Votre visuel</span></div></div><figcaption><b>Sur LinkedIn</b> Des publications consacrées à votre entreprise, signalées comme partenariat.</figcaption></figure>
     <figure><div class="pk-site"><div class="pk-barre"><i></i><i></i><i></i><span>btpdirecte.com</span></div><div class="pk-ban"><span class="lbl">Publicité</span><span>Votre bannière</span></div><div class="pk-lignes"><i></i><i></i><i></i></div></div><figcaption><b>Sur le site</b> Votre bannière, vue par les membres qui suivent les chantiers.</figcaption></figure>
     <figure><div class="pk-fiche"><div class="pk-fiche-h"><span>Logo</span><div><b>Votre entreprise</b><small>Votre métier · Votre ville</small></div></div><p>Votre présentation, vos spécialités et vos références.</p><div class="pk-fiche-b"><span class="tag">Entreprise vérifiée</span><span class="tag">Téléphone</span><span class="tag">E-mail</span><span class="tag">Site web</span></div></div><figcaption><b>Dans l'annuaire${ANNUAIRE_ON?"":" (ouverture prochaine)"}</b> La page de votre entreprise, consultée gratuitement par les membres.</figcaption></figure></div></section>
   <section class="blk" style="padding-top:0"><div class="pk-bas"><div><h2>Comment ça se passe</h2><ol class="steps"><li><span class="n">1</span><div><b>Vous nous contactez</b><span class="muted">Quelques mots sur votre entreprise suffisent.</span></div></li>
      <li><span class="n">2</span><div><b>Vous recevez notre présentation</b><span class="muted">On vous l'envoie par e-mail, et on répond à vos questions par e-mail.</span></div></li>
      <li><span class="n">3</span><div><b>On prépare tout avec vous</b><span class="muted">Vous validez les textes et les visuels avant la mise en ligne.</span></div></li></ol></div>
     <div class="panel pk-ct"><h2>Parlons de votre entreprise</h2><p class="muted">Laissez vos coordonnées, nous vous envoyons notre présentation par e-mail.</p><button class="btn brand2 lg" onclick="openPartenaire()">Nous contacter</button></div></div></section>
  </div>`;
}
function openPartenaire(){openModal(`<h2>Nous contacter</h2><p>Laissez vos coordonnées, nous vous envoyons notre présentation par e-mail.</p>`+
  demandeForm({type:"pub",offre:"Devenir partenaire",societeRequise:true,emailRequis:true,btn:"Envoyer",msgLabel:"Votre message (facultatif)",msgPh:"Votre activité, ce que vous aimeriez présenter…",ok:"Merci ! L'équipe BTP Direct vous envoie sa présentation par e-mail."}))}
const partBande=()=>`<div class="off-plus pk-bande"><div><h3>Votre entreprise travaille dans le BTP ?</h3><p>Annuaire, page LinkedIn, site : voyez comment devenir partenaire de BTP Direct.</p></div><a class="btn brand2" href="#/partenaires">Devenir partenaire</a></div>`;
function openCorrection(cid,ajout){const c=CH.find(x=>x.id===cid);openModal(`<h2>${ajout?"Ajouter votre société":"Proposer une correction"}</h2><p>Chantier : « ${esc(c.nom)} ».</p>`+demandeForm({type:"correction",chantier_id:cid,fields:["nom","societe","telephone","email","message"],msgRequired:true,msgLabel:ajout?"Votre rôle sur ce chantier":"Qu'est-ce qui est inexact ?",btn:"Envoyer",ok:"Merci, votre message a été transmis à l'équipe."}))}
function openClaim(coid){openModal(`<h2>Compléter ma fiche</h2><p>${esc(CO[coid].n)} : logo, présentation, références, liens, badge vérifié et coordonnées visibles par tous les membres. Laissez vos coordonnées, on vous envoie notre présentation et on vérifie que vous représentez bien la société.</p>`+demandeForm({type:"revendication",intervenant_id:coid,offre:"Fiche complète",btn:"Être recontacté",msgLabel:"Votre fonction dans la société",ok:"Merci ! On vous recontacte pour vous présenter l'offre et activer votre fiche complète."}))}
async function share(cid){
  const c=CH.find(x=>x.id===cid);const url=shareUrl(cid);
  try{if(navigator.share){await navigator.share({title:c.nom,url});return}await navigator.clipboard.writeText(url);toast("Lien copié, prêt à partager sur LinkedIn")}
  catch(e){window.open("https://www.linkedin.com/sharing/share-offsite/?url="+encodeURIComponent(url),"_blank","noopener")}
}

/* J'aime, commentaires, partage */
let SOC={cid:null,likes:[],coms:[]};
async function loadSocial(cid){
  const [l,c]=await Promise.all([
    sb.from("jaimes").select("user_id").eq("chantier_id",cid),
    sb.from("commentaires").select("*").eq("chantier_id",cid).order("created_at",{ascending:true})
  ]);
  SOC={cid,likes:(l.data||[]).map(x=>x.user_id),coms:c.data||[]};
  LIKES[cid]=[...SOC.likes];NCOM[cid]=SOC.coms.length;
  drawSocial();
  if(GO_COM){GO_COM=false;const el=$("#social");if(el)setTimeout(()=>el.scrollIntoView({behavior:"smooth",block:"start"}),150)}
}
function drawSocial(){
  const el=$("#social"); if(!el||+el.dataset.cid!==SOC.cid)return;
  const me=SESSION&&SESSION.user.id, can=CAN_SIGNAL(), liked=me&&SOC.likes.includes(me);
  const nL=SOC.likes.length, nC=SOC.coms.length;
  el.innerHTML=`<div class="social-bar">
    <button class="sbtn ${liked?"on":""}" onclick="toggleLike()" ${can?"":"title=\"Réservé aux membres validés\""}>${liked?"♥":"♡"} J'aime${nL?` · ${nL}`:""}</button>
    <button class="sbtn" onclick="focusCom()">💬 Commenter${nC?` · ${nC}`:""}</button>
    <button class="sbtn" onclick="openShare(${SOC.cid})">↗ Partager</button></div>
   <div class="coms">${SOC.coms.map(x=>`<div class="com"><div class="co-logo" style="background:${PALETTE[(x.auteur||"?").length%PALETTE.length]}">${esc(initials(x.auteur))}</div><div style="flex:1;min-width:0"><div class="com-h"><b>${esc(x.auteur||"Membre")}</b>${x.auteur_info?`<span class="muted"> · ${esc(x.auteur_info)}</span>`:""}<span class="muted"> · ${esc(ago(x.created_at))}</span>${(x.user_id===me||IS_ADMIN)?`<button class="com-del" onclick="delCom(${x.id})" title="Supprimer">Supprimer</button>`:""}</div><p>${esc(x.texte)}</p></div></div>`).join("")||'<p class="muted" style="margin:6px 0 0;font-size:14px">Soyez le premier à réagir sur ce chantier.</p>'}</div>
   ${can?`<form class="com-form" onsubmit="sendCom(event)"><textarea id="comTxt" maxlength="2000" required placeholder="Votre commentaire : avancement, info utile, question…"></textarea><button class="btn primary" id="comBtn">Publier</button></form>`:'<p class="muted" style="font-size:13px;margin:12px 0 0">Les J\'aime et les commentaires sont réservés aux membres validés.</p>'}`;
}
function focusCom(){const t=$("#comTxt");if(t){t.focus();t.scrollIntoView({block:"center",behavior:"smooth"})}else toast("Réservé aux membres validés")}
async function toggleLike(){
  if(!CAN_SIGNAL())return toast("Réservé aux membres validés");
  const me=SESSION.user.id, liked=SOC.likes.includes(me);
  SOC.likes=liked?SOC.likes.filter(x=>x!==me):[...SOC.likes,me];drawSocial();
  const r=liked?await sb.from("jaimes").delete().eq("chantier_id",SOC.cid).eq("user_id",me):await sb.from("jaimes").insert({chantier_id:SOC.cid,user_id:me});
  if(r.error){toast("Erreur : "+r.error.message);loadSocial(SOC.cid)}
}
async function sendCom(e){
  e.preventDefault();const t=$("#comTxt").value.trim();if(!t)return;
  const b=$("#comBtn");b.disabled=true;
  const {error}=await sb.from("commentaires").insert({chantier_id:SOC.cid,texte:t});
  if(error){b.disabled=false;return toast("Erreur : "+error.message)}
  await loadSocial(SOC.cid);toast("Commentaire publié");
}
async function delCom(id){
  const {error}=await sb.from("commentaires").delete().eq("id",id);
  if(error)return toast("Erreur : "+error.message);
  loadSocial(SOC.cid);
}
function openShare(cid){
  const c=CH.find(x=>x.id===cid);const url=shareUrl(cid);
  const txt=`🏗️ ${c.nom} (${vNom(c.v)}) sur BTP Direct`;
  openModal(`<h2>Partager ce chantier</h2><p>${esc(c.nom)}</p>
   <div style="display:grid;gap:10px">
    <a class="btn lg" style="background:#0a66c2;border-color:#0a66c2;color:#fff" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}" target="_blank" rel="noopener">Partager sur LinkedIn</a>
    <a class="btn wa lg" href="https://wa.me/?text=${encodeURIComponent(txt+" : "+url)}" target="_blank" rel="noopener">${waI}Envoyer sur WhatsApp</a>
    <button class="btn lg" onclick="navigator.clipboard.writeText('${url}').then(()=>toast('Lien copié')).catch(()=>toast('${url}'))">Copier le lien</button>
   </div><p class="fine">Les personnes qui ne sont pas encore membres seront invitées à s'inscrire.</p>`);
}

const shareUrl=cid=>location.origin+"/c/"+cid;
/* Visionneuse photos */
let LB={list:[],i:0};
function openLb(cid,i){const c=CH.find(x=>x.id===cid);LB={list:c.photos,i};lbShow();$("#lb").classList.add("open")}
function lbShow(){$("#lbImg").src=LB.list[LB.i];$("#lbC").textContent=`${LB.i+1} / ${LB.list.length}`;$("#lb .lp").hidden=$("#lb .ln").hidden=LB.list.length<2}
function lbGo(d){LB.i=(LB.i+d+LB.list.length)%LB.list.length;lbShow()}
function closeLb(){$("#lb").classList.remove("open")}

function goSearch(e){
  e.preventDefault();
  const q=$("#hq").value.trim(), t=$("#ht").value;
  F.types=new Set(t?[t]:[]);F.st=new Set();F.q="";
  const k=Object.keys(VILLES).find(k=>norm(VILLES[k].n)===norm(q)||k===norm(q));
  if(k){location.hash="#/ville/"+k;return}
  const co=q&&Object.keys(CO).find(id=>norm(CO[id].n)===norm(q));
  if(co){location.hash="#/entreprise/"+co;return}
  F.q=q; if(location.hash==="#/chantiers")route(); else location.hash="#/chantiers";
}

function vPourVous(){
  const p=alertePrefs(MEMBRE),t=new Date(vuLe(MEMBRE));
  const l=PUB().filter(c=>matchAlerte(c,p)).sort((a,b)=>new Date(pubLe(b))-new Date(pubLe(a)));
  const neuf=l.filter(c=>new Date(pubLe(c))>t).length;
  const types=[...new Set([...TYPES,...PUB().map(c=>c.type)])];
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Pour vous</div>
   ${(()=>{const m=PUB().filter(c=>c.raw&&c.raw.auteur_id===MEMBRE.user_id);return m.length?`<div class="panel" style="border:2px solid #0a66c2;margin-top:18px"><h2>🎉 Votre chantier est publié, partagez-le !</h2>${m.slice(0,5).map(c=>`<div class="conc"><div><b>${esc(c.nom)}</b><br><small>${esc(vNom(c.v))}</small></div><a class="btn primary" href="#/chantier/${c.id}" onclick="setTimeout(()=>openVisuel(${c.id}),400)">🎨 Créer mon visuel LinkedIn</a></div>`).join("")}</div>`:""})()}
   <div class="page-h"><div><h1>Pour vous</h1><p>${neuf?`<b>${neuf} nouveau${neuf>1?"x":""} chantier${neuf>1?"s":""}</b> depuis votre dernière visite. `:""}Les chantiers qui correspondent à vos alertes.</p></div></div>
   <details class="panel" ${p.villes.length||p.types.length||p.ao?"":"open"}><summary style="cursor:pointer;font-weight:700">🔔 Mes alertes : ${esc(p.villes.length?p.villes.map(vNom).join(", "):"toutes les villes")} · ${esc(p.types.length?p.types.join(", "):"tous les types")}${p.ao?" · appels d'offres uniquement":""} <span style="color:var(--accent)">(modifier)</span></summary>
    <form id="alForm" onsubmit="saveAlertes(event)" style="margin-top:14px">
     <div class="field"><span class="lab">Villes <span class="hint">(aucune cochée = toutes)</span></span><div class="chips">${Object.entries(VILLES).map(([k,c])=>`<label><input type="checkbox" name="alV" value="${k}" ${p.villes.includes(k)?"checked":""}>${esc(c.n)}</label>`).join("")}</div></div>
     <div class="field"><span class="lab">Types de chantier <span class="hint">(aucun coché = tous)</span></span><div class="chips">${types.map(x=>`<label><input type="checkbox" name="alT" value="${esc(x)}" ${p.types.includes(x)?"checked":""}>${esc(x)}</label>`).join("")}</div></div>
     <label class="check"><input type="checkbox" id="alAo" ${p.ao?"checked":""}>Seulement les appels d'offres</label>
     <button class="btn primary" id="alBtn">Enregistrer mes alertes</button>
    </form></details>
   ${l.length?`<div class="grid">${l.map(c=>(new Date(pubLe(c))>t?c=>`<div><span class="nouveau">NOUVEAU</span>${card(c)}</div>`:card)(c)).join("")}</div>`:emptyBox("Aucun chantier ne correspond à vos alertes pour le moment. Élargissez vos villes ou vos types ci-dessus.")}
  </div>`;
}
async function saveAlertes(e){
  e.preventDefault();const btn=$("#alBtn");btn.disabled=true;btn.textContent="Enregistrement…";
  const villes=$$('input[name="alV"]:checked').map(i=>i.value),types=$$('input[name="alT"]:checked').map(i=>i.value),ao=$("#alAo").checked;
  const {error}=await sb.rpc("mes_alertes",{villes,types,ao});
  if(error){console.error(error);btn.disabled=false;btn.textContent="Enregistrer mes alertes";return toast("Enregistrement impossible pour le moment.")}
  Object.assign(MEMBRE,{alerte_villes:villes,alerte_types:types,alerte_ao:ao});route();toast("Vos alertes sont enregistrées");
}
function marquerVu(){
  if(!MEMBRE||MEMBRE.statut!=="valide")return;
  sb.rpc("alertes_vues").then(({error})=>{if(!error){MEMBRE.vu_le=new Date().toISOString();updateNav()}},()=>{});
}
/* Admin : membres concernés par un chantier */
function openConcernes(cid){
  const c=CH.find(x=>x.id===cid);if(!c)return;
  const l=(ADM.mem||[]).filter(m=>m.statut==="valide"&&matchAlerte(c,alertePrefs(m)));
  const url=location.origin+"/c/"+c.id;
  openModal(`<h2>Membres concernés</h2><p>« ${esc(c.nom)} » (${esc(vNom(c.v))}, ${esc(c.type)}) correspond aux alertes de <b>${l.length}</b> membre${l.length>1?"s":""}. Chaque bouton ouvre WhatsApp avec un message déjà écrit.</p>
   ${l.length?l.map(m=>{const tel=(m.telephone||"").replace(/[^\d]/g,"").replace(/^0/,"212");const pre=String(m.nom||"").split(" ")[0];
     const msg=encodeURIComponent(`Bonjour ${pre}, un nouveau chantier correspond à vos alertes sur BTP Direct : ${c.nom} (${vNom(c.v)}). Découvrez-le ici : ${url}`);
     return `<div class="conc"><div><b>${esc(m.nom||"")}</b><br><small>${esc([m.societe,m.profil].filter(Boolean).join(" · "))}</small></div>${tel?`<a class="btn wa" href="https://wa.me/${tel}?text=${msg}" target="_blank" rel="noopener">WhatsApp</a>`:'<small>pas de numéro</small>'}</div>`}).join(""):'<div class="empty">Aucun membre validé n\'a d\'alerte qui correspond à ce chantier.</div>'}`);
}

/* ---------- Je suis intéressé ---------- */
function openInteret(cid){
  const c=CH.find(x=>x.id===cid);if(!c)return;
  const mo=c.ints.find(i=>i[0]==="Maître d'ouvrage"),eg=c.ints.find(i=>i[0]==="Entreprise générale");
  const opts=[mo&&["Maître d'ouvrage : "+CO[mo[1]].n,mo[1]],eg&&["Entreprise principale : "+CO[eg[1]].n,eg[1]],["Je ne sais pas, l'équipe BTP Direct choisit le bon contact",""]].filter(Boolean);
  openModal(`<h2>Je suis intéressé</h2><p>« ${esc(c.nom)} ». L'équipe BTP Direct transmet votre intérêt au bon interlocuteur et vous met en relation.</p>
   <form id="intForm" onsubmit="sendInteret(event,${c.id})"><div id="intErr"></div>
    <div class="field"><span class="lab">Qui voulez-vous joindre ?</span><div class="radios" style="flex-direction:column;align-items:flex-start">${opts.map((o,i)=>`<label><input type="radio" name="intQ" value="${esc(o[1])}" data-l="${esc(o[0])}" ${i===0?"checked":""}>${esc(o[0])}</label>`).join("")}</div></div>
    <div class="field"><label for="intMsg">Ce que vous proposez</label><textarea id="intMsg" required maxlength="3000" placeholder="Ex. : nous fournissons les menuiseries aluminium, nous aimerions être consultés."></textarea></div>
    ${MEMBRE?`<p class="fine" style="margin-top:0">Envoyé avec vos coordonnées : ${esc(MEMBRE.nom||"")}${MEMBRE.societe?", "+esc(MEMBRE.societe):""}, ${esc(MEMBRE.telephone||MEMBRE.email||"")}.</p>`:""}
    <button class="btn primary lg" style="width:100%" id="intBtn">Envoyer</button></form>`);
}
async function sendInteret(e,cid){
  e.preventDefault();const btn=$("#intBtn");btn.disabled=true;btn.textContent="Envoi…";
  const q=document.querySelector('input[name="intQ"]:checked');const m=MEMBRE||{};
  const {error}=await sb.from("demandes").insert({type:"interet",chantier_id:cid,intervenant_id:q&&q.value?q.value:null,offre:q?q.dataset.l.slice(0,100):null,
    nom:m.nom||null,societe:m.societe||null,telephone:m.telephone||null,email:m.email||(SESSION&&SESSION.user.email)||null,message:$("#intMsg").value.trim()});
  if(error){console.error(error);$("#intErr").innerHTML='<div class="err">L\'envoi n\'a pas abouti. Réessayez dans un instant.</div>';btn.disabled=false;btn.textContent="Envoyer";return}
  $("#modalC").innerHTML=`<button class="x" onclick="closeModal()" aria-label="Fermer">×</button><div class="success" style="padding:20px 0"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="padding:0">C'est transmis !</h2><p>L'équipe BTP Direct contacte l'interlocuteur et revient vers vous très vite.</p><button class="btn" onclick="closeModal()">Fermer</button></div>`;
}

/* ---------- Étapes d'avancement ---------- */
let ETAPES=[];
async function loadEtapes(cid){
  const el=$("#etapes");if(!el)return;
  let l=[];try{const {data,error}=await sb.from("chantier_etapes").select("*").eq("chantier_id",cid).order("date_etape",{ascending:true});if(!error)l=data||[]}catch(e){}
  ETAPES=l;
  const c=CH.find(x=>x.id===cid);
  if(!l.length||!c||!$("#etapes"))return;
  $("#etapes").innerHTML=`<h2>Avancement</h2><div style="display:flex;justify-content:space-between;font-size:13.5px"><span class="muted">${esc(STATUTS[c.st]?STATUTS[c.st].l:"")}</span><b>${c.av} %</b></div><div class="barre"><i style="width:${Math.max(0,Math.min(100,c.av))}%"></i></div>
   <ul class="etapes">${l.map((s,i)=>`<li><span class="d">${esc(new Date(s.date_etape).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}))}</span><b>${esc(s.titre)}</b>${s.texte?`<p>${esc(s.texte)}</p>`:""}${(s.photos||[]).length?`<div class="ph">${s.photos.map((u,j)=>`<img src="${esc(u)}" alt="" loading="lazy" onclick="openLbEt(${i},${j})">`).join("")}</div>`:""}</li>`).join("")}</ul>`;
}
function openLbEt(i,j){LB={list:ETAPES[i].photos,i:j};lbShow();$("#lb").classList.add("open")}
/* Admin : étapes dans l'éditeur */
async function drawEtAdm(cid){
  const el=$("#etAdm");if(!el)return;
  const {data,error}=await sb.from("chantier_etapes").select("*").eq("chantier_id",cid).order("date_etape",{ascending:true});
  if(error){el.innerHTML='<p class="muted" style="font-size:13px">Collez d\'abord le texte « 10-alertes-annuaire.sql » dans Supabase pour activer les étapes.</p>';return}
  ETAPES=data||[];
  el.innerHTML=(ETAPES.length?ETAPES.map(s=>`<div class="et-adm"><div><b>${esc(s.titre)}</b><br><small class="muted">${esc(new Date(s.date_etape).toLocaleDateString("fr-FR"))} · ${(s.photos||[]).length} photo(s)</small></div><button type="button" class="btn" style="padding:4px 10px" onclick="delEtape(${+s.id},${cid},this)">×</button></div>`).join(""):'<p class="muted" style="font-size:13px;margin:0">Aucune étape pour le moment.</p>')+
   `<button type="button" class="btn" style="margin-top:10px;width:100%" onclick="openEtape(${cid})">+ Ajouter une étape</button>`;
}
let ET_PH=[];
function openEtape(cid){
  ET_PH=[];
  openModal(`<h2>Nouvelle étape</h2><p>Elle s'affiche sur la fiche, dans « Avancement », avec ses photos.</p><form onsubmit="saveEtape(event,${cid})"><div id="etErr"></div>
   <div class="row"><div class="field"><label for="etD">Date</label><input id="etD" type="date" required value="${jour()}"></div>
   <div class="field"><label for="etT">Titre</label><input id="etT" required minlength="2" maxlength="200" placeholder="Ex. Gros œuvre terminé, Pose de la façade…"></div></div>
   <div class="field"><label for="etX">Détails <span class="hint">(facultatif)</span></label><textarea id="etX" maxlength="3000"></textarea></div>
   <div class="thumbs" id="etPh"></div>
   <label class="drop" style="padding:12px;margin:8px 0 14px"><b>+ Ajouter des photos</b><input type="file" accept="image/*" multiple onchange="addEtPh(this)"></label>
   <button class="btn primary lg" style="width:100%" id="etBtn">Ajouter l'étape</button></form>`);
}
async function addEtPh(inp){
  const files=[...inp.files];inp.value="";
  for(const f of files){toast("Envoi de la photo…");try{ET_PH.push(await uploadPhoto(f,"etapes"))}catch(e){toast("Erreur photo : "+(e.message||e))}}
  $("#etPh").innerHTML=ET_PH.map(u=>`<div class="ph"><img src="${esc(u)}" alt=""></div>`).join("");
}
async function saveEtape(e,cid){
  e.preventDefault();const btn=$("#etBtn");btn.disabled=true;
  const {error}=await sb.from("chantier_etapes").insert({chantier_id:cid,date_etape:$("#etD").value,titre:$("#etT").value.trim(),texte:$("#etX").value.trim()||null,photos:ET_PH});
  if(error){btn.disabled=false;$("#etErr").innerHTML=`<div class="err">Erreur : ${esc(error.message)}</div>`;return}
  closeModal();drawEtAdm(cid);toast("Étape ajoutée");
}
async function delEtape(id,cid,btn){
  if(btn.dataset.ok!=="1"){btn.dataset.ok="1";btn.textContent="Supprimer ?";return}
  const {error}=await sb.from("chantier_etapes").delete().eq("id",id);if(error)return toast("Erreur : "+error.message);drawEtAdm(cid);
}

/* ---------- Marchés publics attribués ---------- */
const egOf=c=>c.ints.find(i=>i[0]==="Entreprise générale");
const moOf=c=>c.ints.find(i=>i[0]==="Maître d'ouvrage");
const mpListe=()=>PUB().filter(c=>c.pub&&(egOf(c)||c.raw.ao_reference||c.raw.date_attribution)).sort((a,b)=>new Date(pubLe(b))-new Date(pubLe(a)));
function mpPanel(c){
  const r=c.raw||{},eg=egOf(c),mo=moOf(c),lien=/^https:\/\//i.test(r.ao_lien||"")?r.ao_lien:"";
  if(!c.pub||!(eg||r.ao_reference||r.date_attribution||lien))return "";
  const row=(k,v)=>v?`<div class="lockrow"><span>${k}</span><span>${v}</span></div>`:"";
  return `<div class="panel mp"><h2>Marché public attribué</h2>
   ${row("Maître d'ouvrage",mo?`<a href="#/entreprise/${esc(mo[1])}">${esc(CO[mo[1]].n)}</a>`:"")}
   ${row("Attributaire",eg?`<a href="#/entreprise/${esc(eg[1])}">${esc(CO[eg[1]].n)}</a>`:"")}
   ${row("Montant",c.montant!=="n.c."?esc(c.montant):"")}
   ${row("Attribué le",esc(r.date_attribution||""))}
   ${row("Référence de l'appel d'offres",esc(r.ao_reference||""))}
   <div class="co-links">${lien?`<a class="btn" href="${esc(lien)}" target="_blank" rel="noopener nofollow">Voir l'appel d'offres officiel ↗</a>`:""}<button class="btn primary" onclick="openInteret(${c.id})">✋ Je suis intéressé</button></div>
   <p class="muted" style="font-size:13px;margin:10px 0 0">Fournisseur ou sous-traitant ? Proposez vos services à ${eg?esc(CO[eg[1]].n):"l'entreprise retenue"} : l'équipe BTP Direct fait la mise en relation.</p></div>`;
}
function vMarches(){
  const l=mpListe();
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Marchés publics attribués</div>
   <div class="page-h"><div><h1>Marchés publics attribués</h1><p>Qui a gagné, et pour quel chantier. Les appels d'offres officiels restent sur marchespublics.gov.ma.</p></div></div>
   ${l.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th>Chantier</th><th class="hide-sm">Maître d'ouvrage</th><th>Attributaire</th><th class="hide-sm">Montant</th><th class="hide-sm">Attribué le</th><th></th></tr></thead><tbody>
   ${l.map(c=>{const eg=egOf(c),mo=moOf(c),lien=/^https:\/\//i.test(c.raw.ao_lien||"")?c.raw.ao_lien:"";return `<tr><td><a href="#/chantier/${c.id}" style="font-weight:600;text-decoration:none">${esc(c.nom)}</a><br><small class="muted">${esc(vNom(c.v))} · ${esc(c.type)}</small></td>
    <td class="hide-sm">${mo?`<a href="#/entreprise/${esc(mo[1])}">${esc(CO[mo[1]].n)}</a>`:"—"}</td><td>${eg?`<a href="#/entreprise/${esc(eg[1])}">${esc(CO[eg[1]].n)}</a>`:"—"}</td>
    <td class="hide-sm">${esc(c.montant)}</td><td class="hide-sm">${esc(c.raw.date_attribution||"—")}</td>
    <td><div class="acts">${lien?`<a class="btn" href="${esc(lien)}" target="_blank" rel="noopener nofollow">AO officiel ↗</a>`:""}<button class="btn" onclick="openInteret(${c.id})">Intéressé</button></div></td></tr>`}).join("")}
   </tbody></table></div>`:emptyBox("Les marchés publics attribués apparaîtront ici.")}
  </div>`;
}

/* ---------- Annuaire : filtres ---------- */
function filtreCo(){
  const q=norm($("#cfQ").value),k=$("#cfK").value,v=$("#cfV").value;let n=0;
  const u1=$(".co-une");if(u1)u1.hidden=!!(q||k||v);
  $$(".co-grp .co-item").forEach(a=>{const ok=(!q||a.dataset.n.includes(q))&&(!k||a.dataset.k===k)&&(!v||a.dataset.v===v);a.hidden=!ok;if(ok)n++});
  $$(".co-grp").forEach(g=>{g.hidden=!g.querySelector(".co-item:not([hidden])")});
  $("#cfN").textContent=n+" entreprise"+(n>1?"s":"");
}
const coOuvert=id=>!!(CO[id]&&CO[id].tel);
/* Coordonnées d'une fiche complète, données par la base aux membres connectés seulement */
async function loadCoPub(id){
  if(!$("#coCoord"))return;
  let d=null;try{const {data,error}=await sb.rpc("fiche_contact",{eid:id});if(!error)d=data&&data[0]}catch(e){}
  const el=$("#coCoord");if(!el||location.hash!=="#/entreprise/"+id)return;
  const t=d&&d.r_telephone,m=d&&d.r_email;
  el.innerHTML=`<h2>Coordonnées</h2>${d&&(d.r_dirigeant||t||m)?`${d.r_dirigeant?`<div class="lockrow"><span>Contact</span><b>${esc(d.r_dirigeant)}</b></div>`:""}${t?`<div class="lockrow"><span>Téléphone</span><a href="tel:${esc(t.replace(/[^\d+]/g,""))}">${esc(t)}</a></div>`:""}${m?`<div class="lockrow"><span>E-mail</span><a href="mailto:${esc(m)}" style="overflow-wrap:anywhere">${esc(m)}</a></div>`:""}`:`<p class="muted" style="font-size:14px;margin:0">Coordonnées bientôt disponibles.</p>${OFFRES_MEMBRES?`<button class="btn primary" onclick="openContact(null,'${esc(id)}')">Obtenir le contact</button>`:""}`}`;
}
async function loadCoPriv(id){
  const el=$("#coPriv");if(!el||!IS_ADMIN)return;
  const {data,error}=await sb.from("intervenant_contacts").select("*").eq("intervenant_id",id).maybeSingle();
  if(error)return;
  const d=data||{},tel=(d.telephone||"").replace(/[^\d]/g,"").replace(/^0/,"212");
  el.innerHTML=`<div class="panel"><h2>Coordonnées <small class="muted" style="font-weight:400">(${coOuvert(id)?"visibles par les membres":"visibles par vous seul"})</small></h2>
   ${d.dirigeant||d.telephone||d.email?`${d.dirigeant?`<div class="lockrow"><span>Dirigeant</span><b>${esc(d.dirigeant)}</b></div>`:""}${d.telephone?`<div class="lockrow"><span>Téléphone</span><a href="https://wa.me/${tel}" target="_blank" rel="noopener">${esc(d.telephone)}</a></div>`:""}${d.email?`<div class="lockrow"><span>E-mail</span><a href="mailto:${esc(d.email)}">${esc(d.email)}</a></div>`:""}${d.note?`<p class="muted" style="font-size:13px;white-space:pre-line">${esc(d.note)}</p>`:""}`:'<p class="muted" style="font-size:13px;margin:0">Aucune coordonnée. Ajoutez-les avec « Modifier ».</p>'}</div>`;
}
function vNotFound(){return `<div class="wrap"><div class="empty" style="margin:40px 0">Page introuvable. <a href="#/" style="color:var(--accent)">Retour à l'accueil</a></div></div>`}
function vBientot(){
  const li=CFG.LINKEDIN_PAGE||CFG.LINKEDIN_PROFIL;
  return `<section class="hero hero-vis"><div class="wrap" style="grid-template-columns:1fr;text-align:center;padding-top:80px;padding-bottom:90px">
   <div style="max-width:700px;margin:0 auto"><h1>${titreAccueil()}</h1>
   <p class="lead" style="margin-left:auto;margin-right:auto">Qui construit quoi, où et avec qui. Remplissez le formulaire d'inscription et tous les chantiers se débloquent pour vous.</p>
   <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn primary lg" href="#/inscription">🔓 Débloquer tous les chantiers</a><a class="btn lg" style="background:#fff;color:#0e3468;border-color:#fff" href="#/connexion">J'ai déjà un compte</a>${li?`<a class="btn lg" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.4)" href="${esc(li)}" target="_blank" rel="noopener">Suivre sur LinkedIn</a>`:""}</div>
   <p style="margin:22px 0 0;color:#cfdaee;font-size:14px">Plus qu'une plateforme : une communauté du BTP, de la construction et de l'architecture.</p></div>
  </div></section>
  ${offEncart("mob")}
  <section class="blk" id="verrou" hidden><div class="wrap ${OFFRES_SQL?"home-split with-top":""}"><div>
   <div class="sec-h"><div><h2>🔒 <span id="vrN">Les derniers chantiers</span></h2><p>Les fiches complètes, les intervenants et la carte s'ouvrent dès votre inscription.</p></div></div>
   <div class="grid" id="vrGrid"></div>
   <p style="text-align:center;margin:26px 0 0"><a class="btn primary lg" href="#/inscription" onclick="versForm(event)">Rejoindre la plateforme</a></p></div>${OFFRES_SQL?`<div class="home-cote seul">${offEncart("cote")}</div>`:""}</div></section>
  ${offBloc()}
  <section class="blk" id="acces"><div class="wrap"><div class="form-wrap">
   <form class="form" id="insForm" onsubmit="doSignup(event)">
    <h2 style="font-size:24px">Rejoindre la communauté</h2>
    <p class="muted" style="margin:0 0 18px">Architectes, ingénieurs, entreprises, promoteurs, fournisseurs : remplissez ce formulaire. Tous les chantiers se débloquent dès que votre e-mail est confirmé. Les champs marqués <span class="req">*</span> sont obligatoires.</p>
    <div id="insErr"></div>
    <div class="row">
     <div class="field"><label for="iPre">Prénom <span class="req">*</span></label><input id="iPre" required minlength="2" maxlength="100" autocomplete="given-name"></div>
     <div class="field"><label for="iNom">Nom <span class="req">*</span></label><input id="iNom" required minlength="2" maxlength="100" autocomplete="family-name"></div>
     <div class="field"><label for="iSoc">Société <span class="req">*</span></label><input id="iSoc" required minlength="2" maxlength="200" autocomplete="organization"></div>
     <div class="field"><label for="iTel">Téléphone / WhatsApp <span class="req">*</span></label><input id="iTel" type="tel" required maxlength="50" autocomplete="tel" placeholder="06 12 34 56 78"></div>
     <div class="field"><label for="iMail">E-mail <span class="req">*</span></label><input id="iMail" type="email" required maxlength="200" autocomplete="email"></div>
     <div class="field"><label for="iProf">Vous êtes <span class="req">*</span></label><select id="iProf" required><option value="">Choisir…</option>${PROFILS.map(x=>`<option>${esc(x)}</option>`).join("")}</select></div>
     <div class="field"><label for="iVille">Votre ville</label><select id="iVille"><option value="">Choisir…</option>${Object.entries(VILLES).map(([k,c])=>`<option value="${k}">${esc(c.n)}</option>`).join("")}<option value="autre">Autre ville</option></select></div>
     <div class="field" style="grid-column:1/-1"><label for="iLi">Lien de votre profil LinkedIn <span class="req">*</span> <span class="hint">(visible par l'équipe BTP Direct)</span></label><input id="iLi" type="text" inputmode="url" autocapitalize="off" required maxlength="300" placeholder="https://www.linkedin.com/in/votre-nom"></div>
     <div class="field"><label for="iPwd">Mot de passe <span class="req">*</span> <span class="hint">(8 caractères minimum)</span></label><input id="iPwd" type="password" required minlength="8" autocomplete="new-password"></div>
     <div class="field"><label for="iPwd2">Confirmez le mot de passe <span class="req">*</span></label><input id="iPwd2" type="password" required minlength="8" autocomplete="new-password"></div>
    </div>
    <div class="field"><span class="lab">Ce qui vous intéresse</span><div class="radios">${INTERETS.map(x=>`<label><input type="checkbox" name="iInt" value="${esc(x)}">${esc(x)}</label>`).join("")}</div></div>
    <label class="check"><input type="checkbox" id="iOk" required>J'accepte d'être contacté par BTP Direct au sujet de mon inscription.</label>
    <button class="btn primary lg" style="width:100%" id="iBtn">Rejoindre la communauté</button>
    <p class="fine">Déjà inscrit ? <a href="#/connexion" style="color:var(--accent);font-weight:600">Se connecter</a></p>
   </form>
   <aside><div class="side-box"><h3>Dans la communauté</h3><ol class="steps"><li><span class="n">1</span><div><b>Les chantiers du Maroc</b><span class="muted">Qui construit quoi, où, avec quels intervenants. Les appels d'offres par ville.</span></div></li><li><span class="n">2</span><div><b>Les acteurs du secteur</b><span class="muted">Maîtres d'ouvrage, architectes, bureaux d'études, entreprises, fournisseurs.</span></div></li><li><span class="n">3</span><div><b>Échanger entre pros</b><span class="muted">Aimez, commentez et partagez les chantiers, signalez-en de nouveaux.</span></div></li></ol></div></aside>
  </div></div></section>`;
}
async function doSignup(e){
  e.preventDefault();
  const g=id=>$(id).value.trim()||null;
  let li=$("#iLi").value.trim();if(li&&!/^https?:\/\//i.test(li))li="https://"+li;li=li.replace(/^http:/i,"https:");
  if(!/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|company|pub)\/[^\s]+/i.test(li)){$("#insErr").innerHTML='<div class="err">Indiquez le lien de votre profil LinkedIn, par exemple https://www.linkedin.com/in/votre-nom (sur LinkedIn : votre photo › Voir le profil, puis copiez l\'adresse).</div>';$("#insErr").scrollIntoView({block:"center"});return}
  if($("#iPwd").value!==$("#iPwd2").value){$("#insErr").innerHTML='<div class="err">Les deux mots de passe ne sont pas identiques.</div>';$("#insErr").scrollIntoView({block:"center"});return}
  const btn=$("#iBtn");btn.disabled=true;btn.textContent="Création du compte…";$("#insErr").innerHTML="";
  const v=$("#iVille").value;
  const meta={linkedin:li,nom:[g("#iPre"),g("#iNom")].filter(Boolean).join(" "),societe:g("#iSoc"),telephone:g("#iTel"),profil:$("#iProf").value,
    ville:v==="autre"?"Autre":(VILLES[v]?VILLES[v].n:null),interets:$$('input[name="iInt"]:checked').map(i=>i.value)};
  const {data,error}=await sb.auth.signUp({email:g("#iMail"),password:$("#iPwd").value,options:{data:meta,emailRedirectTo:location.href.split("#")[0]}});
  if(error){
    console.error(error);
    const m=/registered|already/i.test(error.message)?"Un compte existe déjà avec cet e-mail. <a href=\"#/connexion\">Connectez-vous</a>.":/password/i.test(error.message)?"Mot de passe trop simple : choisissez-en un plus long.":"L'inscription n'a pas abouti ("+esc(error.message)+"). Réessayez dans un instant.";
    $("#insErr").innerHTML=`<div class="err">${m}</div>`;$("#insErr").scrollIntoView({block:"center"});btn.disabled=false;btn.textContent="Rejoindre la communauté";return}
  if(data.session){SESSION=data.session;await checkAdmin();await refresh();location.hash="#/";route();return}
  $("#insForm").outerHTML=`<div class="form success"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="border:0;padding:0;margin:0;font-size:24px">Merci de rejoindre la communauté !</h2><p style="margin:12px 0 8px">📩 <b>Dernière étape : activez votre compte.</b> Nous venons de vous envoyer un e-mail de BTP Direct. Ouvrez-le et cliquez sur le lien de confirmation. Pensez à vérifier vos spams.</p><p style="margin:0">🔓 Dès que vous cliquez sur ce lien, <b>tous les chantiers se débloquent</b>.</p></div>`;
}
/* Visiteur non inscrit : les derniers chantiers, verrouillés */
async function loadVerrou(){
  let l=[];try{const {data,error}=await sb.rpc("apercu_public");if(!error)l=data||[]}catch(e){}
  const g=$("#vrGrid");if(!g||!l.length)return;
  const n=Number(l[0].total)||l.length;
  $("#vrN").textContent=n>1?`${n} chantiers à débloquer`:"1 chantier à débloquer";
  g.innerHTML=l.map((c,i)=>{const v=vNom(c.ville_id)||"Maroc",ph=/^data:image\/jpeg;base64,[\w+/=]+$/.test(c.photo||"");
    return `<a class="card" href="#/inscription" onclick="versForm(event)" aria-label="Chantier verrouillé à ${esc(v)} : inscrivez-vous pour débloquer"><div class="thumb">${ph?`<img src="${c.photo}" alt="" style="filter:blur(3px);transform:scale(1.06)">`:scene(i+1,0)}<span style="position:absolute;inset:0;display:grid;place-items:center;background:rgba(14,52,104,.3);font-size:34px" aria-hidden="true">🔒</span></div><div class="card-b"><div class="loc">${pin}<b>${esc(v)}</b></div></div></a>`}).join("");
  $("#verrou").hidden=false;
}
/* Image floutée des chantiers verrouillés : préparée ici quand l'administrateur est connecté.
   Les visiteurs ne reçoivent que cette petite image, jamais l'adresse de la vraie photo. */
let APERCUS_EN_COURS=false;
async function majApercus(){
  if(!IS_ADMIN||APERCUS_EN_COURS)return;APERCUS_EN_COURS=true;
  try{
    const {data,error}=await sb.from("chantier_apercus").select("chantier_id,source");if(error)return;
    const fait={};(data||[]).forEach(x=>fait[x.chantier_id]=x.source);
    const L=PUB().filter(c=>/^https:/.test(c.photos[0]||"")&&fait[c.id]!==c.photos[0]).slice(0,24);
    for(const c of L){
      const src=c.photos[0],im=await imgFrom(src);if(!im)continue;
      const w=56,h=Math.max(1,Math.min(112,Math.round(w*im.height/im.width))),cv=document.createElement("canvas");cv.width=w;cv.height=h;
      const x=cv.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(im,0,0,w,h);
      const r=await sb.from("chantier_apercus").upsert({chantier_id:c.id,image:cv.toDataURL("image/jpeg",.7),source:src,maj_le:new Date().toISOString()});
      if(r.error)break;
    }
  }catch(e){console.error(e)}finally{APERCUS_EN_COURS=false}
}
function versForm(e){if(e)e.preventDefault();const f=$("#acces");if(f)f.scrollIntoView({behavior:"smooth"})}
function vAttente(){
  const ref=MEMBRE&&MEMBRE.statut==="refuse";
  const wa=waLink("Bonjour BTP Direct, je viens de m'inscrire sur la plateforme ("+(SESSION.user.email||"")+").");
  return `<div class="wrap"><div class="form success" style="max-width:620px;margin:48px auto">
   <div class="ic" style="${ref?"background:var(--ao-soft);color:var(--ao)":""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">${ref?'<path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'}</svg></div>
   <h2 style="border:0;padding:0;margin:0;font-size:26px">${ref?"Accès non ouvert":"Votre inscription est reçue"}</h2>
   <p>${ref?"Votre accès à la plateforme n'est pas ouvert. Contactez-nous si vous pensez qu'il s'agit d'une erreur.":`Merci ${esc(MEMBRE&&MEMBRE.nom||"")} de rejoindre la communauté BTP Direct ! Votre accès n'est pas encore ouvert. Cliquez sur « Vérifier à nouveau », ou écrivez-nous si le problème continue.`}</p>
   <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn" onclick="recheck(this)">Vérifier à nouveau</button>${wa?`<a class="btn wa" href="${wa}" target="_blank" rel="noopener">${waI}Nous écrire</a>`:""}<button class="btn" onclick="logout()">Se déconnecter</button></div>
  </div></div>`;
}
async function recheck(btn){btn.disabled=true;await checkAdmin();await refresh();route();if(!ACCESS())toast("Votre accès n'est pas encore ouvert")}
async function shareSite(){const url=location.href.split("#")[0];try{if(navigator.share){await navigator.share({title:"BTP Direct · Chantiers du Maroc",url});return}await navigator.clipboard.writeText(url);toast("Lien copié")}catch(e){}}
function vSetup(msg){
  return `<div class="wrap"><div class="panel" style="max-width:640px;margin:40px auto"><h2>Configuration à terminer</h2><p class="muted" style="margin:0">${msg}</p></div></div>`;
}

/* =========================================================
   ESPACE ADMINISTRATEUR
   ========================================================= */
function vLogin(admin){
  return `<div class="wrap"><div class="login"><form class="form" onsubmit="doLogin(event)">
   <h2 style="font-size:22px">${admin?"Espace équipe":"Connexion"}</h2><p class="muted" style="margin:0 0 16px">${admin?"Réservé aux administrateurs BTP Direct.":`Pas encore de compte ? <a href="#/inscription" style="color:var(--accent);font-weight:600">Inscrivez-vous</a>`}</p><div id="lgErr"></div>
   <div class="field"><label for="lgE">E-mail</label><input id="lgE" type="email" required autocomplete="username"></div>
   <div class="field"><label for="lgP">Mot de passe</label><input id="lgP" type="password" required autocomplete="current-password"></div>
   <button class="btn primary lg" style="width:100%" id="lgB">Se connecter</button>
   <p style="text-align:center;margin:14px 0 0"><a href="#/" onclick="forgot();return false" class="muted" style="font-size:13px">Mot de passe oublié ?</a></p>
  </form></div></div>`;
}
async function doLogin(e){
  e.preventDefault();const b=$("#lgB");b.disabled=true;b.textContent="Connexion…";
  const {data,error}=await sb.auth.signInWithPassword({email:$("#lgE").value.trim(),password:$("#lgP").value});
  if(error){$("#lgErr").innerHTML=`<div class="err">${/confirm/i.test(error.message)?"Confirmez d'abord votre adresse e-mail grâce au lien reçu par e-mail.":"E-mail ou mot de passe incorrect."}</div>`;b.disabled=false;b.textContent="Se connecter";return}
  SESSION=data.session;await checkAdmin();await refresh();
  if(location.hash==="#/connexion")location.hash=IS_ADMIN?"#/admin":"#/"; else route();
}
async function forgot(){
  const em=$("#lgE").value.trim();
  if(!em){$("#lgErr").innerHTML='<div class="err">Saisissez d\'abord votre e-mail ci-dessus.</div>';return}
  const {error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.href.split("#")[0]});
  toast(error?"Erreur : "+error.message:"E-mail de réinitialisation envoyé");
}
function newPasswordModal(){
  openModal(`<h2>Nouveau mot de passe</h2><p>Choisissez votre nouveau mot de passe.</p><form onsubmit="setPwd(event)"><div class="field"><label for="np">Nouveau mot de passe</label><input id="np" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn primary lg" style="width:100%">Enregistrer</button></form>`);
}
async function setPwd(e){e.preventDefault();const {error}=await sb.auth.updateUser({password:$("#np").value});closeModal();toast(error?"Erreur : "+error.message:"Mot de passe modifié");location.hash=IS_ADMIN?"#/admin":"#/"}
async function logout(){await sb.auth.signOut();SESSION=null;IS_ADMIN=false;MEMBRE=null;ADM={sig:[],dem:[],ins:[],mem:[],off:[]};await refresh();location.hash="#/";route()}

function admTabs(cur){
  const nS=ADM.sig.filter(s=>s.etat==="nouveau").length, nD=ADM.dem.filter(d=>!d.traite).length;
  const t=[["signalements","Signalements",nS],["chantiers","Chantiers",0],["offres","Offres d'emploi",(ADM.off||[]).filter(o=>o.etat==="attente").length],["demandes","Demandes",nD],["entreprises","Entreprises",0],["inscrits","Inscrits",(ADM.mem||[]).filter(x=>x.statut==="attente").length],["contributeurs","Contributeurs",0],["publicites","Publicités",0],["reglages","Réglages",0]];
  return `<div class="crumbs"><a href="#/">Accueil</a> › Modération</div>
   <div class="page-h"><div><h1>Espace équipe</h1><p>Connecté : ${esc(SESSION.user.email)} · <a href="#/" onclick="logout();return false" style="color:var(--accent)">Se déconnecter</a></p></div><a class="btn primary" href="#/admin/edit/nouveau">+ Nouveau chantier</a></div>
   <div class="tabs">${t.map(([k,l,n])=>`<a href="#/admin/${k}" ${k===cur?'aria-current="page"':""}>${l}${n?`<span class="n">${n}</span>`:""}</a>`).join("")}</div>`;
}

/* Signalements */
let SIG_ALL=false;
function vAdmSig(){
  const list=ADM.sig.filter(s=>SIG_ALL||s.etat==="nouveau");
  const etat={nouveau:"",publie:'<span class="badge b-fini">Fiche créée</span>',rejete:'<span class="badge b-ao">Rejeté</span>'};
  return `<div class="wrap">${admTabs("signalements")}
   <div class="toolbar"><span class="muted">${list.length} signalement${list.length>1?"s":""} ${SIG_ALL?"au total":"en attente"}</span><label class="opt" style="padding:0"><input type="checkbox" ${SIG_ALL?"checked":""} onchange="SIG_ALL=this.checked;route()">Afficher aussi les signalements traités</label></div>
   ${list.length?`<div class="queue">${list.map(s=>{
     const ints=Object.entries(s.intervenants||{});const ct=s.contributeur_contact||"";
     const tel=ct.replace(/[^\d+]/g,"");const isMail=/@/.test(ct);
     const wa=!isMail&&tel.length>=9?`https://wa.me/${tel.replace(/^\+/,"").replace(/^0/,"212")}?text=${encodeURIComponent("Bonjour, merci pour votre signalement « "+s.nom+" » sur BTP Direct. Pourriez-vous nous préciser")}`:"";
     return `<div class="q-item ${s.etat!=="nouveau"?"ok":""}"><div class="thumb">${imgOr(s.photos[0],s.id+90,1)}</div>
     <div><h3>${esc(s.nom)} ${etat[s.etat]||""}</h3><p>${esc(s.type||"")} · ${esc(vNom(s.ville_id))}${s.quartier?" · "+esc(s.quartier):""} · ${esc(ago(s.created_at))}</p>
      ${s.note?`<p>${esc(s.note)}</p>`:""}
      <div class="kv">${ints.map(([r,n])=>`<b>${esc(r)} :</b> ${esc(n)}`).join(" · ")}</div>
      <div class="kv"><b>Par :</b> ${esc(s.contributeur_nom||"Anonyme")}${ct?" · "+esc(ct):""}${s.citer?"":" · ne pas citer"}${s.source_url&&/^https?:/i.test(s.source_url)?` · <a href="${esc(s.source_url)}" target="_blank" rel="noopener nofollow" style="color:var(--accent)">Source ↗</a>`:""}${s.lat?` · <a href="https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=17/${s.lat}/${s.lng}" target="_blank" rel="noopener" style="color:var(--accent)">GPS ↗</a>`:""}</div>
      ${s.photos.length?`<div class="thumbs">${s.photos.map(p=>`<a class="ph" href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt=""></a>`).join("")}</div>`:""}</div>
     <div class="acts">${s.etat==="nouveau"?`<button class="btn" onclick="sigEtat(${s.id},'rejete')">Rejeter</button>${wa?`<a class="btn" href="${wa}" target="_blank" rel="noopener">Demander des infos</a>`:isMail?`<a class="btn" href="mailto:${esc(ct)}?subject=${encodeURIComponent("Votre signalement BTP Direct")}">Demander des infos</a>`:""}<a class="btn primary" href="#/admin/edit/nouveau/${s.id}">Créer la fiche</a>`:`<button class="btn" onclick="sigEtat(${s.id},'nouveau')">Remettre en attente</button>`}</div></div>`}).join("")}</div>`
   :'<div class="empty">Aucun signalement en attente. Les signalements envoyés depuis « Signaler un chantier » arrivent ici.</div>'}
  </div>`;
}
async function sigEtat(id,etat){const {error}=await sb.from("signalements").update({etat}).eq("id",id);if(error)return toast("Erreur : "+error.message);await loadAdmin();updateNav();route()}

/* Liste des chantiers */
function vAdmCh(){
  return `<div class="wrap">${admTabs("chantiers")}
   ${CH.length?`<div class="toolbar"><span class="muted">${CH.length} chantier${CH.length>1?"s":""} (publiés et brouillons). Glissez ⠿ ou utilisez ↑ ↓ pour choisir l'ordre d'affichage sur le site : le premier de la liste s'affiche en premier.</span><button class="btn primary" onclick="exportCh()">Télécharger tous les chantiers (Excel)</button></div>`:""}
   ${CH.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th style="width:84px">Ordre</th><th>Chantier</th><th class="hide-sm">Ville</th><th class="hide-sm">Statut</th><th>Visible</th><th class="hide-sm">Vues</th><th></th></tr></thead><tbody>
   ${CH.map((c,i)=>`<tr draggable="true" data-id="${c.id}" ondragstart="chDrag(event)" ondragover="chOver(event)" ondragleave="this.classList.remove('drag-over')" ondrop="chDrop(event)" ondragend="chEnd()"><td><div class="ord"><span class="grip" title="Glisser pour déplacer">⠿</span><button type="button" onclick="chMove(${c.id},-1)" ${i===0?"disabled":""} aria-label="Monter">↑</button><button type="button" onclick="chMove(${c.id},1)" ${i===CH.length-1?"disabled":""} aria-label="Descendre">↓</button></div></td><td><a href="#/chantier/${c.id}" style="font-weight:600;text-decoration:none">${esc(c.nom)}</a><br><small class="muted">${esc(c.type)} · ${c.photos.length} photo(s) · ${c.ints.length} intervenant(s)<span class="que-tel"> · ${fmt(c.vues)} vue(s)</span></small><br><small class="muted">Partagé par <b>${(()=>{const a=auteurDe(c);return a?esc(a.nom)+(a.soc?" ("+esc(a.soc)+")":""):"BTP Direct"})()}</b></small></td><td class="hide-sm">${esc(vNom(c.v))}</td><td class="hide-sm">${badge(c.st)}</td>
    <td><label class="opt" style="padding:0"><input type="checkbox" ${c.publie?"checked":""} onchange="togglePub(${c.id},this.checked)">${c.publie?"Publié":"Brouillon"}</label></td><td class="hide-sm">${fmt(c.vues)}</td>
    <td><div class="acts">${c.publie?`<button class="btn" onclick="openConcernes(${c.id})" title="Membres dont les alertes correspondent">Prévenir (${(ADM.mem||[]).filter(m=>m.statut==="valide"&&matchAlerte(c,alertePrefs(m))).length})</button>`:""}<a class="btn" href="#/admin/edit/${c.id}">Modifier</a><button class="btn" onclick="delCh(${c.id},this)">Supprimer</button></div></td></tr>`).join("")}
   </tbody></table></div>`:`<div class="empty">Aucun chantier pour le moment.<br><a href="#/admin/edit/nouveau" style="color:var(--accent);font-weight:600">Ajouter votre premier chantier</a></div>`}
  </div>`;
}
/* Classement manuel */
let CH_DRAG=null;
function chDrag(e){CH_DRAG=+e.currentTarget.dataset.id;e.currentTarget.classList.add("drag-on");e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain",String(CH_DRAG))}catch(x){}}
function chOver(e){if(CH_DRAG==null)return;e.preventDefault();e.currentTarget.classList.add("drag-over")}
function chEnd(){CH_DRAG=null;$$("tr.drag-on,tr.drag-over").forEach(t=>t.classList.remove("drag-on","drag-over"))}
function chDrop(e){
  e.preventDefault();const to=+e.currentTarget.dataset.id,from=CH_DRAG;chEnd();
  if(from==null||from===to)return;
  const a=CH.findIndex(c=>c.id===from),b=CH.findIndex(c=>c.id===to);
  const [x]=CH.splice(a,1);CH.splice(b,0,x);saveOrdre();
}
function chMove(id,d){
  const i=CH.findIndex(c=>c.id===id),j=i+d;if(i<0||j<0||j>=CH.length)return;
  [CH[i],CH[j]]=[CH[j],CH[i]];saveOrdre();
}
async function saveOrdre(){
  const ids=CH.map(c=>c.id);
  CH.forEach((c,k)=>c.rang=ids.length-k);
  route();
  const {error}=await sb.rpc("ordonner_chantiers",{liste:ids});
  if(error){console.error(error);toast(/function|schema cache|does not exist/i.test(error.message||"")?"Collez d'abord le texte « 11-ordre-chantiers.sql » dans Supabase.":"L'ordre n'a pas pu être enregistré : "+error.message);await refresh();route();return}
  toast("Ordre enregistré");
}
async function togglePub(id,v){const {error}=await sb.from("chantiers").update({publie:v}).eq("id",id);if(error)return toast("Erreur : "+error.message);await refresh();route();toast(v?"Chantier publié":"Chantier repassé en brouillon")}
async function delCh(id,btn){
  if(btn.dataset.sure!=="1"){btn.dataset.sure="1";btn.textContent="Confirmer ?";btn.style.borderColor="var(--accent)";btn.style.color="var(--accent)";setTimeout(()=>{if(btn.isConnected){btn.dataset.sure="";btn.textContent="Supprimer";btn.style.cssText=""}},4000);return}
  const {error}=await sb.from("chantiers").delete().eq("id",id);if(error)return toast("Erreur : "+error.message);await refresh();route();toast("Chantier supprimé");
}

/* Éditeur de chantier */
let ED=null;
function vAdmEdit(id,sigId){
  const c=id==="nouveau"?null:CH.find(x=>x.id==id);
  if(id!=="nouveau"&&!c)return vNotFound();
  const s=sigId?ADM.sig.find(x=>x.id==sigId):null;
  const r=c?c.raw:{};
  ED={id:c?c.id:null,sigId:s?s.id:null,photos:c?[...c.photos]:(s?[...s.photos]:[]),
      lat:c?r.lat:(s?s.lat:null),lng:c?r.lng:(s?s.lng:null),
      ints:c?c.ints.map(([role,iid])=>[role,CO[iid].n]):(s?Object.entries(s.intervenants||{}):[])};
  if(!ED.ints.length)ED.ints=[["Maître d'ouvrage",""],["Architecte",""],["Entreprise générale",""]];
  const val=(k,d="")=>esc(c?(r[k]??d):d);
  const v0=c?c.v:(s?s.ville_id:"casablanca");
  const st0=c?c.st:(s&&s.statut?s.statut:"cours");
  const ty0=c?c.type:(s?s.type:TYPES[0]);
  const srcT=c?r.source_titre:(s?(s.photos.length?"Panneau de chantier photographié":"Signalement de la communauté"):"");
  const srcBy=c?r.source_par:(s?(s.citer&&s.contributeur_nom?"Signalé par "+s.contributeur_nom:"Signalé par un membre de la communauté"):"");
  const srcD=c?r.source_date:(s?dateFr(s.created_at):dateFr(new Date()));
  const srcU=c?r.source_url:(s?s.source_url:"");
  const sigMem=s&&s.user_id?(ADM.mem||[]).find(m=>m.user_id===s.user_id):null;
  const auteur=c?(r.auteur_nom||""):(sigMem&&sigMem.nom?sigMem.nom:(s&&s.citer&&s.contributeur_nom?s.contributeur_nom:""));
  const desc=c?r.description:(s?(s.note||""):"");
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › <a href="#/admin/chantiers">Modération</a> › ${c?"Modifier":"Nouveau chantier"}</div>
   <div class="page-h"><div><h1>${c?"Modifier le chantier":"Nouveau chantier"}</h1>${s?`<p>À partir du signalement « ${esc(s.nom)} »</p>`:""}</div>${c?`<a class="btn" href="#/chantier/${c.id}">Voir la fiche</a>`:""}</div>
   <div class="form-wrap">
   <form class="form" id="edForm" onsubmit="saveCh(event)"><div id="edErr"></div>
    <label class="drop" style="padding:12px;margin:0 0 4px;border-color:var(--accent)"><b>📷 Remplir depuis la photo ou le PDF du panneau</b> <span>(lecture automatique, à vérifier)</span><input type="file" accept="image/*,application/pdf,.pdf" onchange="edPanneau(this)"></label><div id="eAuto" style="margin-bottom:12px"></div>
    <h2>Le chantier</h2>
    <div class="field"><label for="eNom">Nom du projet</label><input id="eNom" required maxlength="300" value="${c?esc(c.nom):s?esc(s.nom):""}"></div>
    <div class="row">
     <div class="field"><label for="eType">Type</label><select id="eType">${[...new Set([...TYPES,ty0].filter(Boolean))].map(t=>`<option ${t===ty0?"selected":""}>${esc(t)}</option>`).join("")}</select></div>
     <div class="field"><label for="eVille">Ville</label><select id="eVille" onchange="edCity()">${Object.entries(VILLES).map(([k,x])=>`<option value="${k}" ${k===v0?"selected":""}>${esc(x.n)}</option>`).join("")}</select></div>
    </div>
    <div class="field"><label for="eQ">Quartier / adresse</label><input id="eQ" maxlength="300" value="${c?esc(r.quartier||""):s?esc(s.quartier||""):""}"></div>
    <div class="field"><span class="lab">Position sur la carte <span class="hint">(cliquez sur la carte pour placer le point ; sinon le centre de la ville est utilisé)</span></span><div class="mapbox"><div class="map pick" id="mapE"></div></div><div class="muted" style="font-size:13px;margin-top:4px" id="ePos"></div></div>
    <div class="field"><span class="lab">Statut</span><div class="radios">${Object.entries(STATUTS).map(([k,x])=>`<label><input type="radio" name="est" value="${k}" ${k===st0?"checked":""}>${x.l}</label>`).join("")}</div></div>
    <div class="row">
     <div class="field"><label for="eDeb">Démarrage <span class="hint">(ex. Mars 2025, T1 2027)</span></label><input id="eDeb" maxlength="60" value="${val("debut")}"></div>
     <div class="field"><label for="eFin">Livraison</label><input id="eFin" maxlength="60" value="${val("fin")}"></div>
     <div class="field"><label for="eAv">Avancement (%)</label><input id="eAv" type="number" min="0" max="100" value="${c?r.avancement:0}"></div>
     <div class="field"><label for="eMt">Montant <span class="hint">(ex. ≈ 380 M MAD)</span></label><input id="eMt" maxlength="80" value="${val("montant")}"></div>
     <div class="field"><label for="eSurf">Surface / taille</label><input id="eSurf" maxlength="80" value="${val("surface")}"></div>
     <div class="field"><label for="eNiv">Gabarit <span class="hint">(ex. R+11, 2 sous-sols)</span></label><input id="eNiv" maxlength="80" value="${val("gabarit")}"></div>
    </div>
    <label class="check"><input type="checkbox" id="ePub" ${c&&r.marche_public?"checked":""} onchange="$('#eMp').hidden=!this.checked">Marché public</label>
    <div id="eMp" ${c&&r.marche_public?"":"hidden"} class="row" style="background:var(--fini-soft);border-radius:12px;padding:12px;margin-bottom:12px">
     <div class="field"><label for="eAoR">Référence de l'appel d'offres</label><input id="eAoR" maxlength="120" value="${val("ao_reference")}" placeholder="Ex. AO n° 12/2026"></div>
     <div class="field"><label for="eAoD">Date d'attribution</label><input id="eAoD" maxlength="60" value="${val("date_attribution")}" placeholder="Ex. Mars 2026"></div>
     <div class="field" style="grid-column:1/-1"><label for="eAoL">Lien vers l'appel d'offres officiel <span class="hint">(marchespublics.gov.ma)</span></label><input id="eAoL" type="text" inputmode="url" maxlength="1000" value="${val("ao_lien")}" placeholder="https://www.marchespublics.gov.ma/…"></div>
     <p class="muted" style="grid-column:1/-1;font-size:13px;margin:0">L'attributaire est l'« Entreprise générale » indiquée dans les intervenants.</p>
    </div>
    <div class="field"><label for="eDesc">Description</label><textarea id="eDesc" style="min-height:120px">${esc(desc||"")}</textarea></div>

    <h2>Photos</h2>
    <p class="muted" style="font-size:13.5px;margin:-4px 0 10px">La première photo sert de vignette. Les photos sont compressées automatiquement.</p>
    <div class="thumbs" id="ePh"></div>
    <label class="drop" style="padding:14px;margin-top:10px"><b>+ Ajouter des photos</b><input type="file" accept="image/*" multiple onchange="addPhotos(this)"></label>

    <h2>Intervenants</h2>
    <p class="muted" style="font-size:13.5px;margin:-4px 0 10px">Tapez le nom de la société : si elle existe déjà, elle est proposée ; sinon son profil est créé automatiquement. Une société par ligne : si vous en écrivez plusieurs séparées par / + ; , ou &amp;, chacune aura sa fiche.</p>
    <datalist id="dlCo">${Object.values(CO).map(x=>`<option value="${esc(x.n)}">`).join("")}</datalist>
    <div id="eInts"></div>
    <button type="button" class="btn" onclick="ED.ints.push(['Sous-traitant','']);drawInts()">+ Ajouter un intervenant</button>

    <h2>Source</h2>
    <div class="row">
     <div class="field"><label for="eSrcT">Type de source</label><input id="eSrcT" list="dlSrc" maxlength="200" value="${esc(srcT||"")}"><datalist id="dlSrc">${SOURCES.map(x=>`<option value="${esc(x)}">`).join("")}</datalist></div>
     <div class="field"><label for="eSrcBy">Par</label><input id="eSrcBy" maxlength="200" value="${esc(srcBy||"")}" placeholder="Ex. Veille BTP Direct"></div>
     <div class="field"><label for="eSrcD">Date</label><input id="eSrcD" maxlength="60" value="${esc(srcD||"")}"></div>
     <div class="field"><label for="eSrcU">Lien <span class="hint">(facultatif)</span></label><input id="eSrcU" type="url" maxlength="1000" value="${esc(srcU||"")}" placeholder="https://"></div>
    </div>
    <div class="field"><label for="eAut">Publié par <span class="hint">(prénom et nom affichés quand la fiche est partagée ; vide = « BTP Direct »)</span></label><input id="eAut" maxlength="120" value="${esc(auteur)}" placeholder="BTP Direct"></div>
    ${(()=>{const moi=SESSION&&SESSION.user.id;let aid=c?r.auteur_id:(s?s.user_id:null);if(!aid||aid===moi)aid="eq:"+((c&&r.compte_equipe)||"equipe");const L=(ADM.mem||[]).filter(m=>m.user_id!==moi&&(m.statut==="valide"||m.user_id===aid));return `<div class="field"><label for="eAutId">Membre qui a partagé ce chantier <span class="hint">(compté pour lui dans le classement ; il pourra créer son visuel LinkedIn)</span></label><select id="eAutId">${[["eq:equipe","Équipe BTP Direct"],["eq:admin","Admin BTP Direct"]].map(([v,n])=>`<option value="${v}" ${aid===v?"selected":""}>${n}</option>`).join("")}${L.map(m=>`<option value="${esc(m.user_id)}" ${m.user_id===aid?"selected":""}>${esc(m.nom||m.email||"")}${m.societe?" · "+esc(m.societe):""}</option>`).join("")}</select></div>`})()}

    <h2>Publication</h2>
    <label class="check"><input type="checkbox" id="ePubl" ${c?(c.publie?"checked":""):"checked"}>Publier la fiche (visible du public${SITE_PUBLIC?"":", une fois le site ouvert"})</label>
    <button class="btn primary lg" style="width:100%" id="eBtn">Enregistrer</button>
   </form>
   <aside><div class="side-box"><h3>Astuce</h3><p>Décochez « Publier » pour garder la fiche en brouillon le temps de compléter les informations.</p><p style="margin:0">Le nom affiché sur la fiche, la carte et le panneau de chantier vient directement de ce formulaire.</p></div>
   <div class="side-box"><h3>Étapes du chantier</h3><p style="font-size:13.5px">Ajoutez les grandes étapes (démarrage, gros œuvre, façade…) avec leur date et leurs photos : elles s'affichent dans « Avancement » sur la fiche.</p>${c?'<div id="etAdm"><p class="muted" style="font-size:13px">Chargement…</p></div>':'<p class="muted" style="font-size:13px;margin:0">Enregistrez d\'abord le chantier pour ajouter des étapes.</p>'}</div>
   ${s&&s.photos.length?`<div class="side-box"><h3>Photos du signalement</h3><p>Elles ont été reprises automatiquement dans la fiche.</p></div>`:""}</aside>
   </div></div>`;
}
function bindEdit(){
  drawPhotos();drawInts();
  const v=VILLES[$("#eVille").value];
  const start=ED.lat!=null?[ED.lat,ED.lng]:v.ll;
  if(!window.L)return;
  const m=L.map($("#mapE"),{scrollWheelZoom:false}).setView(start,ED.lat!=null?15:v.z);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(m);
  maps.push(m);ED.map=m;
  const setPos=(ll)=>{
    if(ED.marker)ED.marker.remove();
    if(ll){ED.marker=L.marker(ll,{draggable:true}).addTo(m);ED.marker.on("dragend",e=>{const p=e.target.getLatLng();ED.lat=+p.lat.toFixed(6);ED.lng=+p.lng.toFixed(6);posTxt()})}
    posTxt();
  };
  const posTxt=()=>{$("#ePos").innerHTML=ED.lat!=null?`Position : ${ED.lat}, ${ED.lng} · <a href="#/" onclick="ED.lat=ED.lng=null;ED.marker&&ED.marker.remove();ED.marker=null;this.parentElement.textContent='Pas de position précise (centre de la ville).';return false" style="color:var(--accent)">retirer</a>`:"Pas de position précise (centre de la ville)."};
  m.on("click",e=>{ED.lat=+e.latlng.lat.toFixed(6);ED.lng=+e.latlng.lng.toFixed(6);setPos([ED.lat,ED.lng])});
  setPos(ED.lat!=null?[ED.lat,ED.lng]:null);
}
function edCity(){const v=VILLES[$("#eVille").value];if(ED.map&&ED.lat==null)ED.map.setView(v.ll,v.z)}
function drawPhotos(){
  $("#ePh").innerHTML=ED.photos.map((p,i)=>`<div class="ph"><img src="${esc(p)}" alt="">${i===0?'<span class="main">Vignette</span>':`<button type="button" title="Mettre en vignette" style="right:auto;left:3px" onclick="ED.photos.unshift(ED.photos.splice(${i},1)[0]);drawPhotos()">★</button>`}<button type="button" title="Retirer" onclick="ED.photos.splice(${i},1);drawPhotos()">×</button></div>`).join("")||'<span class="muted" style="font-size:13.5px">Aucune photo pour le moment.</span>';
}
async function addPhotos(inp){
  const files=[...inp.files];inp.value="";
  for(let i=0;i<files.length;i++){
    toast(`Envoi de la photo ${i+1}/${files.length}…`);
    try{ED.photos.push(await uploadPhoto(files[i],"chantiers"));drawPhotos()}catch(e){toast("Erreur photo : "+(e.message||e))}
  }
  toast("Photos ajoutées. Pensez à enregistrer.");
}
function drawInts(){
  const roles=[...new Set([...ROLES,...ED.ints.map(i=>i[0])])];
  $("#eInts").innerHTML=ED.ints.map(([r,n],i)=>`<div class="int-row"><select onchange="ED.ints[${i}][0]=this.value">${roles.map(x=>`<option ${x===r?"selected":""}>${esc(x)}</option>`).join("")}</select><input list="dlCo" value="${esc(n)}" placeholder="Nom de la société" oninput="ED.ints[${i}][1]=this.value"><button type="button" title="Retirer" onclick="ED.ints.splice(${i},1);drawInts()">×</button></div>`).join("");
}
async function ensureCo(name,role){
  const ex=Object.keys(CO).find(id=>norm(CO[id].n)===norm(name));
  if(ex)return ex;
  let id=slugify(name),k=2;while(CO[id])id=slugify(name)+"-"+(k++);
  const cat=ROLES.includes(role)?role:"Entreprise générale";
  const col=PALETTE[[...id].reduce((a,ch)=>a+ch.charCodeAt(0),0)%PALETTE.length];
  const {error}=await sb.from("intervenants").insert({id,nom:name.trim(),categorie:cat,couleur:col});
  if(error)throw error;
  CO[id]={n:name.trim(),k:cat,col};
  return id;
}
async function saveCh(e){
  e.preventDefault();
  const btn=$("#eBtn");btn.disabled=true;btn.textContent="Enregistrement…";$("#edErr").innerHTML="";
  try{
    const g=id=>$(id).value.trim()||null;
    const row={nom:g("#eNom"),type:$("#eType").value,ville_id:$("#eVille").value,quartier:g("#eQ"),lat:ED.lat,lng:ED.lng,
      statut:document.querySelector('input[name="est"]:checked').value,debut:g("#eDeb"),fin:g("#eFin"),
      avancement:Math.max(0,Math.min(100,parseInt($("#eAv").value)||0)),montant:g("#eMt"),marche_public:$("#ePub").checked,
      surface:g("#eSurf"),gabarit:g("#eNiv"),description:g("#eDesc"),source_titre:g("#eSrcT"),source_par:g("#eSrcBy"),
      source_date:g("#eSrcD"),source_url:g("#eSrcU"),auteur_nom:g("#eAut"),auteur_id:$("#eAutId")?($("#eAutId").value||null):null,photos:ED.photos,publie:$("#ePubl").checked};
    if(row.auteur_id&&row.auteur_id.startsWith("eq:")){row.compte_equipe=row.auteur_id.slice(3);row.auteur_id=null}
    const aoL=g("#eAoL");Object.assign(row,{ao_reference:g("#eAoR"),date_attribution:g("#eAoD"),ao_lien:aoL?(/^https?:\/\//i.test(aoL)?aoL:"https://"+aoL).replace(/^http:/i,"https:"):null});
    if(row.statut==="fini"&&row.avancement<100)row.avancement=100;
    let id=ED.id;
    if(id){const {error}=await sb.from("chantiers").update(row).eq("id",id);if(error)throw error}
    else{if(ED.sigId)row.signalement_id=ED.sigId;const {data,error}=await sb.from("chantiers").insert(row).select("id").single();if(error)throw error;id=data.id}
    const links=[];
    for(const [role,name] of ED.ints.filter(i=>i[1]&&i[1].trim())){for(const nm of coParts(name)){const iid=await ensureCo(nm,role);if(!links.some(l=>l.intervenant_id===iid&&l.role===role))links.push({chantier_id:id,intervenant_id:iid,role,ordre:links.length})}}
    const d=await sb.from("chantier_intervenants").delete().eq("chantier_id",id);if(d.error)throw d.error;
    if(links.length){const {error}=await sb.from("chantier_intervenants").insert(links);if(error)throw error}
    if(ED.sigId)await sb.from("signalements").update({etat:"publie"}).eq("id",ED.sigId);
    await refresh();toast("Chantier enregistré");location.hash="#/chantier/"+id;
  }catch(err){
    console.error(err);$("#edErr").innerHTML=`<div class="err">Erreur : ${esc(/column|schema cache/i.test(err.message||"")?"collez d'abord le texte « 10-alertes-annuaire.sql » dans Supabase, puis réessayez.":(err.message||err))}</div>`;
    btn.disabled=false;btn.textContent="Enregistrer";window.scrollTo({top:0,behavior:"smooth"});
  }
}

/* Demandes */
function vAdmDem(){
  const T={contact:"Mise en relation",abonnement:"Abonnement Pro",alerte:"Alerte chantier",pub:"Publicité",correction:"Correction",revendication:"Revendication",interet:"Je suis intéressé"};
  return `<div class="wrap">${admTabs("demandes")}
   ${ADM.dem.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th>Demande</th><th>Contact</th><th class="hide-sm">Message</th><th>Traitée</th></tr></thead><tbody>
   ${ADM.dem.map(d=>{const c=d.chantier_id&&CH.find(x=>x.id===d.chantier_id);const co=d.intervenant_id&&CO[d.intervenant_id];const tel=(d.telephone||"").replace(/[^\d]/g,"").replace(/^0/,"212");
   return `<tr style="${d.traite?"opacity:.55":""}"><td><span class="tag">${esc(T[d.type]||d.type)}</span>${d.type==="pub"&&d.offre?`<br><b>${esc(d.offre)}</b>`:""}<br><small class="muted">${esc(dateFr(d.created_at))}</small>${c?`<br><a href="#/chantier/${c.id}" style="font-size:13px">${esc(c.nom)}</a>`:""}${co?`<br><a href="#/entreprise/${esc(d.intervenant_id)}" style="font-size:13px">${esc(co.n)}</a>`:""}</td>
   <td><b>${esc(d.nom||"")}</b>${d.societe?`<br>${esc(d.societe)}`:""}${d.telephone?`<br><a href="https://wa.me/${tel}" target="_blank" rel="noopener">${esc(d.telephone)}</a>`:""}${d.email?`<br><a href="mailto:${esc(d.email)}">${esc(d.email)}</a>`:""}</td>
   <td class="hide-sm" style="max-width:340px;white-space:pre-line">${d.type==="interet"&&d.offre?`<b>Pour : ${esc(d.offre)}</b>\n`:""}${esc(d.message||"")}</td>
   <td><input type="checkbox" ${d.traite?"checked":""} onchange="demTraite(${d.id},this.checked)" aria-label="Traitée"></td></tr>`}).join("")}
   </tbody></table></div>`:'<div class="empty">Aucune demande pour le moment. Les clics sur « Obtenir le contact », « Suivre », « Annoncer ici »… arrivent ici.</div>'}</div>`;
}
async function demTraite(id,v){const {error}=await sb.from("demandes").update({traite:v}).eq("id",id);if(error)return toast("Erreur : "+error.message);await loadAdmin();updateNav();route()}

/* Entreprises */
function vAdmCo(){
  const ids=Object.keys(CO);
  return `<div class="wrap">${admTabs("entreprises")}
   <div class="toolbar"><span class="muted">${ids.length} entreprise(s). Elles sont créées automatiquement quand vous les citez sur un chantier.</span><button class="btn" onclick="editCo(null)">+ Nouvelle entreprise</button></div>
   ${ids.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th>Société</th><th class="hide-sm">Catégorie</th><th class="hide-sm">Chantiers</th><th></th></tr></thead><tbody>
   ${ids.map(id=>`<tr><td><a href="#/entreprise/${esc(id)}" style="font-weight:600;text-decoration:none">${esc(CO[id].n)}</a> ${CO[id].ver?`<span class="ver">${verI}</span>`:""}${CO[id].full?' <span class="tag" style="background:#fff8e1;color:#7a5b00">⭐ fiche complète</span>':""}${CO[id].masque?' <span class="tag">retirée de l\'annuaire</span>':""}${coParts(CO[id].n).length>1?' <span class="tag" style="background:var(--ao-soft);color:var(--ao)">plusieurs noms ?</span>':""}</td><td class="hide-sm">${esc(CO[id].k)}</td><td class="hide-sm">${CH.filter(c=>c.ints.some(i=>i[1]===id)).length}</td><td><div class="acts"><button class="btn" onclick="editCo('${esc(id)}')">Modifier</button><button class="btn" onclick="openSplit('${esc(id)}')" title="Couper en plusieurs entreprises">Séparer</button><button class="btn" onclick="masquerCo('${esc(id)}',${!CO[id].masque})">${CO[id].masque?"Réafficher dans l'annuaire":"Retirer de l'annuaire"}</button>${CH.some(c=>c.ints.some(i=>i[1]===id))?"":`<button class="btn" onclick="delCo('${esc(id)}',this)">Supprimer</button>`}</div></td></tr>`).join("")}
   </tbody></table></div>`:'<div class="empty">Aucune entreprise pour le moment.</div>'}</div>`;
}
async function editCo(id){
  const r=id?CO[id].raw||{}:{};
  let pv={};if(id){try{const {data}=await sb.from("intervenant_contacts").select("*").eq("intervenant_id",id).maybeSingle();pv=data||{}}catch(e){}}
  CO_LOGO=r.logo||"";
  const cats=[...new Set([...ROLES,r.categorie].filter(Boolean))];
  openModal(`<h2>${id?"Modifier l'entreprise":"Nouvelle entreprise"}</h2><p></p><form onsubmit="saveCo(event,${id?`'${esc(id)}'`:"null"})"><div id="coErr"></div>
   <div class="field"><label for="cN">Nom</label><input id="cN" required maxlength="200" value="${esc(r.nom||"")}"></div>
   <div class="row"><div class="field"><label for="cK">Catégorie</label><select id="cK">${cats.map(x=>`<option ${x===r.categorie?"selected":""}>${esc(x)}</option>`).join("")}</select></div>
   <div class="field"><label for="cV">Siège</label><select id="cV"><option value="">—</option>${Object.entries(VILLES).map(([k,x])=>`<option value="${k}" ${k===r.ville_id?"selected":""}>${esc(x.n)}</option>`).join("")}</select></div>
   <div class="field"><label for="cS">Créée en</label><input id="cS" type="number" min="1900" max="2100" value="${esc(r.depuis||"")}"></div>
   <div class="field"><label for="cE">Effectif</label><input id="cE" maxlength="60" value="${esc(r.effectif||"")}" placeholder="Ex. 50 à 80"></div></div>
   <div class="field"><label for="cD">Description</label><textarea id="cD">${esc(r.description||"")}</textarea></div>
   <div class="field"><label for="cSp">Spécialités <span class="hint">(ex. Gros œuvre, bâtiments R+10, villas haut standing)</span></label><input id="cSp" maxlength="300" value="${esc(r.specialites||"")}"></div>
   <div class="field"><label for="cR">Références <span class="hint">(une par ligne : projet, ville, année)</span></label><textarea id="cR">${esc(r.realisations||"")}</textarea></div>
   <div class="row"><div class="field"><label for="cW">Site web</label><input id="cW" type="text" inputmode="url" maxlength="300" value="${esc(r.site||"")}" placeholder="https://"></div>
   <div class="field"><label for="cL">Page LinkedIn</label><input id="cL" type="text" inputmode="url" maxlength="300" value="${esc(r.linkedin||"")}" placeholder="https://www.linkedin.com/company/…"></div></div>
   <div class="field"><span class="lab">Logo</span><div style="display:flex;gap:12px;align-items:center"><div id="cLogoP">${r.logo?`<img src="${esc(r.logo)}" alt="" style="width:56px;height:56px;object-fit:contain;border:1px solid var(--line);border-radius:10px;background:#fff">`:""}</div><input id="cLogo" type="file" accept="image/*" onchange="upCoLogo(this)"></div></div>
   <h3 style="margin:18px 0 6px">Coordonnées <small class="muted" style="font-weight:400">(visibles par vous seul, sauf si vous cochez la case ci-dessous)</small></h3>
   <div class="row"><div class="field"><label for="cPD">Dirigeant / contact</label><input id="cPD" maxlength="200" value="${esc(pv.dirigeant||"")}"></div>
   <div class="field"><label for="cPT">Téléphone</label><input id="cPT" type="tel" maxlength="60" value="${esc(pv.telephone||"")}"></div>
   <div class="field"><label for="cPE">E-mail</label><input id="cPE" type="email" maxlength="200" value="${esc(pv.email||"")}"></div></div>
   <div class="field"><label for="cPN">Note interne</label><textarea id="cPN" style="min-height:60px">${esc(pv.note||"")}</textarea></div>
   <div class="panel" style="margin:0 0 16px;background:#fff8e1"><b>⭐ Fiche complète</b><p class="muted" style="font-size:13px;margin:4px 0 10px">${FICHES_SQL||!id?"Sans cette case, les membres voient seulement le nom, le métier, la ville, le rôle et les chantiers, et l'entreprise n'est pas dans l'annuaire. Ce que vous avez saisi reste enregistré.":"Collez d'abord le fichier « 26-fiches-entreprises.sql » dans Supabase pour activer ces cases."}</p>
    <label class="check"><input type="checkbox" id="cFull" ${r.fiche_complete?"checked":""} ${FICHES_SQL?"":"disabled"}>Afficher la fiche complète</label>
    <label class="check"><input type="checkbox" id="cTel" ${r.contact_visible?"checked":""} ${FICHES_SQL?"":"disabled"}>Montrer les coordonnées aux membres (avec l'accord de l'entreprise)</label></div>
   <div class="field"><label for="cUne">« À la une » sur l'accueil jusqu'au <span class="hint">(récompense du contributeur du mois ; laissez vide sinon)</span></label><input id="cUne" type="date" value="${esc(r.une_jusqu||"")}"></div>
   <div class="row"><div class="field"><label for="cC">Couleur du logo</label><input id="cC" type="color" value="${esc(r.couleur||"#0e3468")}" style="height:44px;padding:4px"></div>
   <label class="check" style="align-self:end"><input type="checkbox" id="cVer" ${r.verifie?"checked":""}>Profil vérifié <span class="hint">(badge affiché sur les fiches complètes)</span></label></div>
   <button class="btn primary lg" style="width:100%">Enregistrer</button></form>`);
}
async function saveCo(e,id){
  e.preventDefault();
  const url=v=>{v=v.trim();if(v&&!/^https?:\/\//i.test(v))v="https://"+v;return v||null};
  const row={nom:$("#cN").value.trim(),categorie:$("#cK").value,ville_id:$("#cV").value||null,depuis:parseInt($("#cS").value)||null,
    effectif:$("#cE").value.trim()||null,description:$("#cD").value.trim()||null,couleur:$("#cC").value,verifie:$("#cVer").checked,
    specialites:$("#cSp").value.trim()||null,realisations:$("#cR").value.trim()||null,site:url($("#cW").value),linkedin:url($("#cL").value),logo:CO_LOGO||null,une_jusqu:$("#cUne").value||null};
  if(FICHES_SQL){row.fiche_complete=$("#cFull").checked;row.contact_visible=$("#cTel").checked}
  const pv={dirigeant:$("#cPD").value.trim()||null,telephone:$("#cPT").value.trim()||null,email:$("#cPE").value.trim()||null,note:$("#cPN").value.trim()||null};
  let r;
  if(id)r=await sb.from("intervenants").update(row).eq("id",id);
  else{let nid=slugify(row.nom),k=2;while(CO[nid])nid=slugify(row.nom)+"-"+(k++);r=await sb.from("intervenants").insert({id:nid,...row});r.newId=nid}
  if(r.error){$("#coErr").innerHTML=`<div class="err">Erreur : ${esc(/column|schema cache/i.test(r.error.message)?"collez d'abord le texte « 10-alertes-annuaire.sql » dans Supabase.":r.error.message)}</div>`;$("#coErr").scrollIntoView({block:"center"});return}
  const realId=id||(r.newId);
  if(realId&&(pv.dirigeant||pv.telephone||pv.email||pv.note||id)){const x=await sb.from("intervenant_contacts").upsert({intervenant_id:realId,...pv,updated_at:new Date().toISOString()});if(x.error)console.error(x.error)}
  closeModal();await refresh();route();toast("Entreprise enregistrée");
}
let CO_LOGO="";
async function upCoLogo(inp){
  const f=inp.files[0];if(!f)return;toast("Envoi du logo…");
  try{CO_LOGO=await uploadPhoto(f,"entreprises");$("#cLogoP").innerHTML=`<img src="${esc(CO_LOGO)}" alt="" style="width:56px;height:56px;object-fit:contain;border:1px solid var(--line);border-radius:10px;background:#fff">`;toast("Logo prêt. Pensez à enregistrer.")}catch(e){toast("Erreur logo : "+(e.message||e))}
}
/* Plusieurs entreprises dans une même case */
const coParts=s=>{
  const out=[];
  String(s||"").split(/\s*[\/+;,]\s*|\s+&\s+/).map(x=>x.trim()).filter(Boolean).forEach(x=>{
    if(out.length&&/^(s\.?a\.?r\.?l\.?(\s*a\.?u\.?)?|s\.?a\.?s?|s\.?n\.?c|ltd|inc|cie)$/i.test(x))out[out.length-1]+=", "+x;else out.push(x)});
  return out;
};
async function masquerCo(id,m){
  const {error}=await sb.from("intervenants").update({masque:m}).eq("id",id);
  if(error)return toast(/column|schema cache/i.test(error.message)?"Collez d'abord le texte « 12-annuaire-villes.sql » dans Supabase.":"Erreur : "+error.message);
  await refresh();route();toast(m?"Retirée de l'annuaire. Elle reste affichée sur ses chantiers.":"Réaffichée dans l'annuaire");
}
function openSplit(id){
  const co=CO[id];if(!co)return;
  const n=CH.filter(c=>c.ints.some(i=>i[1]===id)).length;
  openModal(`<h2>Séparer « ${esc(co.n)} »</h2><p>Écrivez une entreprise par ligne. Sur ${n} chantier${n>1?"s":""}, cette fiche sera remplacée par ces entreprises, avec le même rôle.</p>
   <form onsubmit="doSplit(event,'${esc(id)}')"><div id="spErr"></div>
    <div class="field"><label for="spN">Entreprises (une par ligne)</label><textarea id="spN" style="min-height:120px" required>${esc(coParts(co.n).join("\n"))}</textarea></div>
    <button class="btn primary lg" style="width:100%" id="spBtn">Séparer</button></form>`);
}
async function doSplit(e,id){
  e.preventDefault();
  const names=[...new Set($("#spN").value.split("\n").map(x=>x.trim()).filter(Boolean))];
  if(names.length<2)return $("#spErr").innerHTML='<div class="err">Indiquez au moins 2 entreprises, une par ligne.</div>';
  const btn=$("#spBtn");btn.disabled=true;btn.textContent="Séparation…";
  try{
    const cat=CO[id].k;
    const {data:rows,error:e1}=await sb.from("chantier_intervenants").select("*").eq("intervenant_id",id);if(e1)throw e1;
    const nids=[];for(const nm of names){const x=norm(nm)===norm(CO[id].n)?id:await ensureCo(nm,cat);if(!nids.includes(x))nids.push(x)}
    const ins=[];(rows||[]).forEach(r=>nids.forEach(nid=>ins.push({chantier_id:r.chantier_id,intervenant_id:nid,role:r.role,ordre:r.ordre||0})));
    const d=await sb.from("chantier_intervenants").delete().eq("intervenant_id",id);if(d.error)throw d.error;
    if(ins.length){const {error}=await sb.from("chantier_intervenants").insert(ins);if(error)throw error}
    if(!nids.includes(id)){const {error}=await sb.from("intervenants").delete().eq("id",id);if(error)console.error(error)}
    closeModal();await refresh();route();toast(`Séparée en ${nids.length} entreprises`);
  }catch(x){console.error(x);btn.disabled=false;btn.textContent="Séparer";$("#spErr").innerHTML=`<div class="err">Erreur : ${esc(x.message||x)}</div>`}
}
async function delCo(id,btn){
  if(btn.dataset.sure!=="1"){btn.dataset.sure="1";btn.textContent="Confirmer ?";btn.style.color="var(--accent)";setTimeout(()=>{if(btn.isConnected){btn.dataset.sure="";btn.textContent="Supprimer";btn.style.cssText=""}},4000);return}
  const {error}=await sb.from("intervenants").delete().eq("id",id);if(error)return toast("Erreur : "+error.message);await refresh();route();toast("Entreprise supprimée");
}

/* Membres inscrits : validation */
let MEM_F="tous";
function vAdmMem(){
  const all=ADM.mem||[];
  const L=all.filter(x=>MEM_F==="tous"||x.statut===MEM_F);
  const cnt=k=>all.filter(x=>x.statut===k).length;
  const lab={attente:"En attente",valide:"Validés",refuse:"Refusés",tous:"Tous"};
  const st={attente:'<span class="badge b-ao">En attente</span>',valide:'<span class="badge b-fini">Validé</span>',refuse:'<span class="badge b-cours">Refusé</span>'};
  return `<div class="wrap">${admTabs("inscrits")}
   <div class="toolbar"><div class="seg">${["attente","valide","refuse","tous"].map(k=>`<button aria-pressed="${MEM_F===k}" onclick="MEM_F='${k}';route()">${lab[k]} (${k==="tous"?all.length:cnt(k)})</button>`).join("")}</div>${all.length?'<button class="btn" onclick="exportMem()">Télécharger les coordonnées des adhérents (Excel)</button>':""}</div>
   ${L.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th>Personne</th><th>Contact</th><th class="hide-sm">Profil</th><th class="hide-sm">Inscrit le</th><th>Accès</th></tr></thead><tbody>
   ${L.map(x=>{const tel=(x.telephone||"").replace(/[^\d]/g,"").replace(/^0/,"212");
     const msg=encodeURIComponent("Bonjour "+(x.nom||"")+", votre accès à la plateforme BTP Direct est validé ! Connectez-vous ici : "+location.href.split("#")[0]+"#/connexion");
     const li=/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//i.test(x.linkedin||"")?x.linkedin:"";
     return `<tr><td><b>${esc(x.nom||"")}</b>${x.societe?`<br><small class="muted">${esc(x.societe)}</small>`:""}<br>${li?`<a href="${esc(li)}" target="_blank" rel="noopener nofollow" style="color:#0a66c2;font-weight:600;font-size:13px">Voir le profil LinkedIn ↗</a><br>`:'<small class="muted">Pas de LinkedIn</small><br>'}${st[x.statut]||""}${(()=>{const ps=ADM.sig.filter(s=>s.user_id===x.user_id);return ps.length?`<br><a href="#/admin/signalements" onclick="SIG_ALL=true" style="font-size:13px;font-weight:600;color:var(--fini)">📷 Chantier signalé : ${esc(ps[0].nom)} (${esc(vNom(ps[0].ville_id))})${ps.length>1?" + "+(ps.length-1):""}</a>`:""})()}</td>
     <td>${x.telephone?`<a href="https://wa.me/${tel}" target="_blank" rel="noopener">${esc(x.telephone)}</a>`:""}${x.email?`<br><a href="mailto:${esc(x.email)}">${esc(x.email)}</a>`:""}</td>
     <td class="hide-sm">${esc(x.profil||"")}<br><small class="muted">${esc(x.ville||"")}${(x.interets||[]).length?" · "+esc(x.interets.join(", ")):""}</small></td>
     <td class="hide-sm"><small>${esc(dateFr(x.created_at))}</small></td>
     <td><div class="acts">${x.statut!=="valide"?`<button class="btn primary" onclick="memStatut('${esc(x.user_id)}','valide')">Valider</button>`:(tel?`<a class="btn wa" href="https://wa.me/${tel}?text=${msg}" target="_blank" rel="noopener">Prévenir</a>`:"")}${x.statut==="attente"?`<button class="btn" onclick="memStatut('${esc(x.user_id)}','refuse')">Refuser</button>`:x.statut==="valide"?`<button class="btn" onclick="memStatut('${esc(x.user_id)}','refuse')">Retirer l'accès</button>`:""}</div></td></tr>`}).join("")}
   </tbody></table></div>`:`<div class="empty">${MEM_F==="attente"?"Aucune inscription en attente.":"Personne dans cette liste."}</div>`}
   ${ADM.ins.length?`<h2 style="font-size:19px;margin:28px 0 12px">Ancienne liste d'attente (${ADM.ins.length})</h2><p class="muted" style="margin:-6px 0 12px;font-size:14px">Personnes inscrites avant la création des comptes. Invitez-les à créer leur compte sur le site.</p>
   <div class="tbl-wrap"><table class="adm"><tbody>${ADM.ins.map(x=>{const tel=(x.telephone||"").replace(/[^\d]/g,"").replace(/^0/,"212");const msg=encodeURIComponent("Bonjour "+(x.nom||"")+", la plateforme BTP Direct est prête ! Créez votre compte ici : "+location.href.split("#")[0]+"#/inscription");return `<tr><td><b>${esc(x.nom||"")}</b><br><small class="muted">${esc(x.profil||"")} ${esc(x.ville||"")}</small></td><td>${esc(x.telephone||"")}<br>${esc(x.email||"")}</td><td><div class="acts">${tel?`<a class="btn wa" href="https://wa.me/${tel}?text=${msg}" target="_blank" rel="noopener">Inviter</a>`:""}</div></td></tr>`}).join("")}</tbody></table></div>`:""}
  </div>`;
}
async function memStatut(uid,statut){
  const {error}=await sb.from("membres").update({statut,valide_le:statut==="valide"?new Date().toISOString():null}).eq("user_id",uid);
  if(error)return toast("Erreur : "+error.message);
  await loadAdmin();updateNav();route();
  toast(statut==="valide"?"Accès validé : la personne verra un message de bienvenue à sa prochaine connexion. Vous pouvez aussi la prévenir sur WhatsApp.":"Accès retiré");
}
/* Admin : publicités */
let PED=null;
function vAdmPub(){
  const L=PUBS, e=PED||{};
  const enLigne=L.filter(pubLive).length;
  return `<div class="wrap">${admTabs("publicites")}
   <form class="form pub-form" id="pubForm" style="max-width:none;margin:0 0 22px">
    <h2 style="font-size:20px">${e.id?"Modifier la bannière":"Ajouter une bannière"}</h2>
    <div id="pubErr"></div>
    <div class="row">
     <div class="field"><label for="pEmp">Emplacement <span class="req">*</span></label><select id="pEmp" required>${Object.entries(EMPS).map(([k,[l]])=>`<option value="${k}" ${e.emplacement===k?"selected":""}>${esc(l)}</option>`).join("")}</select><small class="muted" id="pTaille"></small></div>
     <div class="field" id="pVilleF"><label for="pVille">Ville <span class="req">*</span></label><select id="pVille"><option value="">Choisir…</option>${Object.entries(VILLES).map(([k,c])=>`<option value="${k}" ${e.ville_id===k?"selected":""}>${esc(c.n)}</option>`).join("")}</select></div>
     <div class="field"><label for="pAnn">Annonceur <span class="req">*</span></label><input id="pAnn" required maxlength="200" value="${esc(e.annonceur||"")}" placeholder="Nom de la société"></div>
     <div class="field"><label for="pLien">Lien de l'annonceur <span class="hint">(site, page LinkedIn…)</span></label><input id="pLien" type="text" inputmode="url" maxlength="500" value="${esc(e.lien||"")}" placeholder="https://"></div>
     <div class="field"><label for="pDeb">Début <span class="req">*</span></label><input id="pDeb" type="date" required value="${esc(e.debut||jour())}"></div>
     <div class="field"><label for="pFin">Fin <span class="hint">(vide = sans fin)</span></label><input id="pFin" type="date" value="${esc(e.fin||"")}"></div>
     <div class="field" style="grid-column:1/-1"><label for="pImg">Image de la bannière ${e.id?'<span class="hint">(laisser vide pour garder l\'actuelle)</span>':'<span class="req">*</span>'}</label><input id="pImg" type="file" accept="image/*">${e.image?`<img class="pub-thumb" style="width:240px;height:auto;margin-top:8px" src="${esc(e.image)}" alt="">`:""}</div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" id="pBtn">${e.id?"Enregistrer":"Ajouter la bannière"}</button>${e.id?'<button type="button" class="btn" onclick="PED=null;route()">Annuler</button>':""}</div>
   </form>
   <div class="toolbar"><span class="muted">${L.length} bannière${L.length>1?"s":""}, dont ${enLigne} en ligne. Un emplacement sans bannière affiche « Votre marque ici ». Plusieurs bannières au même endroit s'affichent à tour de rôle.</span></div>
   ${L.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th>Bannière</th><th class="hide-sm">Emplacement</th><th class="hide-sm">Période</th><th>État</th><th>Clics</th><th></th></tr></thead><tbody>
   ${L.map(p=>`<tr><td><img class="pub-thumb" src="${esc(p.image)}" alt=""><b>${esc(p.annonceur)}</b>${lienOk(p.lien)?`<br><small><a href="${esc(p.lien)}" target="_blank" rel="noopener">${esc(p.lien.replace(/^https?:\/\//,"").slice(0,40))}</a></small>`:""}</td>
    <td class="hide-sm">${esc(EMPS[p.emplacement]?EMPS[p.emplacement][0]:p.emplacement)}${p.ville_id?` · ${esc(vNom(p.ville_id))}`:""}</td>
    <td class="hide-sm">${esc(new Date(p.debut).toLocaleDateString("fr-FR"))} → ${p.fin?esc(new Date(p.fin).toLocaleDateString("fr-FR")):"sans fin"}</td>
    <td>${pubEtat(p)}</td><td><b>${fmt(p.clics||0)}</b></td>
    <td><div class="acts"><button class="btn" onclick="editPub(${+p.id})">Modifier</button><button class="btn" onclick="pausePub(${+p.id},${!p.actif})">${p.actif?"Mettre en pause":"Réactiver"}</button><button class="btn" onclick="delPub(${+p.id},this)">Supprimer</button></div></td></tr>`).join("")}
   </tbody></table></div>`:'<div class="empty">Aucune bannière pour le moment. Quand un annonceur vous achète un emplacement, ajoutez sa bannière ci-dessus.</div>'}
  </div>`;
}
function bindPub(){
  const upd=()=>{const k=$("#pEmp").value;$("#pVilleF").hidden=k!=="ville";$("#pVille").required=k==="ville";$("#pTaille").textContent="Taille conseillée : "+EMPS[k][1]};
  $("#pEmp").onchange=upd;upd();
  $("#pubForm").onsubmit=savePub;
}
function editPub(id){PED=PUBS.find(p=>p.id===id)||null;route();window.scrollTo(0,0)}
async function savePub(ev){
  ev.preventDefault();
  const btn=$("#pBtn"),e=PED||{},f=$("#pImg").files[0];
  const err=m=>{$("#pubErr").innerHTML=`<div class="err">${m}</div>`;btn.disabled=false;btn.textContent=e.id?"Enregistrer":"Ajouter la bannière"};
  if(!f&&!e.image)return err("Choisissez l'image de la bannière.");
  let lien=$("#pLien").value.trim();if(lien&&!/^https?:\/\//i.test(lien))lien="https://"+lien;
  const fin=$("#pFin").value||null,debut=$("#pDeb").value;
  if(fin&&fin<debut)return err("La date de fin est avant la date de début.");
  btn.disabled=true;btn.textContent="Enregistrement…";
  try{
    const emp=$("#pEmp").value;
    const row={emplacement:emp,ville_id:emp==="ville"?$("#pVille").value:null,annonceur:$("#pAnn").value.trim(),lien:lien||null,debut,fin};
    row.image=f?await uploadPhoto(f,"publicites"):e.image;
    const q=e.id?sb.from("publicites").update(row).eq("id",e.id):sb.from("publicites").insert(row);
    const {error}=await q;if(error)throw error;
    PED=null;await loadPubs();route();toast(e.id?"Bannière modifiée":"Bannière ajoutée");
  }catch(x){console.error(x);err(/relation|does not exist|schema cache/i.test(x.message||"")?"La table des publicités n'existe pas encore : collez le texte « 9-publicites.sql » dans Supabase (SQL Editor), puis réessayez.":"Erreur : "+esc(x.message||x))}
}
async function pausePub(id,actif){const {error}=await sb.from("publicites").update({actif}).eq("id",id);if(error)return toast("Erreur : "+error.message);await loadPubs();route();toast(actif?"Bannière réactivée":"Bannière en pause")}
async function delPub(id,btn){
  if(btn.dataset.ok!=="1"){btn.dataset.ok="1";btn.textContent="Confirmer la suppression";return}
  const {error}=await sb.from("publicites").delete().eq("id",id);if(error)return toast("Erreur : "+error.message);
  if(PED&&PED.id===id)PED=null;await loadPubs();route();toast("Bannière supprimée");
}
function exportCh(){
  const ST={ao:"Appel d'offres",cours:"En cours",fini:"Terminé"};
  const list=CH.map(c=>{const r=c.raw||{};const mo=c.ints.filter(([role])=>/ma[iî]tre d.?ouvrage/i.test(role)&&!/d[ée]l[ée]gu/i.test(role)).map(([,id])=>CO[id].n);
    return {created_at:c.created,nom:c.nom,ville:vNom(c.v),quartier:r.quartier||"",type:c.type,statut:ST[c.st]||c.st,avancement:(r.avancement||0)+" %",
      debut:r.debut||"",fin:r.fin||"",montant:r.montant||"",pub:r.marche_public?"Oui":"Non",surface:r.surface||"",gabarit:r.gabarit||"",
      mo:mo.join(", "),ints:c.ints.map(([role,id])=>role+" : "+CO[id].n).join(" | "),desc:r.description||"",
      src:[r.source_titre,r.source_par,r.source_date].filter(Boolean).join(" · "),srcu:r.source_url||"",auteur:r.auteur_nom||"",
      publie:c.publie?"Oui":"Non (brouillon)",aoref:r.ao_reference||"",aodate:r.date_attribution||"",aolien:r.ao_lien||"",vues:c.vues,photos:(c.photos||[]).length,lien:location.origin+"/#/chantier/"+c.id}});
  const cols=[["Créé le","created_at"],["Chantier","nom"],["Ville","ville"],["Quartier / adresse","quartier"],["Type","type"],["Statut","statut"],["Avancement","avancement"],
    ["Début","debut"],["Fin","fin"],["Montant","montant"],["Marché public","pub"],["Surface","surface"],["Gabarit","gabarit"],["Maître d'ouvrage","mo"],["Intervenants","ints"],
    ["Description","desc"],["Source","src"],["Lien source","srcu"],["Publié par","auteur"],["Réf. appel d'offres","aoref"],["Attribué le","aodate"],["Lien appel d'offres","aolien"],["Publié","publie"],["Vues","vues"],["Photos","photos"],["Fiche","lien"]];
  csvDownload(cols,list,"btp-direct-chantiers");
}
function exportMem(){
  const cols=[["Inscrit le","created_at"],["Statut","statut"],["Nom","nom"],["Société","societe"],["Téléphone","telephone"],["E-mail","email"],["Profil","profil"],["Ville","ville"],["Intérêts","interets"],["LinkedIn","linkedin"]];
  csvDownload(cols,ADM.mem||[],"btp-direct-membres");
}
function csvDownload(cols,list,name){
  const cell=v=>{v=Array.isArray(v)?v.join(", "):(v??"");v=String(v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const rows=[cols.map(c=>c[0]),...list.map(x=>cols.map(c=>c[1]==="created_at"?new Date(x.created_at).toLocaleString("fr-FR"):x[c[1]]))];
  const csv="\ufeff"+rows.map(r=>r.map(cell).join(";")).join("\r\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download=`${name}-${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}

/* Inscrits (liste d'attente) */
function vAdmIns(){
  const L=ADM.ins;
  const by=k=>Object.entries(L.reduce((a,x)=>{const v=x[k]||"Non précisé";a[v]=(a[v]||0)+1;return a},{})).sort((a,b)=>b[1]-a[1]);
  return `<div class="wrap">${admTabs("inscrits")}
   <div class="toolbar"><span class="muted">${L.length} personne${L.length>1?"s":""} inscrite${L.length>1?"s":""} pour l'ouverture.</span>${L.length?'<button class="btn primary" onclick="exportIns()">Télécharger (Excel / CSV)</button>':""}</div>
   ${L.length?`<div class="co-stats" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:0"><div class="panel" style="margin:0"><h2>Par profil</h2>${by("profil").map(([k,n])=>`<div class="lockrow"><span>${esc(k)}</span><b>${n}</b></div>`).join("")}</div><div class="panel" style="margin:0"><h2>Par ville</h2>${by("ville").map(([k,n])=>`<div class="lockrow"><span>${esc(k)}</span><b>${n}</b></div>`).join("")}</div></div>
   <div class="tbl-wrap"><table class="adm"><thead><tr><th>Personne</th><th>Contact</th><th class="hide-sm">Profil</th><th class="hide-sm">Intérêts</th><th class="hide-sm">Date</th></tr></thead><tbody>
   ${L.map(x=>{const tel=(x.telephone||"").replace(/[^\d]/g,"").replace(/^0/,"212");return `<tr><td><b>${esc(x.nom||"")}</b>${x.societe?`<br><small class="muted">${esc(x.societe)}</small>`:""}</td><td>${x.telephone?`<a href="https://wa.me/${tel}" target="_blank" rel="noopener">${esc(x.telephone)}</a>`:""}${x.email?`<br><a href="mailto:${esc(x.email)}">${esc(x.email)}</a>`:""}</td><td class="hide-sm">${esc(x.profil||"")}<br><small class="muted">${esc(x.ville||"")}</small></td><td class="hide-sm" style="font-size:13px">${esc((x.interets||[]).join(", "))}</td><td class="hide-sm"><small>${esc(dateFr(x.created_at))}</small></td></tr>`}).join("")}
   </tbody></table></div>`:'<div class="empty">Personne pour le moment. Partagez votre site sur LinkedIn : le formulaire « Réservez votre accès » est sur la page d\'accueil.</div>'}</div>`;
}
function exportIns(){
  const cols=[["Date","created_at"],["Nom","nom"],["Société","societe"],["Téléphone","telephone"],["E-mail","email"],["Profil","profil"],["Ville","ville"],["Intérêts","interets"]];
  const cell=v=>{v=Array.isArray(v)?v.join(", "):(v??"");v=String(v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const rows=[cols.map(c=>c[0]),...ADM.ins.map(x=>cols.map(c=>c[1]==="created_at"?new Date(x.created_at).toLocaleString("fr-FR"):x[c[1]]))];
  const csv="﻿"+rows.map(r=>r.map(cell).join(";")).join("\r\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download=`btp-direct-inscrits-${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}

/* Admin : contributeurs (score transparent) */
let CT_F={m:"",v:""};
const NIVEAU=s=>s>=250?"🥇 Or":s>=100?"🥈 Argent":s>=10?"🥉 Bronze":"—";
function auteurDe(c){
  const r=c.raw||{},mem=ADM.mem||[],moi=SESSION&&SESSION.user.id,sg=r.signalement_id?ADM.sig.find(x=>x.id===r.signalement_id):null,u=r.auteur_id||(sg&&sg.user_id)||null;
  if(!u||u===moi){const k="eq:"+(r.compte_equipe||"equipe");return {uid:k,nom:EQUIPES[k],soc:""}}
  if(r.auteur_id){const m=mem.find(x=>x.user_id===r.auteur_id);if(m)return {uid:m.user_id,nom:m.nom||m.email||"Membre",soc:m.societe||""}}
  if(r.signalement_id){const s=ADM.sig.find(x=>x.id===r.signalement_id);if(s&&s.user_id){const m=mem.find(x=>x.user_id===s.user_id)||{};return {uid:s.user_id,nom:m.nom||s.contributeur_nom||"Membre",soc:m.societe||""}}if(s&&s.contributeur_nom)return {uid:null,nom:s.contributeur_nom,soc:""}}
  if(r.auteur_nom)return {uid:null,nom:r.auteur_nom,soc:""};
  return null;
}
const EQUIPES={"eq:equipe":"Équipe BTP Direct","eq:admin":"Admin BTP Direct"};
function contribs(){
  const mois=d=>String(d||"").slice(0,7),ok=(d,v)=>(!CT_F.m||mois(d)===CT_F.m)&&(!CT_F.v||v===CT_F.v);
  const moi=SESSION&&SESSION.user.id;
  const T={};const get=uid=>T[uid]||(T[uid]={uid,ch:[],att:0,ref:0,score:0});
  (ADM.mem||[]).filter(m=>m.statut!=="refuse"&&m.user_id!==moi).forEach(m=>get(m.user_id));
  CH.forEach(c=>{const r=c.raw||{},sg=r.signalement_id?ADM.sig.find(x=>x.id===r.signalement_id):null;
    const u=r.auteur_id||(sg&&sg.user_id)||null;
    if((!u||u===moi)&&c.publie&&ok(c.created,c.v)){const t=get("eq:"+(r.compte_equipe||"equipe"));const pts=10+5+(c.ints.length?5:0);t.ch.push({id:c.id,pts});t.score+=pts;return}
    const a=auteurDe(c);if(!a||!a.uid||a.uid===moi||!ok(c.created,c.v))return;const t=get(a.uid);
    if(!c.publie){t.att++;return}
    const pts=10+5+(c.ints.length?5:0);t.ch.push({id:c.id,pts});t.score+=pts});
  ADM.sig.forEach(s=>{if(!s.user_id||s.user_id===moi||!ok(s.created_at,s.ville_id))return;if(s.etat==="rejete")get(s.user_id).ref++;else if(s.etat==="nouveau")get(s.user_id).att++});
  return Object.values(T).map(t=>{if(EQUIPES[t.uid])return {...t,nom:EQUIPES[t.uid],soc:""};const m=(ADM.mem||[]).find(x=>x.user_id===t.uid)||{};return {...t,nom:m.nom||m.email||"Membre",soc:m.societe||""}})
    .sort((a,b)=>b.score-a.score||b.ch.length-a.ch.length||a.nom.localeCompare(b.nom,"fr"));
}
function vAdmCt(){
  const L=contribs();
  const mois=[...new Set([...CH.map(c=>String(c.created||"").slice(0,7)),...ADM.sig.map(s=>String(s.created_at||"").slice(0,7))].filter(Boolean))].sort().reverse();
  const nm=m=>{const [y,mo]=m.split("-");return new Date(+y,+mo-1,1).toLocaleDateString("fr-FR",{month:"long",year:"numeric"})};
  const tot=L.reduce((a,x)=>a+x.ch.length,0);
  return `<div class="wrap">${admTabs("contributeurs")}
   <div class="panel"><h2>Barème des points</h2><p class="muted" style="margin:0 0 6px">Chantier signalé, validé et publié : <b>+10</b> · Premier à le signaler : <b>+5</b> · Intervenants renseignés (architecte, BET ou entreprise) : <b>+5</b> · Refusé ou en double : <b>0</b></p><p class="muted" style="margin:0">Niveaux : 🥉 Bronze dès 10 points · 🥈 Argent dès 100 points · 🥇 Or dès 250 points. Ce tableau n'est visible que par l'équipe.</p></div>
   <div class="toolbar"><span class="muted">${tot} chantier${tot>1?"s":""} publié${tot>1?"s":""} grâce à ${L.filter(x=>x.ch.length).length} adhérent${L.filter(x=>x.ch.length).length>1?"s":""}</span><div style="display:flex;gap:8px;flex-wrap:wrap"><select onchange="CT_F.m=this.value;route()" aria-label="Mois"><option value="">Toute la période</option>${mois.map(m=>`<option value="${m}" ${CT_F.m===m?"selected":""}>${nm(m)}</option>`).join("")}</select><select onchange="CT_F.v=this.value;route()" aria-label="Ville"><option value="">Toutes les villes</option>${Object.entries(VILLES).map(([k,v])=>`<option value="${esc(k)}" ${CT_F.v===k?"selected":""}>${esc(v.n)}</option>`).join("")}</select><button class="btn primary" onclick="exportCt()">Télécharger (Excel)</button></div></div>
   ${L.length?`<div class="tbl-wrap"><table class="adm"><thead><tr><th style="width:40px">#</th><th>Adhérent</th><th>Chantiers signalés</th><th>Validés</th><th class="hide-sm">En attente</th><th class="hide-sm">Refusés</th><th>Score</th><th>Niveau</th></tr></thead><tbody>
   ${L.map((x,i)=>`<tr><td><b>${i+1}</b></td><td><b>${esc(x.nom)}</b>${x.soc?`<br><small class="muted">${esc(x.soc)}</small>`:""}</td>
    <td>${x.ch.length?x.ch.map(c=>`<a href="#/chantier/${c.id}" title="${c.pts} points" style="white-space:nowrap">n° ${c.id}</a>`).join(", "):'<span class="muted">—</span>'}</td>
    <td>${x.ch.length}</td><td class="hide-sm">${x.att||"—"}</td><td class="hide-sm">${x.ref||"—"}</td><td><b style="font-size:17px">${x.score}</b></td><td style="white-space:nowrap">${NIVEAU(x.score)}</td></tr>`).join("")}
   </tbody></table></div>`:'<div class="empty">Aucun adhérent pour le moment.</div>'}
  </div>`;
}
function exportCt(){
  const L=contribs().map((x,i)=>({rang:i+1,nom:x.nom,soc:x.soc,chantiers:x.ch.map(c=>"n° "+c.id).join(", "),val:x.ch.length,att:x.att,ref:x.ref,score:x.score,niv:NIVEAU(x.score).replace(/^\S+\s/,"")}));
  csvDownload([["Rang","rang"],["Adhérent","nom"],["Société","soc"],["Chantiers signalés","chantiers"],["Validés","val"],["En attente","att"],["Refusés","ref"],["Score","score"],["Niveau","niv"]],L,"btp-direct-contributeurs");
}

/* Réglages */
function vAdmReg(){
  return `<div class="wrap">${admTabs("reglages")}
   <div class="panel" style="max-width:640px"><h2>Qui peut voir les chantiers ?</h2>
    <p class="muted">${SITE_PUBLIC?"<b style='color:var(--ao)'>Tout le monde</b>, même sans compte. Seuls les membres validés peuvent signaler un chantier.":"<b style='color:var(--fini)'>Uniquement les inscrits</b> : l'accès s'ouvre tout seul dès que la personne a rempli le formulaire et confirmé son e-mail. Vous pouvez retirer un accès dans l'onglet « Inscrits ». Les visiteurs voient les derniers chantiers verrouillés 🔒. C'est le réglage recommandé."}</p>
    <button class="btn lg" onclick="setPublic(${!SITE_PUBLIC})">${SITE_PUBLIC?"Réserver aux inscrits":"Ouvrir à tout le monde sans inscription"}</button>
   </div>
   <div class="panel" style="max-width:640px"><h2>Publicités</h2>
    <p class="muted">${PUBS_ON?"<b style='color:var(--ao)'>Visibles</b> : les membres voient les bannières et les encarts « Annoncer ici ».":"<b style='color:var(--fini)'>Masquées</b> : les membres et les visiteurs ne voient aucune publicité ni aucun espace publicitaire. Vous pouvez quand même préparer vos bannières dans l'onglet Publicités."}</p>
    <button class="btn lg" onclick="setPubs(${!PUBS_ON})">${PUBS_ON?"Masquer les publicités":"Afficher les publicités sur le site"}</button>
   </div>
   <div class="panel" style="max-width:640px"><h2>Annuaire des entreprises</h2>
    <p class="muted">${ANNUAIRE_ON?"<b style='color:var(--ao)'>Visible</b> : l'annuaire est dans le menu et en bas de page.":"<b style='color:var(--fini)'>Caché</b> : l'annuaire n'est plus dans les menus. Les fiches des entreprises restent accessibles depuis les chantiers et rien n'est supprimé."} Il ne montre que les entreprises qui ont la fiche complète.</p>
    <button class="btn lg" onclick="setAnnuaire(${!ANNUAIRE_ON})">${ANNUAIRE_ON?"Cacher l'annuaire":"Réafficher l'annuaire"}</button>
   </div>
   ${OFFRES_SQL?`<div class="panel" style="max-width:640px"><h2>Offres d'emploi</h2>
    <p class="muted">${OFF_REG.ouvert?"<b style='color:var(--fini)'>Visibles par tout le monde</b>, même sans compte : les candidats qui viennent de LinkedIn peuvent postuler tout de suite.":"<b style='color:var(--ao)'>Réservées aux inscrits</b> : un candidat doit créer un compte pour lire une offre."}</p>
    <button class="btn lg" onclick="setOffReg({offres_sans_inscription:${!OFF_REG.ouvert}},'Réglage enregistré')">${OFF_REG.ouvert?"Réserver aux inscrits":"Ouvrir à tout le monde"}</button>
    <form class="field" style="margin:16px 0 0" onsubmit="event.preventDefault();setOffReg({offres_mention:$('#rgMen').value.trim()},'Mention enregistrée')"><label for="rgMen">Mention du prix pour les recruteurs <span class="hint">(videz le champ pour ne rien afficher)</span></label><div style="display:flex;gap:8px"><input id="rgMen" maxlength="80" value="${esc(OFF_REG.mention)}"><button class="btn">Enregistrer</button></div></form>
    <div class="field" style="margin:16px 0 0;max-width:320px"><label for="rgOff">Durée d'une offre en ligne</label><select id="rgOff" onchange="setOffReg({offres_duree_jours:+this.value},'Durée enregistrée pour les prochaines offres')">${[...new Set([15,30,45,60,90,+OFF_REG.jours])].sort((a,b)=>a-b).map(j=>`<option value="${j}" ${j===+OFF_REG.jours?"selected":""}>${j} jours</option>`).join("")}</select></div>
   </div>`:""}
   <div class="panel" style="max-width:640px"><h2>Bon à savoir</h2><p class="muted" style="margin:0">Pour ajouter une ville qui manque, ou modifier le numéro WhatsApp et les liens LinkedIn, demandez à Claude : c'est une petite modification.</p></div></div>`;
}
async function setAnnuaire(v){const {error}=await sb.from("reglages").update({annuaire_visible:v}).eq("id",1);if(error)return toast(/annuaire_visible/.test(error.message)?"Collez d'abord le fichier 26-fiches-entreprises.sql dans Supabase.":"Erreur : "+error.message);await refresh();updateNav();route();toast(v?"Annuaire visible sur le site":"Annuaire caché")}
async function setPubs(v){const {error}=await sb.from("reglages").update({pubs_visibles:v}).eq("id",1);if(error)return toast(/pubs_visibles/.test(error.message)?"Collez d'abord le fichier 14-publicites-masquees.sql dans Supabase.":"Erreur : "+error.message);await refresh();route();toast(v?"Publicités visibles sur le site":"Publicités masquées")}
async function setPublic(v){const {error}=await sb.from("reglages").update({site_public:v}).eq("id",1);if(error)return toast("Erreur : "+error.message);await refresh();route();toast(v?"Chantiers visibles par tout le monde":"Chantiers réservés aux inscrits")}

/* ---------- Mon profil (membre) ---------- */
function vProfil(){
  if(!MEMBRE)return `<div class="wrap">${vSetup("Ce compte n'a pas de fiche membre à modifier.")}</div>`;
  const m=MEMBRE,parts=String(m.nom||"").trim().split(/\s+/),pre=parts[0]||"",nom=parts.slice(1).join(" ");
  const vk=villeId(m.ville),autreV=m.ville&&!vk;
  const profs=PROFILS.includes(m.profil)||!m.profil?PROFILS:[m.profil,...PROFILS];
  const st={valide:"Compte validé",attente:"En attente de validation",refuse:"Accès refusé"}[m.statut]||"";
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Mon profil</div>
   <div class="page-h"><div><h1>Mon profil</h1><p>Ces informations s'affichent avec vos commentaires, vos messages et dans le classement des contributeurs.</p></div></div>
   <div class="form-wrap"><form class="form" id="pfForm" onsubmit="saveProfil(event)">
    <div id="pfErr"></div>
    <div class="row">
     <div class="field"><label for="pPre">Prénom <span class="req">*</span></label><input id="pPre" required minlength="2" maxlength="100" autocomplete="given-name" value="${esc(pre)}"></div>
     <div class="field"><label for="pNom">Nom <span class="req">*</span></label><input id="pNom" required minlength="2" maxlength="100" autocomplete="family-name" value="${esc(nom)}"></div>
     <div class="field"><label for="pSoc">Société <span class="req">*</span></label><input id="pSoc" required minlength="2" maxlength="200" autocomplete="organization" value="${esc(m.societe||"")}"></div>
     <div class="field"><label for="pTel">Téléphone / WhatsApp</label><input id="pTel" type="tel" maxlength="50" autocomplete="tel" value="${esc(m.telephone||"")}"></div>
     <div class="field"><label for="pProf">Vous êtes</label><select id="pProf"><option value="">Choisir…</option>${profs.map(x=>`<option ${x===m.profil?"selected":""}>${esc(x)}</option>`).join("")}</select></div>
     <div class="field"><label for="pVille">Votre ville</label><select id="pVille"><option value="">Choisir…</option>${Object.entries(VILLES).map(([k,c])=>`<option value="${k}" ${k===vk?"selected":""}>${esc(c.n)}</option>`).join("")}<option value="autre" ${autreV?"selected":""}>Autre ville</option></select></div>
     <div class="field" style="grid-column:1/-1"><label for="pLi">Lien de votre profil LinkedIn</label><input id="pLi" type="text" inputmode="url" autocapitalize="off" maxlength="300" placeholder="https://www.linkedin.com/in/votre-nom" value="${esc(m.linkedin||"")}"></div>
     <div class="field" style="grid-column:1/-1"><label for="pMail">E-mail <span class="hint">(non modifiable ici : écrivez-nous pour le changer)</span></label><input id="pMail" type="email" disabled value="${esc(m.email||(SESSION&&SESSION.user.email)||"")}"></div>
    </div>
    <button class="btn primary lg" style="width:100%" id="pBtn">Enregistrer mes modifications</button>
   </form>
   <aside><div class="side-box"><h3>Mon compte</h3><p class="muted" style="margin:0 0 12px">${esc(st)}${m.created_at?` · membre depuis ${new Date(m.created_at).toLocaleDateString("fr-FR",{month:"long",year:"numeric"})}`:""}</p>${m.statut==="valide"?`<p style="margin:0 0 12px"><a href="#/pour-vous" style="color:var(--accent);font-weight:600">🔔 Régler mes alertes</a></p>`:""}<button class="btn" style="width:100%" onclick="logout()">Se déconnecter</button></div></aside>
   </div></div>`;
}
async function saveProfil(e){
  e.preventDefault();
  const err=t=>{$("#pfErr").innerHTML=`<div class="err">${t}</div>`;$("#pfErr").scrollIntoView({block:"center"})};
  let li=$("#pLi").value.trim();
  if(li){if(!/^https?:\/\//i.test(li))li="https://"+li;li=li.replace(/^http:/i,"https:");
    if(!/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|company|pub)\/[^\s]+/i.test(li))return err("Le lien LinkedIn doit ressembler à https://www.linkedin.com/in/votre-nom")}
  const v=$("#pVille").value,ville=v==="autre"?(MEMBRE.ville&&!villeId(MEMBRE.ville)?MEMBRE.ville:"Autre"):(VILLES[v]?VILLES[v].n:null);
  const btn=$("#pBtn");btn.disabled=true;btn.textContent="Enregistrement…";$("#pfErr").innerHTML="";
  const {data,error}=await sb.rpc("mon_profil",{p_prenom:$("#pPre").value.trim(),p_nom:$("#pNom").value.trim(),p_societe:$("#pSoc").value.trim(),
    p_telephone:$("#pTel").value.trim(),p_profil:$("#pProf").value,p_ville:ville,p_linkedin:li||null});
  btn.disabled=false;btn.textContent="Enregistrer mes modifications";
  if(error){console.error(error);return err(/mon_profil|schema cache|does not exist/i.test(error.message||"")?"La rubrique n'est pas encore activée : collez le fichier « 21-mon-profil.sql » dans Supabase.":"Enregistrement impossible : "+esc(error.message))}
  if(data)Object.assign(MEMBRE,Array.isArray(data)?data[0]:data);
  updateNav();route();toast("Votre profil est enregistré");
}

/* ---------- Routeur ---------- */
let lastView="";
function route(){
  maps.forEach(m=>m.remove());maps=[];
  closeModal();closeLb();$("#nav").classList.remove("open");{const pn=$("#notifPanel");if(pn)pn.remove()}
  const app=$("#app");
  if(/access_token|type=recovery|error_description/.test(location.hash)){app.innerHTML='<div class="loading"><div class="spin"></div>Connexion…</div>';return}
  if(!READY)return;
  const [, r="", a, b, c2]=(location.hash||"#/").split("/");
  let navKey=r||"home";
  const view=r+"/"+(a||"");
  const closed=!ACCESS();
  if(r==="admin"){
    if(!SESSION)app.innerHTML=vLogin(true);
    else if(!IS_ADMIN)app.innerHTML=`<div class="wrap">${vSetup("Ce compte n'a pas encore les droits administrateur. Lancez le script « 2-devenir-admin.sql » dans Supabase avec votre e-mail, puis rechargez la page.")}<p style="text-align:center"><a href="#/" onclick="logout();return false">Se déconnecter</a></p></div>`;
    else if(!a||a==="signalements")app.innerHTML=vAdmSig();
    else if(a==="chantiers")app.innerHTML=vAdmCh();
    else if(a==="demandes")app.innerHTML=vAdmDem();
    else if(a==="entreprises")app.innerHTML=vAdmCo();
    else if(a==="offres"){
      const o=b&&ADM.off.find(x=>String(x.id)===b);if(o)OFF_VUE=offExp(o)||o.etat==="refusee"?"finie":o.etat;
      app.innerHTML=vAdmOff();offVignettes();if(o)openPostOffre(o.id);
    }
    else if(a==="reglages")app.innerHTML=vAdmReg();
    else if(a==="inscrits")app.innerHTML=vAdmMem();
    else if(a==="contributeurs")app.innerHTML=vAdmCt();
    else if(a==="publicites"){app.innerHTML=vAdmPub();bindPub()}
    else if(a==="edit"){app.innerHTML=vAdmEdit(b,b==="nouveau"?c2:null);if($("#edForm")){bindEdit();if(b!=="nouveau")drawEtAdm(+b)}}
    else app.innerHTML=vNotFound();
  }
  else if(r==="connexion"){if(SESSION){location.hash=IS_ADMIN?"#/admin":"#/";return}app.innerHTML=vLogin(false);navKey="home"}
  else if(r==="profil"){if(!SESSION){location.hash="#/connexion";return}app.innerHTML=vProfil();navKey="profil"}
  else if(r==="partenaires"){app.innerHTML=vPartenaires()}
  else if(r==="emplois"&&OFFRES_SQL){app.innerHTML=vEmplois();drawEmplois()}
  else if(r==="emploi"&&OFFRES_SQL){app.innerHTML=vEmploi(a);offVue(+a);navKey="emplois"}
  else if(r==="recruter"&&OFFRES_SQL){app.innerHTML=vRecruter();offApercuInit();navKey="emplois"}
  else if(r==="inscription"&&!SESSION){app.innerHTML=vBientot();loadVerrou().then(()=>{const f=$("#acces");if(f)f.scrollIntoView({behavior:"smooth"})});navKey="home"}
  else if(SESSION&&!ACCESS()){app.innerHTML=vAttente();navKey="home"}
  else if(r==="signaler"&&CAN_SIGNAL()){app.innerHTML=vSignal()}
  else if(r==="signaler"){location.hash=SESSION?"#/":"#/inscription";return}
  else if(closed){app.innerHTML=vBientot();loadVerrou();navKey="home"}
  else if(r===""){app.innerHTML=vHome();fitTo(makeMap($("#map1"),PUB(),[32.2,-6.4],6),PUB());loadTopCt()}
  else if(r==="classement"&&SESSION){app.innerHTML=vClassement();loadClassement()}
  else if(r==="discussions"&&DISC_MEMBRE()){app.innerHTML=vDiscussions();loadDiscussions();navKey="discussions"}
  else if(r==="discussion"&&DISC_MEMBRE()){app.innerHTML=vDiscussion();loadDiscussion(+a);navKey="discussions"}
  else if(r==="pour-vous"&&MEMBRE&&MEMBRE.statut==="valide"){app.innerHTML=vPourVous();marquerVu()}
  else if(r==="marches-publics"){app.innerHTML=vMarches()}
  else if(r==="ville"&&VILLES[a]){app.innerHTML=vList(a);bindList(a);navKey="villes"}
  else if(r==="chantiers"){app.innerHTML=vList(null);bindList(null)}
  else if(r==="villes"){app.innerHTML=vVilles();makeMap($("#map1"),PUB(),[31.8,-7.2],5)}
  else if(r==="chantier"){app.innerHTML=vDetail(a);const c=CH.find(x=>x.id==a);if(c&&(c.publie||IS_ADMIN)){loadSocial(c.id);loadEtapes(c.id);if(SESSION&&c.publie)loadAutFiche(c.id);makeMap($("#map1"),[c],llOf(c),c.lat!=null?15:13);if(c.publie&&!IS_ADMIN&&sessionStorage.getItem("v"+c.id)!=="1"){try{sessionStorage.setItem("v"+c.id,"1")}catch(e){}sb.rpc("compter_vue",{cid:c.id}).then(()=>{})}}navKey="chantiers"}
  else if(r==="entreprise"&&CO[a]){app.innerHTML=vCompany(a);loadCoPriv(a);loadCoPub(a);const l=chOf(a);const ctr=CO[a].v&&VILLES[CO[a].v]?VILLES[CO[a].v].ll:[31.8,-7.2];fitTo(makeMap($("#map1"),l,ctr,6),l,20);navKey=ANNUAIRE_ON?"entreprises":"chantiers"}
  else if(r==="entreprises"&&!ANNUAIRE_ON){location.replace("#/chantiers");return}
  else if(r==="entreprises"){app.innerHTML=vCompanies();if($("#cfQ"))filtreCo()}
  else app.innerHTML=vNotFound();
  $$("nav.main a").forEach(x=>{if(x.dataset.r===navKey)x.setAttribute("aria-current","page");else x.removeAttribute("aria-current")});
  if(view!==lastView)window.scrollTo(0,0);
  lastView=view;
  drawPubBas(r!=="admin"&&r!=="partenaires"&&r!=="connexion"&&r!=="inscription"&&!closed&&!(SESSION&&!ACCESS()));
  bienvenue();
}
function bienvenue(){
  if(IS_ADMIN||!MEMBRE||MEMBRE.statut!=="valide")return;
  const k="btp_bienvenue_"+MEMBRE.user_id;
  try{if(localStorage.getItem(k))return;localStorage.setItem(k,"1")}catch(e){return}
  openModal(`<div class="success" style="padding:16px 0 4px"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="padding:0">Tous les chantiers sont débloqués, bienvenue !</h2><p>Merci ${esc(MEMBRE.nom||"")} ! Vous faites maintenant partie de la communauté BTP Direct : les chantiers du Maroc, leurs intervenants, et des échanges entre professionnels du BTP, de la construction et de l'architecture. Aimez, commentez, partagez et signalez de nouveaux chantiers.</p><button class="btn primary lg" onclick="closeModal()">Découvrir les chantiers</button></div>`);
}
window.addEventListener("hashchange",route);

/* ---------- Visuel LinkedIn du membre ---------- */
/* Photo principale : le membre qui a partagé le chantier, ou l'équipe */
const canPhotoP=c=>!!c&&(IS_ADMIN||(MEMBRE&&MEMBRE.statut==="valide"&&c.raw&&c.raw.auteur_id===MEMBRE.user_id));
function openPhotoP(cid){
  const c=CH.find(x=>x.id===cid);if(!canPhotoP(c))return;
  openModal(`<h2>Photo principale</h2><p>Cliquez sur la photo à mettre en avant. Elle s'affichera sur la carte du chantier, en haut de la fiche et quand la fiche est partagée.</p>
   <div class="thumbs" style="gap:10px">${c.photos.map((u,i)=>`<div class="ph" style="width:150px;height:112px;cursor:pointer;outline:${i===0?"3px solid var(--accent)":"none"};outline-offset:-3px" onclick="setPhotoP(${cid},${i},this)"><img src="${esc(u)}" alt="Photo ${i+1}">${i===0?'<span class="main">Principale</span>':""}</div>`).join("")}</div>`);
}
async function setPhotoP(cid,i,el){
  const c=CH.find(x=>x.id===cid);if(!c||i===0){closeModal();return}
  el.style.opacity=".5";
  const {data,error}=await sb.rpc("photo_principale",{cid,idx:i+1});
  if(error){el.style.opacity="";toast(/photo_principale/.test(error.message||"")?"Fonction pas encore installée : exécutez 18-photo-principale.sql dans Supabase.":"Impossible : "+(error.message||error));return}
  c.photos=data||[c.photos[i],...c.photos.filter((_,j)=>j!==i)];if(c.raw)c.raw.photos=c.photos;
  closeModal();toast("Photo principale enregistrée");route();
}
const canVisuel=c=>!!c&&c.publie&&(IS_ADMIN||(MEMBRE&&MEMBRE.statut==="valide"&&c.raw&&c.raw.auteur_id===MEMBRE.user_id));
function liIdentity(){
  const u=SESSION&&SESSION.user;if(!u)return null;
  const id=(u.identities||[]).find(i=>i.provider==="linkedin_oidc");if(!id)return null;
  const d=id.identity_data||{};
  return {name:d.name||[d.given_name,d.family_name].filter(Boolean).join(" "),picture:d.picture||d.avatar_url||""};
}
async function connectLinkedIn(cid,publier){
  const opts={redirectTo:location.origin+location.pathname+"?visuel="+cid+(publier?"&publier=1":""),scopes:"openid profile email w_member_social"};
  const {error}=liIdentity()?await sb.auth.signInWithOAuth({provider:"linkedin_oidc",options:opts}):await sb.auth.linkIdentity({provider:"linkedin_oidc",options:opts});
  if(error){console.error(error);toast(IS_ADMIN&&/manual linking/i.test(error.message||"")?"Dans Supabase › Authentication, activez « Allow manual linking », puis réessayez.":"La connexion LinkedIn n'est pas encore disponible. Choisissez une photo à la main.")}
}
const VIS={cid:null,photo:null,bg:null,logo:null,name:"",showName:true,showPhoto:true};
async function imgFrom(src){
  if(!src)return null;
  try{
    if(src instanceof Blob)return await createImageBitmap(src);
    const u=/^https:\/\/media\.licdn\.com\//.test(src)?"/api/photo?u="+encodeURIComponent(src):src;
    const r=await fetch(u,{mode:"cors"});if(!r.ok)return null;
    return await createImageBitmap(await r.blob());
  }catch(e){console.warn("image",e);return null}
}
async function openVisuel(cid){
  const c=CH.find(x=>x.id===cid);if(!canVisuel(c))return;
  try{const {data}=await sb.auth.getUser();if(data&&data.user)SESSION={...SESSION,user:data.user}}catch(e){}
  const li=liIdentity();
  Object.assign(VIS,{cid,photo:null,bg:null,showName:true,showPhoto:true,
    name:IS_ADMIN?(c.raw.auteur_nom||""):(li&&li.name)||(MEMBRE&&MEMBRE.nom)||""});
  openModal(`<h2>Mon visuel LinkedIn</h2><p>Une image aux couleurs de BTP Direct, prête à publier sur LinkedIn.</p>
   <canvas id="visC" width="1080" height="1350" style="width:100%;max-width:340px;display:block;margin:0 auto 14px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.18)"></canvas>
   ${c.photos.length>1?`<div style="margin:0 0 14px"><span class="lab" style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">Photo du chantier sur l'image</span><div class="thumbs" id="visBgs" style="margin-top:0">${c.photos.map((u,i)=>`<div class="ph" style="cursor:pointer;outline:${i===0?"3px solid var(--accent)":"none"};outline-offset:-3px" onclick="visBg(${i})"><img src="${esc(u)}" alt="Photo ${i+1}"></div>`).join("")}</div></div>`:""}
   <label class="check"><input type="checkbox" id="visN" checked onchange="VIS.showName=this.checked;drawVisuel()">Afficher ${IS_ADMIN?"le":"mon"} nom</label>
   <div class="field" id="visNF"><input id="visName" maxlength="60" value="${esc(VIS.name)}" oninput="VIS.name=this.value;drawVisuel()" placeholder="Prénom Nom"></div>
   <label class="check"><input type="checkbox" id="visP" checked onchange="VIS.showPhoto=this.checked;drawVisuel()">Afficher ${IS_ADMIN?"la":"ma"} photo de profil</label>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin:-4px 0 16px">
    ${li&&li.picture?`<button type="button" class="btn" onclick="usePhoto(liIdentity().picture)">Utiliser ma photo LinkedIn</button>`:`<button type="button" class="btn" style="color:#0a66c2;border-color:#0a66c2" onclick="connectLinkedIn(${cid})">in · Connecter mon LinkedIn</button>`}
    <label class="btn" style="cursor:pointer">Choisir une photo<input type="file" accept="image/*" hidden onchange="if(this.files[0])usePhoto(this.files[0])"></label>
   </div>
   <div style="display:grid;gap:8px">
    <button class="btn lg" style="background:#0a66c2;border-color:#0a66c2;color:#fff" onclick="shareLinkedIn(${cid})">in · Publier sur LinkedIn</button>
    <button class="btn" onclick="dlVisuel()">⬇ Télécharger l'image</button>
   </div>
   <p class="fine">Le bouton bleu publie l'image et son texte sur votre profil LinkedIn. Vous pouvez relire et modifier le texte avant. Votre photo sert seulement à créer l'image : elle n'est pas enregistrée sur le site.</p>`);
  const [lg,bg]=await Promise.all([imgFrom("logo.webp"),imgFrom(c.photos[0])]);
  VIS.logo=lg;VIS.bg=bg;
  if(li&&li.picture)VIS.photo=await imgFrom(li.picture);
  drawVisuel();
}
async function visBg(i){
  const c=CH.find(x=>x.id===VIS.cid);if(!c||!c.photos[i])return;
  $$("#visBgs .ph").forEach((el,j)=>el.style.outline=j===i?"3px solid var(--accent)":"none");
  const im=await imgFrom(c.photos[i]);if(!im)return toast("Photo impossible à charger. Choisissez-en une autre.");
  VIS.bg=im;drawVisuel();
}
async function usePhoto(src){toast("Chargement de la photo…");const im=await imgFrom(src);if(!im)return toast("Photo impossible à charger. Choisissez-en une autre.");VIS.photo=im;VIS.showPhoto=true;const p=$("#visP");if(p)p.checked=true;drawVisuel()}
function drawVisuel(){
  const cv=$("#visC");if(!cv)return;const c=CH.find(x=>x.id===VIS.cid);if(!c)return;
  const x=cv.getContext("2d"),W=1080,NAV="#0e3468",GOLD="#f4c430",RED="#e30a23";
  const F=(w,s,f)=>`${w} ${s}px ${f==="d"?'Archivo, "Arial Narrow", Arial':'Inter, Arial'}, sans-serif`;
  const rr=(X,Y,w,h,r)=>{x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()};
  const fit=(t,max)=>{t=String(t||"");if(x.measureText(t).width<=max)return t;while(t.length>1&&x.measureText(t+"…").width>max)t=t.slice(0,-1);return t+"…"};
  x.clearRect(0,0,W,1350);x.textBaseline="alphabetic";
  // haut : photo ou illustration
  x.save();x.beginPath();x.rect(0,0,W,770);x.clip();
  if(VIS.bg){const b=VIS.bg,s=Math.max(W/b.width,770/b.height);x.drawImage(b,(W-b.width*s)/2,(770-b.height*s)/2,b.width*s,b.height*s);
    let g=x.createLinearGradient(0,0,0,220);g.addColorStop(0,"rgba(0,0,0,.35)");g.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=g;x.fillRect(0,0,W,220)}
  else{let g=x.createLinearGradient(0,0,0,770);[[0,"#4b6a8f"],[.45,"#8ea6b4"],[.62,"#a9b89c"],[.75,"#3a3a3a"],[1,"#1d1d1d"]].forEach(a=>g.addColorStop(a[0],a[1]));x.fillStyle=g;x.fillRect(0,0,W,770);
    x.fillStyle="#d9ad2a";x.fillRect(132,92,10,460);x.fillRect(132,90,480,9);
    [[200,385,200],[370,305,280],[540,225,360],[708,385,200]].forEach(([bx,by,bh])=>{x.fillStyle="#b9b2a6";x.fillRect(bx,by,138,bh);x.fillStyle="#555d70";for(let wy=by+15;wy<by+bh-40;wy+=40)x.fillRect(bx+16,wy,106,18)})}
  let g=x.createLinearGradient(0,410,0,770);g.addColorStop(0,"rgba(10,15,25,0)");g.addColorStop(1,"rgba(10,15,25,.88)");x.fillStyle=g;x.fillRect(0,410,W,360);
  x.restore();
  // logo
  x.save();x.beginPath();x.arc(110,110,76,0,7);x.fillStyle="#fff";x.fill();x.lineWidth=5;x.strokeStyle=NAV;x.stroke();x.clip();if(VIS.logo)x.drawImage(VIS.logo,40,40,140,140);x.restore();
  // pastilles
  const pill=(t,y,bg)=>{x.font=F(800,25,"d");const w=x.measureText(t).width+40;rr(1040-w,y,w,46,23);x.fillStyle=bg;x.fill();x.fillStyle="#fff";x.fillText(t,1060-w,y+32)};
  pill("INFO CHANTIER",48,RED);pill((STATUTS[c.st]?STATUTS[c.st].l:"").toUpperCase(),108,c.st==="fini"?"#2f7d4f":c.st==="ao"?"#d19a12":RED);
  // titre (3 lignes max) et ville
  x.font=F(800,62,"d");const words=String(c.nom).split(/\s+/),lines=[];let cur="";
  words.forEach(w=>{const t=cur?cur+" "+w:w;if(x.measureText(t).width>956&&cur){lines.push(cur);cur=w}else cur=t});if(cur)lines.push(cur);
  if(lines.length>3){lines.length=3;lines[2]=fit(lines[2]+" …",956)}
  x.save();x.shadowColor="rgba(0,0,0,.45)";x.shadowBlur=12;x.shadowOffsetY=3;x.fillStyle="#fff";
  lines.forEach((l,i)=>x.fillText(l,62,675-(lines.length-1-i)*67-14));x.restore();
  x.fillStyle=GOLD;x.beginPath();x.moveTo(79,742);x.bezierCurveTo(60,718,62,700,62,697);x.arc(79,697,17,Math.PI,0);x.bezierCurveTo(96,700,98,718,79,742);x.fill();
  x.fillStyle=NAV;x.beginPath();x.arc(79,697,6,0,7);x.fill();
  x.font=F(600,34);x.fillStyle="#fff";x.fillText(fit([c.q,vNom(c.v)].filter(Boolean).reverse().join(", "),900),110,722);
  // bande chantier
  x.fillStyle="#1a1a1a";x.fillRect(0,770,W,26);x.fillStyle=GOLD;for(let i=-30;i<W+30;i+=44){x.beginPath();x.moveTo(i,796);x.lineTo(i+22,796);x.lineTo(i+48,770);x.lineTo(i+26,770);x.fill()}
  // informations
  x.fillStyle=NAV;x.fillRect(0,796,W,330);
  const who=r=>{const i=c.ints.find(a=>a[0]===r);return i&&CO[i[1]]?CO[i[1]].n:""};
  const delai=c.st==="fini"?(c.fin!=="n.c."?"Livré "+c.fin:""):[c.debut!=="n.c."?c.debut:"",c.fin!=="n.c."?c.fin:""].filter(Boolean).join(" → ");
  const items=[["Maître d'ouvrage",who("Maître d'ouvrage")],["Architecte",who("Architecte")],["BET",who("Bureau d'études")],["Entreprise",who("Entreprise générale")],["Montant",c.montant!=="n.c."?c.montant:""],["Délai",delai]].filter(i=>i[1]).slice(0,6);
  items.forEach(([l,v],i)=>{const X=60+(i%2)*508,Y=826+Math.floor(i/2)*98;x.fillStyle=GOLD;x.fillRect(X,Y,5,72);
    x.font=F(700,21);x.fillText(l.toUpperCase(),X+25,Y+22);x.fillStyle="#fff";x.font=F(600,30);x.fillText(fit(v,420),X+25,Y+58)});
  // bande membre
  x.fillStyle="#fff";x.fillRect(0,1126,W,110);
  const nm=VIS.name.trim();let tx=60;
  if(VIS.showName&&nm){
    if(VIS.showPhoto){x.save();x.beginPath();x.arc(102,1181,40,0,7);x.closePath();
      if(VIS.photo){x.clip();const p=VIS.photo,s=Math.max(80/p.width,80/p.height);x.drawImage(p,102-p.width*s/2,1181-p.height*s/2,p.width*s,p.height*s)}
      else{x.fillStyle=NAV;x.fill();x.fillStyle="#fff";x.font=F(800,28,"d");x.textAlign="center";x.fillText(nm.split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase(),102,1191);x.textAlign="left"}
      x.restore();x.beginPath();x.arc(102,1181,42,0,7);x.lineWidth=4;x.strokeStyle=GOLD;x.stroke();tx=160}
    x.fillStyle="#5d6975";x.font=F(600,20);x.fillText("Chantier partagé par",tx,1166);
    x.fillStyle=NAV;x.font=F(800,34,"d");x.fillText(fit(nm,600-tx+60),tx,1206);
  }else{x.fillStyle=NAV;x.font=F(800,30,"d");x.fillText("Partagé par un membre",60,1192)}
  x.font=F(700,20);const bw=Math.max(x.measureText("Membre de la communauté").width,x.measureText("BTP Direct").width)+90;
  rr(1020-bw,1146,bw,70,35);x.fillStyle=NAV;x.fill();x.beginPath();x.arc(1020-bw+34,1181,20,0,7);x.fillStyle=GOLD;x.fill();
  x.strokeStyle=NAV;x.lineWidth=4;x.beginPath();x.moveTo(1020-bw+25,1182);x.lineTo(1020-bw+32,1189);x.lineTo(1020-bw+44,1174);x.stroke();
  x.fillStyle="#fff";x.fillText("Membre de la communauté",1020-bw+66,1176);x.fillText("BTP Direct",1020-bw+66,1200);
  // pied
  x.fillStyle=RED;x.fillRect(0,1236,W,114);x.fillStyle="#fff";x.font=F(800,33,"d");x.fillText("L'actualité des chantiers au Maroc",60,1305);
  x.font=F(700,25);x.textAlign="right";x.fillText("Rejoignez BTP Direct",1020,1303);x.textAlign="left";
  const nf=$("#visNF");if(nf)nf.hidden=!VIS.showName;
  VIS.blob=null;clearTimeout(VIS.bt);VIS.bt=setTimeout(()=>{try{cv.toBlob(b=>{VIS.blob=b},"image/png")}catch(e){}},250);
}
function dlVisuel(){
  const cv=$("#visC"),c=CH.find(x=>x.id===VIS.cid);if(!cv||!c)return;
  try{cv.toBlob(b=>{if(!b)return toast("Téléchargement impossible sur cet appareil.");const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=`btp-direct-${slugify(c.nom)}.png`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Image téléchargée")},"image/png")}
  catch(e){console.error(e);toast("La photo du chantier bloque le téléchargement. Réessayez sans photo.")}
}
function postTexte(c){
  return `🏗️ ${c.nom} · ${vNom(c.v)}\n\nJe suis fier de partager ce chantier sur @BTP Direct, la communauté du BTP, de la construction et de l'architecture au Maroc 🇲🇦\n\nSur BTP Direct, tous les chantiers du Maroc sont au même endroit : qui construit quoi, où et avec qui.\n\n👉 Découvrez ce chantier et ses intervenants : ${shareUrl(c.id)}\n\n#BTP #Construction #Architecture #Maroc #${slugify(vNom(c.v)).replace(/-/g,"")} #BTPDirect`;
}
function liToken(){try{const o=JSON.parse(sessionStorage.getItem("btp_li")||"null");return o&&o.e>Date.now()&&o.u===(SESSION&&SESSION.user.id)?o.t:null}catch(e){return null}}
function saveLiToken(s){try{if(s&&s.provider_token)sessionStorage.setItem("btp_li",JSON.stringify({t:s.provider_token,u:s.user.id,e:Date.now()+50*60000}))}catch(e){}}
const estMobile=()=>/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));
function shareLinkedIn(cid){
  const c=CH.find(x=>x.id===cid);if(!c)return;
  const t=postTexte(c).replace("@BTP Direct","BTP Direct");
  if(estMobile()&&VIS.blob&&navigator.canShare){
    const f=new File([VIS.blob],`btp-direct-${slugify(c.nom)}.png`,{type:"image/png"});
    if(navigator.canShare({files:[f]})){
      try{navigator.clipboard.writeText(t).catch(()=>{})}catch(e){}
      navigator.share({files:[f],text:t,title:c.nom}).catch(()=>{});
      toast("Choisissez LinkedIn : l'image et le texte sont prêts");return;
    }
  }
  openPublier(cid);
}
function openPublier(cid,txt){
  const c=CH.find(x=>x.id===cid);if(!c)return;
  const cv=$("#visC");if(cv){try{VIS.jpg=cv.toDataURL("image/jpeg",0.9)}catch(e){VIS.jpg=null}}
  if(!VIS.jpg)return toast("La photo du chantier empêche la publication. Décochez-la ou réessayez.");
  const tok=liToken();
  openModal(`<h2>Publier sur LinkedIn</h2><p>Relisez votre post, modifiez-le si vous voulez, puis publiez.</p>
   <div style="display:grid;grid-template-columns:110px 1fr;gap:14px;align-items:start"><img src="${VIS.jpg}" alt="" style="width:110px;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.15)"><textarea id="liTxt" maxlength="2900" style="width:100%;min-height:230px;font-size:14px">${esc(txt||postTexte(c))}</textarea></div>
   <div id="liErr" style="margin-top:10px"></div>
   ${tok?`<button class="btn lg" id="liBtn" style="width:100%;margin-top:12px;background:#0a66c2;border-color:#0a66c2;color:#fff" onclick="publierLinkedIn(${cid})">in · Publier maintenant</button>`
     :`<button class="btn lg" style="width:100%;margin-top:12px;background:#0a66c2;border-color:#0a66c2;color:#fff" onclick="try{sessionStorage.setItem('btp_li_txt',$('#liTxt').value)}catch(e){};connectLinkedIn(${cid},true)">in · Connecter LinkedIn et publier</button><p class="fine">LinkedIn vous demande une seule fois l'autorisation de publier pour vous. BTP Direct ne publie rien sans votre clic.</p>`}
   <button class="btn" style="width:100%;margin-top:8px" onclick="openVisuel(${cid})">← Revenir au visuel</button>`);
}
async function publierLinkedIn(cid){
  const c=CH.find(x=>x.id===cid),b=$("#liBtn"),tok=liToken(),txt=$("#liTxt").value.trim();
  if(!c||!txt)return;if(!tok)return openPublier(cid,txt);
  b.disabled=true;b.textContent="Publication en cours…";$("#liErr").innerHTML="";
  let r,d={};
  try{r=await fetch("/api/linkedin-post",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:tok,text:txt,title:c.nom,image:VIS.jpg})});d=await r.json().catch(()=>({}))}catch(e){r=null}
  if(r&&r.ok&&d.ok){
    openModal(`<div class="form success" style="box-shadow:none;padding:10px 0"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="border:0;padding:0">Publié sur LinkedIn !</h2><p>Votre chantier est en ligne sur votre profil. Merci de faire grandir la communauté BTP Direct.</p><a class="btn primary" href="${esc(d.url)}" target="_blank" rel="noopener">Voir mon post</a></div>`);return}
  if(r&&r.status===401){try{sessionStorage.removeItem("btp_li")}catch(e){}return openPublier(cid,txt)}
  $("#liErr").innerHTML=`<div class="err">${r&&r.status===403?"LinkedIn refuse la publication : l'autorisation de publier n'est pas encore activée pour BTP Direct. Prévenez l'équipe.":"La publication n'a pas abouti. Réessayez dans un instant."}</div>`;
  b.disabled=false;b.textContent="in · Publier maintenant";
}
async function copyPost(cid){
  const c=CH.find(x=>x.id===cid);if(!c)return;
  const t=postTexte(c).replace("@BTP Direct","BTP Direct");
  try{await navigator.clipboard.writeText(t);toast("Texte copié : collez-le dans votre post LinkedIn")}catch(e){openModal(`<h2>Texte du post</h2><textarea style="width:100%;min-height:220px" readonly>${esc(t)}</textarea>`)}
}

/* =========================================================
   OFFRES D'EMPLOI
   Le recruteur envoie son offre, l'administrateur la vérifie, puis la publie
   lui-même sur la page LinkedIn BTP Direct avec le visuel et le texte préparés ici.
   ========================================================= */
const CONTRATS=["CDI","CDD","Intérim","Stage","Freelance / mission"];
const EXPERIENCES=["Débutant accepté","1 à 3 ans","3 à 5 ans","5 à 10 ans","Plus de 10 ans"];
const offVille=o=>vNom(o.ville_id)||"Plusieurs villes";
const offUrl=id=>location.origin+"/o/"+id;
const offLogo=(o,s=56)=>/^data:image\/jpeg;base64,[\w+/=]+$/.test(o.logo||"")?`<img src="${o.logo}" alt="" style="width:${s}px;height:${s}px;object-fit:contain;border-radius:12px;border:1px solid var(--line);background:#fff;flex:none">`:`<div class="co-logo" style="width:${s}px;height:${s}px;border-radius:12px;font-size:${Math.round(s*.34)}px;background:#0e3468">${esc(initials(o.entreprise))}</div>`;
const offTags=o=>`<span class="tag">${esc(o.contrat)}</span> <span class="tag">${esc(o.experience)}</span>${o.nb_postes>1?` <span class="tag">${o.nb_postes} postes</span>`:""}`;
async function loadOffres(){
  OFFRES=[];
  try{const {data,error}=await sb.rpc("offres_publiques");OFFRES_SQL=!error;if(!error)OFFRES=data||[]}catch(e){OFFRES_SQL=false}
  try{const {data,error}=await sb.from("reglages").select("offres_sans_inscription,offres_duree_jours,offres_mention").eq("id",1).maybeSingle();if(!error&&data)OFF_REG={ouvert:data.offres_sans_inscription,jours:data.offres_duree_jours,mention:data.offres_mention||""}}catch(e){}
}
const offCarte=o=>`<a class="disc-item off-item" href="#/emploi/${o.id}">${offLogo(o)}<div style="flex:1;min-width:0"><h3 style="margin-top:0">${esc(o.poste)}</h3><small><b>${esc(o.entreprise)}</b> · ${esc(offVille(o))} · ${esc(ago(o.publie_le))}</small><div class="off-tags">${offTags(o)}</div></div><span class="off-go">Voir l'offre →</span></a>`;
function offCta(){
  return `<div class="cta"><div><h2>Vous recrutez ?</h2><p>Entreprises, bureaux d'études, architectes, fournisseurs et fabricants de matériaux : nous publions votre offre sur la page LinkedIn BTP Direct, et les CV arrivent dans votre boîte mail.</p>
   <div class="acts"><a class="btn primary lg" href="#/recruter">Publier une offre d'emploi</a>${offPrix()}</div></div>
   <ol class="steps"><li><span class="n">1</span><div><b>Vous décrivez le poste</b><span class="muted">Un formulaire court, sans créer de compte.</span></div></li>
   <li><span class="n">2</span><div><b>On vérifie et on crée le visuel</b><span class="muted">Une image et un texte aux couleurs de BTP Direct.</span></div></li>
   <li><span class="n">3</span><div><b>On publie sur notre page LinkedIn</b><span class="muted">Vous recevez les CV par e-mail.</span></div></li></ol></div>`;
}
/* Mention du prix (« Gratuit en ce moment »), modifiable dans Modération > Réglages. Vide = rien ne s'affiche. */
const offPrix=()=>OFF_REG.mention?`<span class="off-prix">${esc(OFF_REG.mention)}</span>`:"";
/* Rubrique emploi sur l'accueil : bloc à part, caché quand il n'y a aucune offre */
const offBoite=o=>`<a class="off-boite" href="#/emploi/${o.id}"><div class="off-boite-h">${offLogo(o,52)}<div><b>${esc(o.entreprise)}</b><small>${esc(offVille(o))}</small></div></div><h3>${esc(o.poste)}</h3><div class="off-tags">${offTags(o)}</div><span class="off-go">Voir l'offre →</span></a>`;
function offBloc(){
  if(!OFFRES.length)return "";
  return `<section class="off-band" aria-label="Offres d'emploi"><div class="wrap"><div class="off-band-h"><div><span class="off-sur">Espace emploi</span><h2>Ils recrutent en ce moment</h2><p>Travaux, études, commerce, direction : les offres des entreprises et des fournisseurs du secteur.</p></div><a class="btn brand2" href="#/emplois">Toutes les offres (${OFFRES.length})</a></div>
   <div class="off-grille">${OFFRES.slice(0,3).map(offBoite).join("")}</div>
   <p class="off-rec">Vous recrutez ? <a href="#/recruter">Publiez votre offre d'emploi</a> ${offPrix()}</p></div></section>`;
}
/* Encart emploi de l'accueil : deux chemins, trouver un emploi ou recruter.
   « cote » : colonne de droite, sous le TOP contributeurs. « mob » : sous le grand bandeau, sur téléphone.
   Absent quand la rubrique emploi n'est pas installée, comme le menu « Emploi ». */
const titreAccueil=()=>OFFRES_SQL?`Les chantiers et les emplois du BTP au Maroc, <em>au même endroit.</em>`:`Tous les chantiers du Maroc, <em>au même endroit.</em>`;
function offEncart(ou){
  if(!OFFRES_SQL)return "";
  const n=OFFRES.length,f='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  return `<nav class="off-enc ${ou}" aria-label="Emploi"><h2>L'emploi dans le BTP</h2>
   <a class="off-enc-l" href="#/emplois"><span><b>Je cherche un emploi</b><small>${n?`${n} offre${n>1?"s":""} en ligne`:"Voir la rubrique emploi"}</small></span>${f}</a>
   <a class="off-enc-l r" href="#/recruter"><span><b>Je recrute</b><small>Publier une offre</small>${OFF_REG.mention?`<small>${esc(OFF_REG.mention)}</small>`:""}</span>${f}</a></nav>`;
}
let OFF_F={v:"",c:"",q:""};
function vEmplois(){
  const ferme=!OFF_REG.ouvert&&!ACCESS();
  const vs=Object.keys(VILLES).filter(k=>OFFRES.some(o=>o.ville_id===k)),cs=CONTRATS.filter(k=>OFFRES.some(o=>o.contrat===k));
  if(OFF_F.v&&!vs.includes(OFF_F.v))OFF_F.v="";if(OFF_F.c&&!cs.includes(OFF_F.c))OFF_F.c="";
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › Offres d'emploi</div>
   <div class="page-h"><div><h1>Offres d'emploi</h1><p>Travaux, études, commerce, logistique, direction : tous les métiers du bâtiment et de ses fournisseurs.</p></div><a class="btn primary lg" href="#/recruter">Publier une offre d'emploi</a></div>
   ${ferme?`<div class="empty">🔒 Les offres d'emploi sont réservées aux inscrits.<br><a href="#/inscription" style="color:var(--accent);font-weight:600">Rejoindre la communauté</a></div>`
   :OFFRES.length?`<div class="off-filtres"><input id="ofQ" type="search" placeholder="Poste ou entreprise…" aria-label="Rechercher une offre" value="${esc(OFF_F.q)}" oninput="OFF_F.q=this.value;drawEmplois()">
     <select aria-label="Ville" onchange="OFF_F.v=this.value;drawEmplois()"><option value="">Toutes les villes</option>${vs.map(k=>`<option value="${k}" ${OFF_F.v===k?"selected":""}>${esc(vNom(k))}</option>`).join("")}</select>
     <select aria-label="Contrat" onchange="OFF_F.c=this.value;drawEmplois()"><option value="">Tous les contrats</option>${cs.map(k=>`<option ${OFF_F.c===k?"selected":""}>${esc(k)}</option>`).join("")}</select></div><div id="ofL"></div>`
   :`<div class="empty">Les premières offres arrivent bientôt.</div>`}
   <div style="margin:26px 0 40px">${offCta()}</div></div>`;
}
function drawEmplois(){
  const el=$("#ofL");if(!el)return;const q=norm(OFF_F.q);
  const L=OFFRES.filter(o=>(!OFF_F.v||o.ville_id===OFF_F.v||!o.ville_id)&&(!OFF_F.c||o.contrat===OFF_F.c)&&(!q||norm(o.poste+" "+o.entreprise).includes(q)));
  el.innerHTML=L.map(offCarte).join("")||'<div class="empty">Aucune offre ne correspond à votre recherche.</div>';
}
/* ---------- Postuler ----------
   Le candidat copie l'adresse de l'entreprise et envoie son CV depuis sa propre boîte mail, sans inscription.
   L'adresse n'est chargée qu'au clic (fonction contact_offre, fichier SQL 31), pour ne pas l'offrir aux robots. */
const OFF_CT={},OFF_VUES=new Set();
function offVue(id){if(OFF_VUES.has(id)||IS_ADMIN||!OFFRES.some(o=>o.id===id))return;OFF_VUES.add(id);sb.rpc("vue_offre",{oid:id}).then(()=>{},()=>{})}
const offPostuler=o=>`<button class="btn primary lg" style="width:100%" onclick="openPostuler(${o.id},this)">Copier l'adresse pour postuler</button><p class="off-ct">Envoyez votre CV directement à l'entreprise, sans inscription.</p>`;
async function offCopier(t){try{await navigator.clipboard.writeText(t);return true}catch(e){return false}}
async function openPostuler(id,b){
  const o=OFFRES.find(x=>x.id===id);if(!o)return;
  let mail=OFF_CT[id],copie=false;
  if(mail)copie=await offCopier(mail);
  else{
    if(b)b.disabled=true;
    const demande=sb.rpc("contact_offre",{oid:id}).then(({data,error})=>{if(error)throw error;return data});
    // Safari n'autorise la copie que si elle est lancée pendant le clic
    let presse=null;try{presse=navigator.clipboard.write([new ClipboardItem({"text/plain":demande.then(t=>new Blob([t],{type:"text/plain"}))})]).then(()=>true,()=>false)}catch(e){}
    try{mail=OFF_CT[id]=await demande}catch(e){
      console.error(e);if(b)b.disabled=false;const m=String(e&&e.message);
      return toast(/OFFRE_FERMEE/.test(m)?"Cette offre n'est plus en ligne.":/SANS_ACCORD/.test(m)?"L'adresse de l'entreprise sera bientôt disponible. Revenez un peu plus tard.":"Impossible d'afficher l'adresse. Réessayez dans un instant.");
    }
    if(b)b.disabled=false;
    copie=(presse&&await presse)||await offCopier(mail);
  }
  const su="Candidature : "+o.poste,tx=`Bonjour,\n\nJe vous adresse ma candidature au poste de ${o.poste}${o.ville_id?" à "+offVille(o):""}, dont j'ai vu l'annonce sur BTP Direct : ${offUrl(id)}\n\nVous trouverez mon CV en pièce jointe.\n\nCordialement,`;
  const q=`su=${encodeURIComponent(su)}&body=${encodeURIComponent(tx)}`,adr=encodeURIComponent(mail).replace(/%40/g,"@");
  openModal(`<h2>Envoyez votre CV</h2><p><b>${esc(o.poste)}</b> · ${esc(o.entreprise)}</p>
   <div class="off-adr"><b id="offAdr">${esc(mail)}</b><button class="btn off-bleu" id="offAdrB">${copie?"✓ Copiée":"Copier"}</button></div>
   <p>${copie?"L'adresse est copiée. ":""}Écrivez à cette adresse depuis votre boîte mail et <b>joignez votre CV</b>.</p>
   <div class="off-mails"><a class="btn" href="mailto:${esc(adr)}?subject=${esc(q.slice(3))}">Ouvrir ma messagerie</a><a class="btn" href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=${esc(encodeURIComponent(mail))}&amp;${esc(q)}" target="_blank" rel="noopener">Ouvrir Gmail</a></div>
   <p class="fine">Le mail s'ouvre déjà rédigé : il reste à ajouter votre CV et votre nom.</p>
   ${CFG.LINKEDIN_PAGE?`<div class="off-suivre"><span>Ne ratez pas les prochaines offres.</span><a href="${esc(CFG.LINKEDIN_PAGE)}" target="_blank" rel="noopener">Suivre BTP Direct sur LinkedIn</a></div>`:""}`);
  $("#offAdrB").onclick=async()=>{if(await offCopier(mail)){$("#offAdrB").textContent="✓ Copiée"}else{const g=getSelection();g.selectAllChildren($("#offAdr"));toast("Adresse sélectionnée : copiez-la")}};
}
/* Suite de la visite, sous l'offre : autres offres, page LinkedIn, plateforme */
function offSuite(o){
  const L=OFFRES.filter(x=>x.id!==o.id).sort((a,b)=>(b.ville_id===o.ville_id)-(a.ville_id===o.ville_id)).slice(0,3);
  return `${L.length?`<section class="off-autres"><div class="off-band-h"><h2>Autres offres d'emploi</h2><a class="btn" href="#/emplois">Toutes les offres (${OFFRES.length})</a></div><div class="off-grille">${L.map(offBoite).join("")}</div></section>`:""}
   <div class="off-plus"><div><h3>${ACCESS()?"Suivez BTP Direct sur LinkedIn":"BTP Direct, la communauté du BTP au Maroc"}</h3><p>${ACCESS()?"Les nouvelles offres y paraissent en premier.":"Suivez les projets en cours, les entreprises et les échanges entre professionnels."}</p></div>
    <div class="off-plus-b">${ACCESS()?"":'<a class="btn" href="#/">Découvrir la plateforme</a>'}${CFG.LINKEDIN_PAGE?`<a class="btn off-bleu" href="${esc(CFG.LINKEDIN_PAGE)}" target="_blank" rel="noopener">Suivre sur LinkedIn</a>`:""}</div></div>`;
}
function vEmploi(id){
  const o=OFFRES.find(x=>String(x.id)===String(id));
  if(!o)return `<div class="wrap"><div class="empty" style="margin:40px 0">${!OFF_REG.ouvert&&!ACCESS()?`🔒 Les offres d'emploi sont réservées aux inscrits.<br><a href="#/inscription" style="color:var(--accent);font-weight:600">Rejoindre la communauté</a>`:`Cette offre n'est plus en ligne.<br><a href="#/emplois" style="color:var(--accent);font-weight:600">Voir les autres offres</a>`}</div></div>`;
  const kv=[["Entreprise",o.entreprise],["Ville",offVille(o)],["Contrat",o.contrat],["Expérience",o.experience],["Nombre de postes",o.nb_postes>1?o.nb_postes:""],["Salaire",o.salaire],["Publiée le",dateFr(o.publie_le)],["En ligne jusqu'au",dateFr(o.expire_le)]].filter(x=>x[1]);
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › <a href="#/emplois">Offres d'emploi</a> › ${esc(o.poste)}</div>
   <div class="off-h">${offLogo(o,76)}<div><h1>${esc(o.poste)}</h1><p><b>${esc(o.entreprise)}</b> · ${esc(offVille(o))}</p><div class="off-tags">${offTags(o)}</div></div></div>
   <div class="form-wrap off-detail"><div class="panel"><h2>Le poste</h2><div class="off-txt">${esc(o.description)}</div></div>
   <aside><div class="side-box">${offPostuler(o)}<button class="btn" style="width:100%;margin-top:10px" onclick="partagerOffre(${o.id})">Partager l'offre</button></div>
    <div class="side-box"><h3>En résumé</h3>${kv.map(([k,v])=>`<div class="lockrow" style="gap:14px"><span class="muted">${k}</span><b style="text-align:right">${esc(v)}</b></div>`).join("")}</div>
    <div class="side-box"><h3>Restez prudent</h3><p style="margin:0">Un recruteur sérieux ne demande jamais d'argent à un candidat. Si cela arrive, prévenez-nous.</p></div></aside></div>${offSuite(o)}</div>`;
}
async function partagerOffre(id){
  const o=OFFRES.find(x=>x.id===id);if(!o)return;const url=offUrl(id);
  try{if(navigator.share){await navigator.share({title:o.poste+" · "+o.entreprise,url});return}await navigator.clipboard.writeText(url);toast("Lien copié")}catch(e){}
}

/* Formulaire : le même pour le recruteur et pour la correction par l'administrateur */
let OFF_LOGO=null;
const estMail=t=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(t||"").trim());
const offMailCv=o=>estMail(o.candidature)?o.candidature:o.contact_email||"";
const POSTES_EX=["Commercial matériaux de construction","Technico-commercial","Chef de produit","Directeur général","Directeur commercial","Responsable achats","Responsable marketing","Responsable logistique","Magasinier","Comptable","Assistant de direction","Ressources humaines","Conducteur de travaux","Chef de chantier","Ingénieur structure","Ingénieur méthodes","Métreur","Dessinateur projeteur","Architecte","Chef de projet","Responsable qualité","Électricien","Plombier","Topographe","Conducteur d'engins"];
function offChamps(o={}){
  const opt=(L,v)=>L.map(x=>`<option ${v===x?"selected":""}>${esc(x)}</option>`).join("");
  return `<div class="row"><div class="field" style="grid-column:1/-1"><label for="oPoste">Intitulé du poste <span class="req">*</span></label><input id="oPoste" list="oPostes" required minlength="3" maxlength="120" placeholder="Ex. : Commercial, chef de produit, conducteur de travaux…" value="${esc(o.poste||"")}"><datalist id="oPostes">${POSTES_EX.map(x=>`<option value="${esc(x)}">`).join("")}</datalist></div>
    <div class="field"><label for="oEnt">Entreprise <span class="req">*</span></label><input id="oEnt" required minlength="2" maxlength="120" autocomplete="organization" value="${esc(o.entreprise||"")}"></div>
    <div class="field"><label for="oVille">Ville <span class="req">*</span></label><select id="oVille" required>${o.id?"":'<option value="">Choisir…</option>'}${Object.entries(VILLES).map(([k,c])=>`<option value="${k}" ${o.ville_id===k?"selected":""}>${esc(c.n)}</option>`).join("")}<option value="*" ${o.id&&!o.ville_id?"selected":""}>Plusieurs villes</option></select></div>
    <div class="field"><label for="oCt">Contrat <span class="req">*</span></label><select id="oCt" required>${opt(CONTRATS,o.contrat)}</select></div>
    <div class="field"><label for="oExp">Expérience <span class="req">*</span></label><select id="oExp" required>${opt(EXPERIENCES,o.experience)}</select></div>
    <div class="field"><label for="oNb">Nombre de postes</label><input id="oNb" type="number" min="1" max="500" value="${+o.nb_postes||1}"></div>
    <div class="field"><label for="oSal">Salaire <span class="hint">(facultatif)</span></label><input id="oSal" maxlength="80" placeholder="Ex. : 12 000 à 15 000 DH net" value="${esc(o.salaire||"")}"></div></div>
    <div class="field"><label for="oDesc">Missions et profil recherché <span class="req">*</span></label><textarea id="oDesc" required minlength="30" maxlength="4000" style="min-height:170px" placeholder="Les missions, le profil, la formation, les avantages, la date de démarrage… N'écrivez pas d'e-mail ni de téléphone : les candidats utilisent le bouton « Postuler ».">${esc(o.description||"")}</textarea></div>
    <div class="field"><label for="oCand">E-mail qui reçoit les CV <span class="req">*</span> <span class="hint">(affiché aux candidats)</span></label><input id="oCand" type="email" required maxlength="200" autocapitalize="off" placeholder="recrutement@votre-societe.ma" value="${esc(offMailCv(o))}"><small class="off-aide">Utilisez de préférence une adresse réservée au recrutement : elle peut recevoir beaucoup de messages.</small></div>
    <label class="check"><input type="checkbox" id="oAcc" ${o.id?(o.accord_adresse?"checked":""):"required"}><span>${o.id?"Le recruteur accepte":"J'accepte"} que cette adresse soit affichée aux candidats sur la page de l'offre.</span></label>
    <div class="field"><span class="lab">Logo de l'entreprise <span class="hint">(facultatif, affiché sur le visuel)</span></span><div style="display:flex;gap:12px;align-items:center"><span id="oLogoP">${o.logo?offLogo(o):""}</span><label class="btn" style="cursor:pointer">Choisir un logo<input type="file" accept="image/*" hidden onchange="offChoixLogo(this)"></label></div></div>`;
}
async function offChoixLogo(inp){
  const f=inp.files[0];inp.value="";if(!f)return;
  try{
    const im=await fileImage(f),s=Math.min(1,320/Math.max(im.width,im.height)),cv=document.createElement("canvas");
    cv.width=Math.max(1,Math.round(im.width*s));cv.height=Math.max(1,Math.round(im.height*s));
    const x=cv.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,cv.width,cv.height);x.drawImage(im,0,0,cv.width,cv.height);
    let u="";for(const q of [.9,.75,.55,.35]){u=cv.toDataURL("image/jpeg",q);if(u.length<59000)break}
    if(u.length>=59000)throw new Error("taille");
    OFF_LOGO=u;$("#oLogoP").innerHTML=offLogo({logo:u,entreprise:""});offApercu();
  }catch(e){console.error(e);toast("Logo impossible à lire. Essayez une image JPEG ou PNG.")}
}
/* Lit le formulaire. Renvoie {err} si le contact des candidatures n'est pas utilisable. */
function offLire(){
  const g=id=>$(id).value.trim();
  const c=g("#oCand");if(!estMail(c))return {err:"Indiquez l'adresse e-mail qui doit recevoir les CV."};
  return {poste:g("#oPoste"),entreprise:g("#oEnt"),ville_id:$("#oVille").value==="*"?null:$("#oVille").value,contrat:$("#oCt").value,experience:$("#oExp").value,
    salaire:g("#oSal")||null,nb_postes:Math.max(1,parseInt($("#oNb").value,10)||1),description:g("#oDesc"),candidature:c,accord_adresse:$("#oAcc").checked,logo:OFF_LOGO};
}
function vRecruter(){
  OFF_LOGO=null;OFF_PHOTO=null;const m=MEMBRE||{};
  return `<div class="wrap"><div class="crumbs"><a href="#/">Accueil</a> › <a href="#/emplois">Offres d'emploi</a> › Publier une offre</div>
   <div class="page-h"><div><h1>Publier une offre d'emploi</h1><p>Votre offre sur la page LinkedIn BTP Direct, auprès d'une communauté connectée et qualifiée. Les CV arrivent dans votre boîte mail.</p></div>${offPrix()}</div>
   <div class="form-wrap off-form"><form class="form" id="offForm" onsubmit="envoyerOffre(event)" oninput="offApercu()" onchange="offApercu()"><div id="offErr"></div>
    <h2>1. Le poste</h2>${offChamps({entreprise:m.societe})}
    <div class="field"><span class="lab">Photo du visuel <span class="hint">(proposée selon le poste, vous pouvez en choisir une autre)</span></span><div id="offPhR"></div></div>
    <h2>2. Vos coordonnées</h2><p class="muted" style="font-size:13.5px;margin:0 0 12px">Visibles uniquement par l'équipe BTP Direct, pour vérifier l'offre et vous prévenir de sa publication.</p>
    <div class="row"><div class="field"><label for="oNom">Nom et prénom <span class="req">*</span></label><input id="oNom" required minlength="2" maxlength="120" autocomplete="name" value="${esc(m.nom||"")}"></div>
     <div class="field"><label for="oTel">Téléphone / WhatsApp <span class="req">*</span></label><input id="oTel" type="tel" required minlength="6" maxlength="50" autocomplete="tel" placeholder="06 12 34 56 78" value="${esc(m.telephone||"")}"></div>
     <div class="field" style="grid-column:1/-1"><label for="oMail">E-mail professionnel <span class="req">*</span></label><input id="oMail" type="email" required maxlength="200" autocomplete="email" value="${esc(m.email||"")}"></div></div>
    <div style="position:absolute;left:-9999px" aria-hidden="true"><label>Ne pas remplir<input id="oSite2" tabindex="-1" autocomplete="off"></label></div>
    <label class="check"><input type="checkbox" required>J'accepte que cette offre, le nom et le logo de l'entreprise soient publiés sur BTP Direct et sur sa page LinkedIn. L'offre est réelle et ne contient aucun critère discriminatoire.</label>
    <button class="btn primary lg" style="width:100%" id="offB">Envoyer mon offre</button>
    <p class="fine">Vos informations sont traitées selon notre <a href="confidentialite.html" style="color:var(--accent)">politique de confidentialité</a>.</p></form>
   <aside><div class="side-box off-vis"><h3>Votre offre sur LinkedIn</h3><p id="offVisT">Exemple : le visuel se met à jour pendant que vous remplissez le formulaire.</p><canvas id="offV" width="1080" height="1350" role="img" aria-label="Aperçu du visuel LinkedIn de votre offre"></canvas></div>
   <div class="side-box"><h3>Comment ça marche</h3><ol class="steps"><li><span class="n">1</span><div><b>Vous envoyez l'offre</b><span class="muted">Deux minutes, sans créer de compte.</span></div></li>
    <li><span class="n">2</span><div><b>L'équipe la vérifie</b><span class="muted">Nous vous contactons s'il manque une information.</span></div></li>
    <li><span class="n">3</span><div><b>Elle paraît sur notre page LinkedIn</b><span class="muted">Avec un visuel, un texte et le lien vers l'offre.</span></div></li>
    <li><span class="n">4</span><div><b>Vous recevez les CV</b><span class="muted">Directement dans votre boîte mail.</span></div></li></ol></div></aside></div></div>`;
}
/* Aperçu en direct : les champs vides gardent l'exemple */
const OFF_EX={poste:"Commercial matériaux",entreprise:"Votre entreprise",ville_id:"casablanca",contrat:"CDI",experience:"3 à 5 ans",nb_postes:1,salaire:null};
const OAP={logo:null,ent:null,src:null,bg:null,cle:null};
let OFF_PHOTO=null;
function offPhoto(k){OFF_PHOTO=k;offApercu()}
const offPolices=async()=>{try{await Promise.all(["800 60px Archivo","600 30px Inter","700 24px Inter"].map(f=>document.fonts.load(f)))}catch(e){}};
async function offApercuInit(){
  Object.assign(OAP,{ent:null,src:null,bg:null,cle:null});offApercu();
  const [lg]=await Promise.all([OAP.logo||imgFrom("logo.webp"),offPolices()]);OAP.logo=lg;offApercu();
}
function offApercu(){
  const cv=$("#offV");if(!cv||!$("#oPoste"))return;
  const g=id=>$(id).value.trim(),vi=$("#oVille").value,rempli=!!(g("#oPoste")&&g("#oEnt"));
  dessinOffre(cv,{poste:g("#oPoste")||OFF_EX.poste,entreprise:g("#oEnt")||OFF_EX.entreprise,ville_id:vi==="*"?null:vi||OFF_EX.ville_id,contrat:$("#oCt").value,experience:$("#oExp").value,
    nb_postes:Math.min(500,Math.max(1,parseInt($("#oNb").value,10)||1)),salaire:g("#oSal")||null},OAP);
  const o={poste:g("#oPoste")||OFF_EX.poste,photo:OFF_PHOTO},cle=photoCle(o);
  if(OAP.cle!==cle){OAP.cle=cle;$("#offPhR").innerHTML=photoChoix(cle,"offPhoto");photoOffre(o).then(im=>{if(OAP.cle===cle){OAP.bg=im;offApercu()}})}
  $("#offVisT").textContent=rempli?"Voici à quoi ressemblera votre offre sur la page BTP Direct.":"Exemple : le visuel se met à jour pendant que vous remplissez le formulaire.";
  if(OAP.src!==OFF_LOGO){const u=OAP.src=OFF_LOGO;imgFrom(u).then(im=>{if(OAP.src===u){OAP.ent=im;offApercu()}})}
}
async function envoyerOffre(e){
  e.preventDefault();const b=$("#offB"),err=t=>{$("#offErr").innerHTML=`<div class="err">${t}</div>`;$("#offErr").scrollIntoView({block:"center"})};
  const o=offLire();if(o.err)return err(o.err);
  o.photo=OFF_PHOTO;o.contact_nom=$("#oNom").value.trim();o.contact_tel=$("#oTel").value.trim();o.contact_email=$("#oMail").value.trim();
  b.disabled=true;b.textContent="Envoi en cours…";
  if(!$("#oSite2").value){
    const {error}=await sb.rpc("proposer_offre",{o});
    if(error){console.error(error);b.disabled=false;b.textContent="Envoyer mon offre";return err(/TROP_OFFRES/.test(error.message||"")?"Vous avez déjà plusieurs offres en attente de vérification. Réessayez un peu plus tard.":"L'envoi n'a pas abouti. Vérifiez les champs et réessayez dans un instant.")}
  }
  $("#offForm").outerHTML=`<div class="form success"><div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2 style="border:0;padding:0;margin:0;font-size:24px">Merci, votre offre est reçue !</h2><p>« ${esc(o.poste)} » est en cours de vérification. Nous vous prévenons dès sa publication sur la page LinkedIn BTP Direct.</p><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn" href="#/emplois">Voir les offres d'emploi</a><a class="btn primary" href="#/recruter" onclick="setTimeout(route,0)">Envoyer une autre offre</a></div></div>`;
  window.scrollTo({top:0,behavior:"smooth"});
  if(IS_ADMIN){await loadAdmin();updateNav()}
}

/* ---------- Modération des offres ---------- */
const nfr=n=>(+n||0).toLocaleString("fr-FR");
/* E-mail ou téléphone écrit dans une description */
const OFF_COORD=()=>/[^@\s:(<]+@[^@\s]+\.[a-z]{2,}|(\+212|\b0)[\s.-]?[5-8]([\s.-]?\d){8}/gi;
let OFF_VUE="attente";
const offExp=o=>o.etat==="publiee"&&new Date(o.expire_le)<=new Date();
const offWa=t=>{t=String(t||"").replace(/[^\d+]/g,"").replace(/^(\+|00)/,"").replace(/^0/,"212");return t.length>=9?t:""};
function vAdmOff(){
  if(!OFFRES_SQL)return `<div class="wrap">${admTabs("offres")}<div class="empty">Collez d'abord le fichier <b>29-offres-emploi.sql</b> dans Supabase, puis rechargez la page.</div></div>`;
  const L=ADM.off||[],G={attente:L.filter(o=>o.etat==="attente"),publiee:L.filter(o=>o.etat==="publiee"&&!offExp(o)),finie:L.filter(o=>offExp(o)||o.etat==="refusee")};
  const N={attente:"À vérifier",publiee:"En ligne",finie:"Expirées ou refusées"},list=G[OFF_VUE];
  return `<div class="wrap">${admTabs("offres")}
   <div class="toolbar"><div class="off-vues">${Object.keys(N).map(k=>`<button class="btn ${k===OFF_VUE?"off-bleu":""}" onclick="OFF_VUE='${k}';route()">${N[k]} (${G[k].length})</button>`).join("")}</div><a class="btn" href="#/recruter">Ajouter une offre</a></div>
   ${list.length?`<div class="queue">${list.map(offLigne).join("")}</div>`:`<div class="empty">${OFF_VUE==="attente"?"Aucune offre à vérifier. Les offres envoyées par les recruteurs arrivent ici.":"Aucune offre ici pour le moment."}</div>`}</div>`;
}
function offLigne(o){
  const wa=offWa(o.contact_tel),on=o.etat==="publiee"&&!offExp(o);
  const msg=on?`Bonjour ${o.contact_nom}, votre offre « ${o.poste} » est publiée sur BTP Direct : ${offUrl(o.id)}`:`Bonjour ${o.contact_nom}, merci pour votre offre « ${o.poste} » sur BTP Direct.`;
  return `<div class="q-item off-adm"><button class="off-mini" onclick="openPostOffre(${o.id})" title="Voir le visuel et le texte" aria-label="Voir le visuel et le texte"><canvas width="360" height="450" data-off="${o.id}"></canvas></button>
   <div style="min-width:0"><h3>${esc(o.poste)} ${o.etat==="refusee"?'<span class="badge b-ao">Refusée</span>':offExp(o)?'<span class="badge b-ao">Expirée</span>':""}</h3>
    <p><b>${esc(o.entreprise)}</b> · ${esc(offVille(o))} · ${esc(ago(o.created_at))}</p><div class="off-tags">${offTags(o)}${o.salaire?` <span class="tag">${esc(o.salaire)}</span>`:""}</div>
    <details><summary>Lire l'offre</summary><div class="off-txt" style="font-size:14px;margin-top:8px">${esc(o.description)}</div></details>
    <div class="kv"><b>Adresse pour les CV :</b> ${esc(offMailCv(o))}</div>
    ${o.etat==="attente"||o.vues===undefined?"":`<div class="off-stats"><span><b>${nfr(o.vues)}</b> vue${o.vues>1?"s":""} de l'offre</span><span><b>${nfr(o.copies)}</b> clic${o.copies>1?"s":""} pour postuler</span></div>`}
    ${o.accord_adresse===false?'<div class="kv" style="color:var(--ao)">⚠ Le recruteur n\'a pas encore accepté d\'afficher cette adresse : les candidats ne peuvent pas postuler. Demandez-lui, puis cochez son accord dans « Modifier ».</div>':""}
    ${OFF_COORD().test(o.description)?'<div class="kv" style="color:var(--ao)">⚠ Le texte contient un e-mail ou un téléphone : il est visible par tous sur le site. Il est retiré du texte LinkedIn, pour que les candidats passent par le site. Cliquez sur « Modifier » pour l\'enlever partout.</div>':""}
    <div class="kv"><b>Recruteur :</b> ${esc(o.contact_nom)} · ${wa?`<a href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" style="color:var(--accent)">${esc(o.contact_tel)} (WhatsApp)</a>`:esc(o.contact_tel)} · <a href="mailto:${esc(encodeURIComponent(o.contact_email).replace(/%40/g,"@"))}?subject=${encodeURIComponent("Votre offre d'emploi sur BTP Direct")}&body=${encodeURIComponent(msg)}" style="color:var(--accent)">${esc(o.contact_email)}</a></div>
    ${on?`<div class="kv">En ligne jusqu'au <b>${esc(dateFr(o.expire_le))}</b></div><label class="check" style="margin:8px 0 0"><input type="checkbox" ${o.linkedin_le?"checked":""} onchange="offMaj(${o.id},{linkedin_le:this.checked?new Date().toISOString():null},this.checked?'Notée comme publiée sur LinkedIn':'Case décochée')">Publiée sur la page LinkedIn${o.linkedin_le?" le "+esc(dateFr(o.linkedin_le)):""}</label>`:""}</div>
   <div class="acts">${on?`<button class="btn primary" onclick="openPostOffre(${o.id})">Préparer le post LinkedIn</button><a class="btn" href="#/emploi/${o.id}">Voir sur le site</a><button class="btn" onclick="editOffre(${o.id})">Modifier</button><button class="btn" onclick="offPublier(${o.id},this)">Prolonger de ${+OFF_REG.jours} jours</button><button class="btn" onclick="offMaj(${o.id},{etat:'attente'},'Offre retirée du site')">Retirer du site</button>`
    :`${o.etat==="attente"?`<button class="btn primary" onclick="openPostOffre(${o.id})">Voir le visuel et le texte</button>`:""}<button class="btn" onclick="offPublier(${o.id},this)">${o.etat==="attente"?"Valider l'offre":"Remettre en ligne"}</button><button class="btn" onclick="editOffre(${o.id})">Modifier</button>${o.etat==="refusee"?"":`<button class="btn" onclick="offMaj(${o.id},{etat:'refusee'},'Offre refusée')">Refuser</button>`}<button class="btn" onclick="offSuppr(${o.id},this)">Supprimer</button>`}</div></div>`;
}
async function offVignettes(){
  const [lg]=await Promise.all([OAP.logo||imgFrom("logo.webp"),offPolices()]);OAP.logo=lg;
  for(const cv of $$("canvas[data-off]")){const o=ADM.off.find(x=>x.id===+cv.dataset.off);if(o)dessinOffre(cv,o,{logo:lg,bg:await photoOffre(o),ent:await imgFrom(o.logo)})}
}
async function offRecharge(){await Promise.all([loadOffres(),loadAdmin()]);updateNav();if(/^#\/admin\/offres\/./.test(location.hash))history.replaceState(null,"","#/admin/offres");route()}
async function offMaj(id,v,ok){const {error}=await sb.from("offres_emploi").update(v).eq("id",id);if(error)return toast("Erreur : "+error.message);await offRecharge();toast(ok)}
async function offPublier(id,b){
  b.disabled=true;const neuf=(ADM.off.find(o=>o.id===id)||{}).etat!=="publiee";
  const {error}=await sb.rpc("publier_offre",{oid:id});if(error){b.disabled=false;return toast("Erreur : "+error.message)}
  OFF_VUE="publiee";await offRecharge();
  if(neuf){openPostOffre(id);toast("Offre validée : téléchargez l'image et copiez le texte")}else toast("Offre en ligne pour "+OFF_REG.jours+" jours");
}
async function offSuppr(id,b){
  if(b.dataset.ok!=="1"){b.dataset.ok="1";b.textContent="Confirmer la suppression";setTimeout(()=>{b.dataset.ok="";b.textContent="Supprimer"},4000);return}
  const {error}=await sb.from("offres_emploi").delete().eq("id",id);if(error)return toast("Erreur : "+error.message);await offRecharge();toast("Offre supprimée");
}
function editOffre(id){
  const o=ADM.off.find(x=>x.id===id);if(!o)return;OFF_LOGO=o.logo;
  openModal(`<h2>Modifier l'offre</h2><form onsubmit="saveOffre(event,${id})"><div id="offErr"></div>${offChamps(o)}<button class="btn primary lg" style="width:100%">Enregistrer</button></form>`);
}
async function saveOffre(e,id){
  e.preventDefault();const o=offLire();
  const {error}=o.err?{error:{message:o.err}}:await sb.from("offres_emploi").update(o).eq("id",id);
  if(error){$("#offErr").innerHTML=`<div class="err">${esc(error.message)}</div>`;$("#offErr").scrollIntoView({block:"center"});return}
  await offRecharge();toast("Offre enregistrée");
}

/* ---------- Visuel et texte pour la page LinkedIn ---------- */
const VOF={id:null,bg:null,logo:null,ent:null};
function offTexte(o){
  const v=offVille(o),tag=s=>"#"+slugify(s).split("-").map(w=>w[0].toUpperCase()+w.slice(1)).join("");
  let d=String(o.description).replace(OFF_COORD(),"[voir le lien]").replace(/\s*\n\s*\n\s*/g,"\n").trim();if(d.length>700)d=d.slice(0,700).replace(/\s+\S*$/,"")+"…";
  return `📢 ${o.entreprise} recrute : ${o.poste}\n\n👉 Postulez ici : ${offUrl(o.id)}\n\n📍 ${v}\n📄 ${o.contrat}\n🎯 Expérience : ${o.experience}${o.nb_postes>1?`\n👥 ${o.nb_postes} postes à pourvoir`:""}${o.salaire?`\n💰 ${o.salaire}`:""}\n\n${d}\n\n📩 L'adresse pour envoyer votre CV est sur la page de l'offre : ${offUrl(o.id)}\n\nVous connaissez la bonne personne ? Identifiez-la en commentaire.\n\n#Emploi #Recrutement #BTP #Construction #Maroc${o.ville_id?" "+tag(v):""} #BTPDirect`;
}
async function openPostOffre(id){
  const o=(ADM.off||[]).find(x=>x.id===id);if(!o||!IS_ADMIN)return;
  Object.assign(VOF,{id,bg:null,logo:null,ent:null});
  const on=o.etat==="publiee"&&!offExp(o),non=on?"":"disabled style=\"cursor:not-allowed\"";
  openModal(`<h2>Post LinkedIn de l'offre</h2><p>L'image et le texte sont prêts pour la page BTP Direct.</p>
   ${on?"":`<div class="off-val"><p>Vérifiez l'offre, puis validez-la : elle s'affiche sur le site et le lien du post fonctionne.</p><button class="btn primary lg" style="width:100%" onclick="offPublier(${id},this)">Valider l'offre</button></div>`}
   <canvas id="offC" width="1080" height="1350" style="width:100%;max-width:340px;display:block;margin:0 auto 12px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.18)"></canvas>
   <div class="field"><span class="lab">Photo du visuel</span><div id="offPhA">${photoChoix(photoCle(o),"offPhotoAdm")}</div></div>
   <div style="margin-bottom:16px"><label class="btn" style="cursor:pointer">Utiliser une autre photo<input type="file" accept="image/*" hidden onchange="offFond(this)"></label></div>
   <div class="field"><label for="offTxt">Texte du post <span class="hint">(modifiable)</span></label><textarea id="offTxt" maxlength="2900" style="min-height:220px;font-size:14px">${esc(offTexte(o))}</textarea></div>
   <div style="display:grid;gap:8px"><button class="btn lg off-bleu" ${non} onclick="offTele()">1. Télécharger l'image</button><button class="btn lg off-bleu" ${non} onclick="offCopie()">2. Copier le texte</button>
    <a class="btn lg" style="background:#0a66c2;border-color:#0a66c2;color:#fff" href="${esc(CFG.LINKEDIN_PAGE||"https://www.linkedin.com/")}" target="_blank" rel="noopener">3. Ouvrir la page LinkedIn</a></div>
   <p class="fine">Sur LinkedIn : « Créer un post », ajoutez l'image, collez le texte et publiez. Cochez ensuite « Publiée sur la page LinkedIn » dans la liste.</p>`);
  await offPolices();
  const [lg,en,bg]=await Promise.all([imgFrom("logo.webp"),imgFrom(o.logo),photoOffre(o)]);
  if(VOF.id!==id)return;VOF.logo=lg;VOF.ent=en;VOF.bg=VOF.bg||bg;drawOffre();
}
async function offPhotoAdm(k){
  const o=ADM.off.find(x=>x.id===VOF.id);if(!o)return;o.photo=k;$("#offPhA").innerHTML=photoChoix(k,"offPhotoAdm");
  const im=await photoOffre(o);if(VOF.id!==o.id)return;VOF.bg=im;drawOffre();
  const mini=$(`canvas[data-off="${o.id}"]`);if(mini)dessinOffre(mini,o,VOF);
  const {error}=await sb.from("offres_emploi").update({photo:k}).eq("id",o.id);if(error)toast("Photo non enregistrée : "+error.message);
}
async function offFond(inp){const f=inp.files[0];inp.value="";if(!f)return;const im=await imgFrom(f);if(!im)return toast("Photo impossible à charger. Choisissez-en une autre.");VOF.bg=im;drawOffre()}
function drawOffre(){const o=(ADM.off||[]).find(x=>x.id===VOF.id);if(o)dessinOffre($("#offC"),o,VOF)}
/* Banque de photos par famille de métiers (dossier photos-emploi, sources dans SOURCES.txt). Le site en propose une
   selon le poste ; le recruteur peut en choisir une autre, dans la même famille ou une autre. */
const PHOTO_FAMILLES={
  "Chantier":{"equipe":"Équipe sur chantier","gros-oeuvre":"Gros œuvre","ferraillage":"Ferraillage","immeuble":"Immeuble en construction","grues":"Grues","grand-chantier":"Grand chantier","engins":"Engins","route":"Travaux publics"},
  "Technique et études":{"plans":"Plans","etudes":"Bureau d'études","technique":"Installations techniques","reseau":"Réseau électrique"},
  "Artisans":{"outils":"Outillage","plomberie":"Plomberie","metal":"Métal et soudure","bois":"Menuiserie","peinture":"Peinture","renovation":"Rénovation","paysage":"Paysage"},
  "Commercial":{"commercial":"Accord commercial","reunion":"Rendez-vous","showroom":"Showroom","marketing":"Marketing"},
  "Managérial":{"direction":"Direction","siege":"Salle de réunion","tours":"Siège","bureaux":"Bureaux"},
  "Administratif":{"administratif":"Administratif","bureau":"Bureau","gestion":"Gestion"},
  "Logistique":{"entrepot":"Entrepôt","transport":"Transport"}};
const PHOTOS_EMPLOI=Object.assign({},...Object.values(PHOTO_FAMILLES));
const photoFamille=k=>Object.keys(PHOTO_FAMILLES).find(f=>PHOTO_FAMILLES[f][k]);
const PHOTO_METIERS=[[/directeur general|directrice generale|\bdg\b|\bpdg\b|gerant|directeur (commercial|financier|administratif|marketing|des ventes|d.agence|de filiale|regional)|country manager/,["direction","siege","bureaux"]],
  [/chef(fe)? de produits?|product manager|category|showroom|decorat|conseiller/,["showroom","marketing"]],[/marketing|communication|digital|community/,["marketing"]],
  [/commercial|vente|vendeu|delegue|business develop|key account|grands comptes|prescripteur|prescription/,["commercial","reunion"]],
  [/logisti|magasin|entrepot|depot|stock|approvision|supply|cariste/,["entrepot"]],[/livreur|poids lourd|transport|chauffeur(?!.*engin)/,["transport"]],
  [/comptab|financ|\brh\b|ressources humaines|recrut|assistant|secretaire|achat|acheteur|juri|administrati|gestionnaire|controleur de gestion/,["administratif","bureau","gestion"]],
  [/electri|courant/,["reseau","outils"]],[/plomb|sanitaire/,["plomberie"]],[/cvc|climat|fluide|hvac|froid|maintenance|genie climatique/,["technique"]],[/soud|metal|charpent|serrur|chaudron|ferronn/,["metal"]],
  [/peint/,["peinture"]],[/menuis|bois|ebenist|agenc/,["bois"]],[/paysag|espaces? verts|jardin/,["paysage"]],[/renov|rehabilit|platr|carrel|second oeuvre|finition/,["renovation"]],
  [/engin|pelle|grutier|chauffeur|conducteur de (camion|pelle|niveleuse)|mecanicien/,["engins"]],[/route|voirie|vrd|terrass|travaux publics|assainissement|topograph|geometre|ouvrages? d.art/,["route"]],
  [/architect/,["tours","plans"]],[/dessin|projeteur|bim|revit|autocad|metre|economiste|etude|structure|methode|calcul/,["plans","etudes"]],
  [/ferraill|coffr|macon|beton|ouvrier|manoeuvre/,["ferraillage","gros-oeuvre"]],[/directeur|chef de projet|\bopc\b|pilote|promot|qualite|qhse|hse|securite/,["grand-chantier","grues","equipe"]]];
const PHOTO_DEFAUT=["equipe","gros-oeuvre","immeuble","grues","grand-chantier"];
function photoAuto(poste){
  const t=norm(String(poste||"").replace(/œ/gi,"oe")),L=(PHOTO_METIERS.find(x=>x[0].test(t))||[0,PHOTO_DEFAUT])[1];
  let n=0;for(const c of t)n=(n*31+c.charCodeAt(0))%9973;return L[n%L.length];
}
const photoCle=o=>PHOTOS_EMPLOI[o.photo]?o.photo:photoAuto(o.poste);
const PHOTO_IM={};
const photoOffre=o=>{const k=photoCle(o);return PHOTO_IM[k]||(PHOTO_IM[k]=imgFrom("photos-emploi/"+k+".jpg"))};
/* Choix de la photo : la famille d'abord, puis les photos de cette famille */
const photoChoix=(cle,fn)=>{const F=photoFamille(cle);return `<div class="off-fam">${Object.keys(PHOTO_FAMILLES).map(f=>`<button type="button" aria-pressed="${f===F}" onclick="${fn}('${Object.keys(PHOTO_FAMILLES[f])[0]}')">${f}</button>`).join("")}</div>
  <div class="off-photos">${Object.entries(PHOTO_FAMILLES[F]).map(([k,l])=>`<button type="button" data-k="${k}" aria-pressed="${k===cle}" title="${esc(l)}" onclick="${fn}('${k}')"><img src="photos-emploi/mini-${k}.jpg" alt="${esc(l)}"></button>`).join("")}</div>`};

/* Visuel d'une offre. im : logo (BTP Direct), ent (logo de l'entreprise, facultatif), bg (photo) */
function outilsOffre(cv){
  const x=cv.getContext("2d"),W=1080;x.setTransform(cv.width/W,0,0,cv.width/W,0,0);x.clearRect(0,0,W,1350);x.textBaseline="alphabetic";x.textAlign="left";
  const F=(w,s,f)=>x.font=`${w} ${s}px ${f==="d"?'Archivo, "Arial Narrow", Arial':'Inter, Arial'}, sans-serif`;
  const rr=(X,Y,w,h,r)=>{x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()};
  const fit=(t,max)=>{t=String(t||"");if(x.measureText(t).width<=max)return t;while(t.length>1&&x.measureText(t+"…").width>max)t=t.slice(0,-1);return t.trim()+"…"};
  const T=(t,X,Y,c,max)=>{x.fillStyle=c;x.fillText(max?fit(t,max):t,X,Y)};
  // titre dont la taille s'adapte : renvoie les lignes et la taille
  const titre=(t,max,s0,s1,n)=>{let s=s0,L;for(;;s-=4){F(800,s,"d");L=[];let c="";String(t).split(/\s+/).forEach(w=>{const m=c?c+" "+w:w;if(x.measureText(m).width>max&&c){L.push(c);c=w}else c=m});if(c)L.push(c);if((L.length<=n&&L.every(l=>x.measureText(l).width<=max))||s<=s1)break}
    if(L.length>n){L.length=n;L[n-1]+=" …"}return {s,L:L.map(l=>fit(l,max))}};
  const logo=(im,X,Y,d)=>{if(!im)return;x.save();x.beginPath();x.arc(X+d/2,Y+d/2,d/2,0,7);x.fillStyle="#fff";x.fill();x.clip();x.drawImage(im,X,Y,d,d);x.restore()};
  const image=(im,X,Y,w,h)=>{const s=Math.min(w/im.width,h/im.height);x.drawImage(im,X,Y+(h-im.height*s)/2,im.width*s,im.height*s);return im.width*s};
  return {x,W,F,rr,fit,T,titre,logo,image};
}
const infosOffre=o=>[["Lieu",offVille(o)],["Contrat",o.contrat],["Expérience",o.experience],o.salaire?["Salaire",o.salaire]:["Postes",String(o.nb_postes)]];
function dessinOffre(cv,o,im){
  if(!cv)return;im=im||{};
  const {x,W,F,T,titre,logo,image,rr,fit}=outilsOffre(cv),N="#0e3468",R="#e30a23",G="#66727f";
  x.fillStyle="#fff";x.fillRect(0,0,W,1350);
  const H=620;if(im.bg){const b=im.bg,s=Math.max(W/b.width,H/b.height);x.save();x.beginPath();x.rect(0,0,W,H);x.clip();x.drawImage(b,(W-b.width*s)/2,(H-b.height*s)/2,b.width*s,b.height*s);x.restore()}else{x.fillStyle=N;x.fillRect(0,0,W,H)}
  logo(im.logo,60,56,140);F(700,42);const tw=x.measureText("On recrute").width+56;rr(1020-tw,56,tw,76,12);x.fillStyle=R;x.fill();T("On recrute",1048-tw,109,"#fff");
  // carte de l'entreprise, à cheval sur la photo : son logo, ou son nom s'il n'y a pas de logo
  const carte=w=>{x.save();x.shadowColor="rgba(14,30,60,.22)";x.shadowBlur=30;x.shadowOffsetY=8;rr(60,H-100,w,178,18);x.fillStyle="#fff";x.fill();x.restore()};
  if(im.ent){const s=Math.min(300/im.ent.width,130/im.ent.height),w=im.ent.width*s+56;carte(w);image(im.ent,88,H-76,300,130)}
  else{const e=titre(o.entreprise,560,52,36,2);F(800,e.s,"d");const w=Math.max(...e.L.map(l=>x.measureText(l).width));carte(w+72);e.L.forEach((l,i)=>T(l,96,H-11+e.s*.36+(i-(e.L.length-1)/2)*e.s*1.1,N))}
  const t=titre(o.poste,960,72,46,3);let y=H+136;F(600,32);T(o.entreprise+" recrute",60,y,G,960);y+=16;F(800,t.s,"d");t.L.forEach(l=>{y+=t.s*1.08;T(l,60,y,N)});
  const I=infosOffre(o),b=Math.max(y+76,1040);I.forEach(([l,v],i)=>{const X=60+(i%2)*490,yy=b+Math.floor(i/2)*88;F(500,24);T(l,X,yy,G);F(700,32);T(v,X,yy+40,"#15202b",460)});
  x.fillStyle=N;x.fillRect(0,1246,W,104);F(700,30);T("Postulez avec le lien du post",60,1309,"#fff");F(500,28);x.textAlign="right";T("Suivez BTP Direct",1020,1309,"#cfdaee");x.textAlign="left";
}
function offTele(){
  const cv=$("#offC"),o=(ADM.off||[]).find(x=>x.id===VOF.id);if(!cv||!o)return;
  cv.toBlob(b=>{if(!b)return toast("Téléchargement impossible sur cet appareil.");const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=`offre-${slugify(o.poste.replace(/œ/gi,"oe"))}.png`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Image téléchargée")},"image/png");
}
async function offCopie(){const t=$("#offTxt");try{await navigator.clipboard.writeText(t.value);toast("Texte copié")}catch(e){t.focus();t.select();toast("Sélectionné : copiez avec Ctrl + C")}}
/* Réglages */
async function setOffReg(v,ok){const {error}=await sb.from("reglages").update(v).eq("id",1);if(error)return toast(/offres_/.test(error.message)?"Collez d'abord le fichier 29-offres-emploi.sql dans Supabase.":"Erreur : "+error.message);await loadOffres();route();toast(ok)}

/* ---------- Démarrage ---------- */
(async function init(){
  $("#yr").textContent=new Date().getFullYear();
  if(CFG.LINKEDIN_PAGE)$("#ftLiPage").href=CFG.LINKEDIN_PAGE;
  const wa=waLink("Bonjour BTP Direct, je vous signale un chantier :");
  if(wa){$("#ftWa").href=wa;$("#ftWa").target="_blank"}
  if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY){$("#app").innerHTML=vSetup("Renseignez l'adresse et la clé Supabase dans le fichier <b>config.js</b>.");return}
  if(!window.supabase){$("#app").innerHTML=vSetup("Impossible de charger Supabase. Vérifiez votre connexion internet puis rechargez la page.");return}
  sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY);
  sb.auth.onAuthStateChange((ev,session)=>{saveLiToken(session);
    SESSION=session;
    if(ev==="PASSWORD_RECOVERY"){setTimeout(()=>{location.hash="#/";newPasswordModal()},300)}
  });
  try{
    const {data}=await sb.auth.getSession();SESSION=data.session;saveLiToken(SESSION);
    await checkAdmin();await refresh();
  }catch(e){console.error(e);$("#app").innerHTML=vSetup("Connexion à la base impossible : "+esc(e.message||e)+". Vérifiez que le script d'installation a bien été lancé dans Supabase.");return}
  READY=true;
  const PUB_Q=new URLSearchParams(location.search).get("publier"),visQ=new URLSearchParams(location.search).get("visuel"),liErr=/error_description=([^&]+)/.exec(location.hash);
  if(visQ){history.replaceState(null,"",location.pathname+"#/chantier/"+(+visQ||""));route();if(liErr)toast("LinkedIn n'a pas pu être connecté : "+decodeURIComponent(liErr[1].replace(/\+/g," ")));else{const pub=PUB_Q;setTimeout(async()=>{await openVisuel(+visQ);if(pub){let t=null;try{t=sessionStorage.getItem("btp_li_txt");sessionStorage.removeItem("btp_li_txt")}catch(e){}setTimeout(()=>openPublier(+visQ,t),900)}},300)}return}
  if(/access_token|type=recovery/.test(location.hash))history.replaceState(null,"",location.pathname+(IS_ADMIN?"#/admin":"#/"));
  route();
})();
