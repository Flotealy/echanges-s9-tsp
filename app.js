/* Échanges S9 — Télécom SudParis. Application statique, sans dépendance hormis Leaflet pour la carte. */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const FLAGS = {
  'Allemagne': 'DE', 'Australie': 'AU', 'Autriche': 'AT', 'Brésil': 'BR', 'Canada': 'CA', 'Colombie': 'CO', 'Corée du Sud': 'KR',
  'Espagne': 'ES', 'États-Unis': 'US', 'Finlande': 'FI', 'Guatemala': 'GT', 'Indonésie': 'ID', 'Irlande': 'IE', 'Italie': 'IT',
  'Japon': 'JP', 'Pays-Bas': 'NL', 'Pologne': 'PL', 'République Tchèque': 'CZ', 'Roumanie': 'RO', 'Royaume-Uni': 'GB',
  'Slovaquie': 'SK', 'Slovénie': 'SI', 'Suède': 'SE', 'Taïwan': 'TW', 'Thaïlande': 'TH', 'Tunisie': 'TN', 'Turquie': 'TR',
  'Croatie': 'HR', 'Lituanie': 'LT', 'Hong Kong': 'HK', 'Viet Nam': 'VN', 'Mexique': 'MX', 'Philippines': 'PH', 'Grèce': 'GR',
};
const LANGS = ['Anglais', 'Espagnol', 'Français', 'Portugais', 'Non précisé'];
const DOMDESC = {
  ia: 'Apprentissage automatique, data science, IA, big data',
  reseaux: 'Réseaux, télécoms, sans fil, protocoles',
  cyber: 'Sécurité informatique, cryptographie',
  logiciel: 'Génie logiciel, informatique, systèmes, cloud, web',
  embarque: 'Électronique, systèmes embarqués, IoT, robotique',
  signal: 'Traitement du signal, image, vision, multimédia',
  maths: 'Mathématiques appliquées, optimisation, finance',
  management: 'Management, gestion de projet, entrepreneuriat',
  energie: 'Énergie, environnement, développement durable',
  sante: 'Santé, biomédical, biotechnologies',
};

let DATA, DEST, DOMS, DOMLAB, RET = [];
const S = { q: '', dem: new Set(), doms: new Set(), conts: new Set(), langs: new Set(), withRet: false, hideUnsure: false, sort: 'pertinence', sel: null, tab: 'apercu' };
const R = { q: '', sems: new Set(), detailed: true, from: 2010 };
let cmpSort = { k: 'nom', dir: 1 };

/* ------------------------------------------------------------------ petits outils */
const tipA = html => ` data-tip="${esc(html)}"`;
const dc = id => `style="--dc:var(--d-${id})"`;
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const daysTo = dt => Math.round((dt - TODAY) / 864e5);
const rel = dt => { if (!dt) return ''; const n = daysTo(dt); return n === 0 ? "aujourd'hui" : n > 0 ? `dans ${n} jour${n > 1 ? 's' : ''}` : `il y a ${-n} jour${n < -1 ? 's' : ''}`; };
const flag = p => FLAGS[p] ? `<span class="cc" data-act="pays:${esc(p)}"${tipA(`<b>${esc(p)}</b><span class="tl2">Clic : chercher les écoles de ce pays</span>`)}>${FLAGS[p]}</span>` : '';

function langCats(d) {
  const src = norm(d.langue || '');
  const out = new Set();
  if (/anglais|english|\ben\b/.test(src)) out.add('Anglais');
  if (/espagnol|\bes\b/.test(src)) out.add('Espagnol');
  if (/francais/.test(src)) out.add('Français');
  if (/portugais/.test(src)) out.add('Portugais');
  if (!out.size) {
    const c = {};
    d.retours.forEach(r => (r.langue_travail || []).forEach(l => { const n = norm(l); if (/anglais/.test(n)) c.Anglais = 1; if (/espagnol/.test(n)) c.Espagnol = 1; if (/francais/.test(n)) c['Français'] = 1; }));
    Object.keys(c).forEach(k => out.add(k));
  }
  if (!out.size) out.add('Non précisé');
  return [...out];
}
function recoPct(d) {
  const r = d.recommandation || {}; const tot = Object.values(r).reduce((a, b) => a + b, 0);
  return tot ? Math.round(100 * (r['oui'] || 0) / tot) : null;
}
function domScore(d, ids) { return d.domaines.filter(x => ids.has(x.id)).reduce((a, x) => a + x.score, 0); }
function parseFR(s) { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; }
function fmtFR(dt) { return dt ? dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '—'; }
function s9Label(d) {
  if (d.statuts_portail.length) return d.statuts_portail.map(s => s.replace('Départ possible au ', '').replace("(à l'automne)", '(automne)')).join(' · ');
  return d.presentation_dri || '—';
}
function domTag(d, x) {
  const on = S.doms.has(x.id);
  const pr = x.preuves.slice(0, 3).map(p => `• ${esc(p)}`).join('<br>');
  return `<span class="tag dom ${on ? 'on' : ''}" ${dc(x.id)} data-act="dom:${x.id}"${tipA(`<b>${esc(DOMLAB[x.id])}</b> · score ${x.score}<br>${pr}<span class="tl2">Clic : ${on ? 'retirer ce filtre' : 'filtrer sur ce domaine'}</span>`)}>${esc(DOMLAB[x.id])}</span>`;
}
function recoTip(d) {
  const r = d.recommandation || {}; const parts = Object.entries(r).map(([k, v]) => `${esc(k)} : ${v}`).join(' · ');
  return `<b>${d.nb_retours} rapport${d.nb_retours > 1 ? 's' : ''}</b>, dont ${d.nb_retours_detailles} résumé${d.nb_retours_detailles > 1 ? 's' : ''}${parts ? `<br>Recommandent l'école : ${parts}` : ''}${d.dernier_retour ? `<br>Dernier retour : ${esc(d.dernier_retour)}` : ''}<span class="tl2">Clic : lire les retours</span>`;
}

function demande(d) {
  const r = DATA.meta.presentation_s9?.reperes; if (!r) return null;
  const k = r.tres_demandes.indexOf(d.pays);
  if (k >= 0) return { id: 'tres', label: `très demandé (n°${k + 1})`, tip: `<b>${esc(d.pays)}</b> : destination n°${k + 1} parmi les plus demandées au S9 l'an dernier.<br>Bon vœu 1 de motivation ; prévoir des vœux 2 à 4 plus accessibles.<span class="tl2">${esc(DATA.meta.presentation_s9.source)}, p. 22</span>` };
  if (r.places_restantes.includes(d.pays)) return { id: 'restantes', label: 'places restantes', tip: `<b>${esc(d.pays)}</b> : il restait des places l'an dernier.<br>Bon candidat pour le vœu 4 (choix ouvert).<span class="tl2">${esc(DATA.meta.presentation_s9.source)}, p. 22</span>` };
  return null;
}
const demTag = d => { const x = demande(d); return x ? `<span class="tag ${x.id === 'tres' ? 'warn' : 'ok'}" data-act="dem:${x.id}"${tipA(x.tip + '<span class="tl2">Clic : filtrer</span>')}>${x.id === 'tres' ? '▲' : '▽'} ${x.label}</span>` : ''; };

/* ------------------------------------------------------------------ filtres partagés */
function filtered() {
  const q = norm(S.q).trim();
  let L = DEST.filter(d => {
    if (S.conts.size && !S.conts.has(d.continent)) return false;
    if (S.dem.size && !S.dem.has(demande(d)?.id)) return false;
    if (S.langs.size && !d._langs.some(l => S.langs.has(l))) return false;
    if (S.withRet && !d.nb_retours_detailles) return false;
    if (S.hideUnsure && d.alerte) return false;
    if (S.doms.size && !domScore(d, S.doms)) return false;
    if (q && !d._txt.includes(q)) return false;
    return true;
  });
  const by = {
    pertinence: (a, b) => (S.doms.size ? domScore(b, S.doms) - domScore(a, S.doms) : 0) || b.nb_retours_detailles - a.nb_retours_detailles || a.nom.localeCompare(b.nom),
    retours: (a, b) => b.nb_retours - a.nb_retours,
    nom: (a, b) => a.nom.localeCompare(b.nom),
    pays: (a, b) => a.pays.localeCompare(b.pays) || a.nom.localeCompare(b.nom),
    nomination: (a, b) => (parseFR(a.dates_2027?.nomination) || 9e15) - (parseFR(b.dates_2027?.nomination) || 9e15),
    reco: (a, b) => (recoPct(b) ?? -1) - (recoPct(a) ?? -1),
  };
  return L.sort(by[S.sort] || by.pertinence);
}

function filterPanel(view) {
  const count = fn => DEST.filter(fn).length;
  const chip = (group, val, label, n, tip, sw) => `<button class="chip ${S[group].has(val) ? 'on' : ''}" data-g="${group}" data-v="${esc(val)}"${sw ? ' ' + dc(val) : ''}${tipA(`<b>${esc(label)}</b> · ${n} destination${n > 1 ? 's' : ''}${tip ? '<br>' + esc(tip) : ''}<span class="tl2">Clic : ${S[group].has(val) ? 'retirer' : 'ajouter'} ce filtre</span>`)}>${sw ? '<i></i>' : ''}${esc(label)}<small>${n}</small></button>`;
  const active = S.q || S.dem.size || S.doms.size || S.conts.size || S.langs.size || S.withRet || S.hideUnsure;
  const conts = [...new Set(DEST.map(d => d.continent))].sort();
  return `
    <div><input class="search" type="search" placeholder="École, pays, ville, cours…" value="${esc(S.q)}" data-in="q"></div>
    <div><h4>Domaine${active ? `<button class="reset" data-reset="1"${tipA('Retirer tous les filtres')}>Tout effacer</button>` : ''}</h4><div class="chips">${DOMS.map(x => chip('doms', x.id, x.label, count(d => d.domaines.some(y => y.id === x.id)), DOMDESC[x.id], true)).join('')}</div></div>
    <div><h4>Demande l'an dernier</h4><div class="chips">${chip('dem', 'tres', 'Très demandé', count(d => demande(d)?.id === 'tres'), 'Pays parmi les 6 destinations les plus demandées au S9 (présentation DRI du 16/11/2026)')}${chip('dem', 'restantes', 'Places restantes', count(d => demande(d)?.id === 'restantes'), 'Pays où il restait des places l\'an dernier : bon vœu 4')}</div></div>
    <div><h4>Continent</h4><div class="chips">${conts.map(c => chip('conts', c, c, count(d => d.continent === c))).join('')}</div></div>
    <div><h4>Langue des cours</h4><div class="chips">${LANGS.filter(l => count(d => d._langs.includes(l))).map(l => chip('langs', l, l, count(d => d._langs.includes(l)), l === 'Non précisé' ? 'Langue non indiquée par la DRI ni dans les retours' : '')).join('')}</div></div>
    <div>
      <label class="toggle"${tipA("Garder seulement les écoles dont au moins un rapport d'ancien élève a été lu et résumé")}><input type="checkbox" data-t="withRet" ${S.withRet ? 'checked' : ''}> Avec retours d'élèves détaillés</label>
      <label class="toggle"${tipA('Masquer les accords dont l\'année 2027/2028 ne figure pas sur Mobility Online')}><input type="checkbox" data-t="hideUnsure" ${S.hideUnsure ? 'checked' : ''}> Masquer les accords non valides en 2027/28</label>
    </div>
    <div class="foot">${view === 'explorer' ? '' : '<a href="#/explorer">Ouvrir la liste détaillée →</a><br>'}Les accords évoluent chaque année : vérifiez sur <a href="${DATA.meta.liens.portail}" target="_blank" rel="noopener">Mobility Online</a>.</div>`;
}
function bindFilters(el) {
  el.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    const set = S[b.dataset.g]; set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v);
    refresh();
  });
  el.addEventListener('input', e => { if (e.target.dataset.in) { S.q = e.target.value; refresh(true); } });
  el.addEventListener('change', e => { if (e.target.dataset.t) { S[e.target.dataset.t] = e.target.checked; refresh(); } });
}
function resetFilters() { S.q = ''; ['dem', 'doms', 'conts', 'langs'].forEach(k => S[k].clear()); S.withRet = S.hideUnsure = false; refresh(); toast('Filtres effacés'); }
function renderFilters(keepFocus) {
  ['explorer', 'domaines', 'carte', 'comparer'].forEach(v => {
    const el = $('#f-' + v);
    if (keepFocus && el.contains(document.activeElement)) {  // ne pas recréer le champ en cours de saisie
      const tmp = document.createElement('div'); tmp.innerHTML = filterPanel(v);
      $$('.chips', el).forEach((c, i) => { c.innerHTML = $$('.chips', tmp)[i].innerHTML; });
      return;
    }
    el.innerHTML = filterPanel(v);
  });
}

/* ------------------------------------------------------------------ Explorer */
function card(d) {
  const reco = recoPct(d), dt = d.dates_2027, n = parseFR(dt?.nomination);
  const last = d.retours.find(r => r.detaille && r.resume);
  const tip = `<b>${esc(d.nom)}</b><br>S9 : ${esc(s9Label(d))}${n ? `<br>Nomination TSP : ${esc(dt.nomination)} (${rel(n)})` : ''}${last ? `<br><br>« ${esc(last.resume.slice(0, 180))}${last.resume.length > 180 ? '…' : ''} »<span class="tl2">Retour ${esc(last.annee)} · ${esc(last.semestre || 'semestre non précisé')}</span>` : ''}`;
  return `<div class="card ${S.sel === d.id ? 'on' : ''} ${d.alerte ? 'unsure' : ''}" data-id="${d.id}" role="button" tabindex="0"${tipA(tip)}>
    <div class="t">${flag(d.pays)}${esc(d.nom)}</div>
    <div class="s">${esc(d.ville || '')}${d.ville ? ', ' : ''}${esc(d.pays)} · ${esc(d._langs.join(', '))}</div>
    <div class="row">${d.domaines.slice(0, 3).map(x => domTag(d, x)).join('')}
      ${demTag(d)}${d.alerte ? `<span class="tag warn"${tipA(`<b>À vérifier</b><br>${esc(d.alerte)}`)}>! 2027/28 ?</span>` : ''}
      <span class="kpi" data-act="ret:${d.id}"${tipA(recoTip(d))}><b>${d.nb_retours_detailles}</b>/${d.nb_retours} retours${reco != null ? ` · <b>${reco} %</b> recommandent` : ''}</span></div>
  </div>`;
}
function renderList() {
  const L = filtered();
  $('#list').innerHTML = `<div class="listhead"><span><b>${L.length}</b> destination${L.length > 1 ? 's' : ''} S9</span>
    <select id="sort"${tipA('Ordre de la liste')}>${[['pertinence', 'Pertinence'], ['retours', 'Nombre de retours'], ['reco', 'Recommandation'], ['nomination', 'Date de nomination'], ['pays', 'Pays'], ['nom', 'Nom']]
      .map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` +
    (L.length ? `<div class="rows">${L.map(card).join('')}</div>` : '<div class="empty">Aucune destination ne correspond.<br><button class="reset" data-reset="1">Effacer les filtres</button></div>');
}

function retourHTML(r, d, withDest) {
  const cite = [`<b${tipA(`Rapport de ${esc(r.annee)}<br>${esc(r.depot)}`)}>Rapport ${esc(r.annee)}</b>`, esc(r.type || 'échange'),
    r.semestre ? `<span${tipA("Semestre de l'élève pendant la mobilité (S7, S9, 3A ou césure)")}>${esc(r.semestre)}</span>` : 'semestre non précisé',
    r.periode ? esc(r.periode) : null, r.duree_mois ? `${esc(r.duree_mois)} mois` : null].filter(Boolean).join(' · ');
  const head = `${withDest ? `${flag(d.pays)}<a class="dest" href="#/explorer?d=${d.id}&t=retours"${tipA(`Ouvrir la fiche de ${esc(d.nom)}`)}>${esc(d.nom)}</a> · ` : ''}${cite}`;
  if (!r.detaille) return `<div class="ret light"><div class="cite">${head}</div><div class="src">${esc(r.depot)} — rapport non résumé ici, consultable via le <a href="${DATA.meta.liens.temoignages}" target="_blank" rel="noopener">site de la DRI</a> (accès ENT)</div></div>`;
  const li = a => (a || []).length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="note" style="margin:4px 0 0">non précisé</p>';
  const m = [['Logement / mois', r.cout_logement_mensuel], ['Budget', r.budget_mensuel_total], ['Crédits', r.credits_ects], ['Langue', (r.langue_travail || []).join(', ')], ['Domaine', r.domaine]]
    .filter(x => x[1]).map(([k, v]) => `<div><span>${k} :</span> ${esc(v)}</div>`).join('');
  return `<div class="ret">
    <div class="cite">${head}${r.recommande ? ` · <span class="rec-${esc(r.recommande)}"${tipA("Avis de l'élève : recommanderait-il cette destination ?")}>recommande : ${esc(r.recommande)}</span>` : ''}</div>
    ${r.resume ? `<p>${esc(r.resume)}</p>` : ''}
    ${m ? `<div class="meta2">${m}</div>` : ''}
    <details><summary>Détails : cours, logement, vie sur place, conseils</summary>
      ${(r.cours_ou_missions || []).length ? `<h5>Cours suivis</h5>${li(r.cours_ou_missions)}` : ''}
      ${r.niveau_academique ? `<p><b>Niveau :</b> ${esc(r.niveau_academique)}</p>` : ''}
      ${r.logement ? `<p><b>Logement :</b> ${esc(r.logement)}</p>` : ''}
      ${r.demarches ? `<p><b>Démarches :</b> ${esc(r.demarches)}</p>` : ''}
      ${r.vie_sur_place ? `<p><b>Vie sur place :</b> ${esc(r.vie_sur_place)}</p>` : ''}
      ${(r.aides_financieres || []).length ? `<p><b>Aides :</b> ${esc(r.aides_financieres.join(' ; '))}</p>` : ''}
      <div class="pn"><div><h5>Points positifs</h5>${li(r.points_positifs)}</div><div><h5>Points négatifs</h5>${li(r.points_negatifs)}</div></div>
      ${(r.conseils || []).length ? `<h5>Conseils</h5>${li(r.conseils)}` : ''}
    </details>
    <div class="src" style="margin-top:6px">${esc(r.depot)} · retour d'expérience de fin de mobilité, résumé et anonymisé</div>
  </div>`;
}

function renderDetail() {
  const el = $('#detail');
  const d = DEST.find(x => x.id === S.sel);
  if (!d) { el.innerHTML = `<div class="placeholder"><div><b>Choisissez une destination</b>Filtrez par domaine à gauche, puis ouvrez une école pour voir l'accord, le calendrier 2027 et les retours des anciens élèves.<br><br>Survolez un élément pour plus d'infos ; les étiquettes de domaine et de pays sont cliquables.</div></div>`; el.classList.remove('open'); return; }
  const dt = d.dates_2027;
  const tabs = [['apercu', 'Aperçu'], ['retours', `Retours (${d.nb_retours})`], ['domaines', 'Domaines']];
  let body = '';
  if (S.tab === 'apercu') {
    const infos = Object.entries(d.infos_portail || {}).filter(([k]) => k !== 'Courriel du bureau international');
    const fil = [...new Set(d.accords_s9.map(a => a.filiere).filter(f => f && f !== '-'))];
    const fac = [...new Set(d.accords_s9.map(a => a.faculte).filter(Boolean))];
    body = `
      ${d.alerte ? `<div class="alert">! ${esc(d.alerte)}.</div>` : ''}
      <div class="sec"><h3>Départ au S9</h3><dl class="kv">
        <dt>Statut</dt><dd>${esc(s9Label(d))}</dd>
        <dt>Langue exigée</dt><dd>${esc(d.langue || 'non précisée par la DRI')}</dd>
        ${demande(d) ? `<dt>Demande l'an dernier</dt><dd>${demTag(d)}</dd>` : ''}
        ${(d.places || []).length ? `<dt>Places</dt><dd${tipA('Nombre de places indiqué dans la fiche « i » de l\'accord sur Mobility Online (999 = pas de quota)')}>${esc(d.places.join(' / '))}</dd>` : ''}
        ${(d.filieres_fiche || []).length ? `<dt>Filières</dt><dd>${esc(d.filieres_fiche.join(' · '))}</dd>` : ''}
        <dt>Validité 2027/2028</dt><dd>${d.valide_2027_2028 === true ? 'oui (portail)' : d.valide_2027_2028 === false ? 'non indiquée sur le portail' : '—'}</dd>
        ${fac.length ? `<dt>Faculté</dt><dd>${esc(fac.join(' · '))}</dd>` : ''}
      </dl>${d.sources_s9.map(s => `<div class="src">${esc(s.source)} (${esc(s.date)}) — ${esc(s.detail)}</div>`).join('')}</div>
      ${dt ? `<div class="sec"><h3>Calendrier automne 2027</h3><div class="dates">
        ${[['Nomination par TSP', dt.nomination, 'TSP transmet votre candidature au partenaire avant cette date'], ['Inscription chez le partenaire', dt.inscription, 'Le dossier du partenaire doit être rempli avant cette date'], ['Début du semestre', dt.debut, "Arrivée sur place, souvent précédée d'une semaine d'intégration"], ['Fin du semestre', dt.fin, 'Fin des cours et examens chez le partenaire']]
          .map(([l, v, t]) => { const x = parseFR(v), k = x ? daysTo(x) : null;
            return `<div class="date ${k != null && k < 0 ? 'past' : k != null && k < 45 ? 'soon' : ''}"${tipA(`<b>${esc(l)}</b> : ${esc(v || 'non précisé')}${x ? ` (${rel(x)})` : ''}<br>${t}`)}><small>${l}</small><b>${esc(v || '—')}</b></div>`; }).join('')}</div>
        <div class="src">Tableau DRI « Échanges automne 2027 : dates à retenir » (dates prévisionnelles, ${esc(dt.programme)})</div></div>` : ''}
      ${infos.length ? `<div class="sec"><h3>Informations du partenaire</h3><dl class="kv">${infos.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v.join(' / '))}</dd>`).join('')}</dl><div class="src">Fiches « i » des accords (vue étudiants sortants) et filtres du portail Mobility Online, 01/12/2026</div></div>` : ''}
      <div class="sec"><h3>Liens</h3><div class="links">
        ${(d.liens || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener"${tipA(esc(l.url))}>${esc(l.type)} ↗</a>`).join('')}
        ${(d.infos_portail?.['Courriel du bureau international'] || []).map(m => `<a href="mailto:${esc(m)}"${tipA('Bureau international du partenaire')}>${esc(m)}</a>`).join('')}
        <a href="${DATA.meta.liens.portail}" target="_blank" rel="noopener">Fiche sur Mobility Online ↗</a></div></div>
      <div class="sec"><a class="btn fill" href="${DATA.meta.liens.candidature}" target="_blank" rel="noopener"${tipA('Formulaire Mobility Online : 4 vœux maximum, avant le 12/12/2026')}>Candidater sur Mobility Online</a></div>`;
  } else if (S.tab === 'retours') {
    const det = d.retours.filter(r => r.detaille), light = d.retours.filter(r => !r.detaille);
    body = d.retours.length ? `<div class="note" style="margin-bottom:10px">Résumés établis à partir des retours d'expérience déposés à la DRI. Le semestre indiqué est celui de l'élève (le retour peut concerner un S7 ou une césure).</div>
      ${det.map(r => retourHTML(r, d)).join('')}${light.length ? `<div class="sec"><h3>Autres rapports (${light.length})</h3>${light.map(r => retourHTML(r, d)).join('')}</div>` : ''}`
      : "<div class=\"empty\">Aucun retour d'élève trouvé pour cette école.<br>Vous pourriez être le premier !</div>";
  } else {
    const max = Math.max(1, ...d.domaines.map(x => x.score));
    body = d.domaines.length ? d.domaines.map(x => { const on = S.doms.has(x.id);
      return `<div class="dbar ${on ? 'on' : ''}" ${dc(x.id)} data-act="dom:${x.id}"${tipA(`<b>${esc(DOMLAB[x.id])}</b> : ${x.score} point${x.score > 1 ? 's' : ''}<br>${esc(DOMDESC[x.id])}<span class="tl2">Clic : ${on ? 'retirer ce filtre' : 'filtrer sur ce domaine'}</span>`)}><span>${esc(DOMLAB[x.id])}</span><span class="b"><i style="width:${100 * x.score / max}%"></i></span><span>${x.score}</span></div>
      <ul class="proofs">${x.preuves.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`; }).join('') +
      "<div class=\"note\">Score indicatif : filières de l'accord (1 point) et cours cités dans les retours (2 points)</div>"
      : "<div class=\"empty\">Pas assez d'informations pour classer cette école par domaine.</div>";
  }
  const reco = recoPct(d), n = parseFR(dt?.nomination);
  const fact = (l, v, tip, act) => `<div class="fact"${act ? ` data-act="${act}"` : ''}${tipA(tip)}><span class="fl">${l}</span><span class="fv">${v}</span></div>`;
  el.innerHTML = `<div class="dhead"><button class="close mobile-only" id="close" aria-label="Fermer">✕</button>
      <h2>${flag(d.pays)} ${esc(d.nom)}</h2>
      <div class="s">${esc(d.ville || '')}${d.ville ? ', ' : ''}${esc(d.pays)}${d.sigle ? ' · ' + esc(d.sigle) : ''} · ${esc(d.continent)}</div>
      <div class="row">${d.domaines.slice(0, 4).map(x => domTag(d, x)).join('')}</div></div>
    <div class="facts">
      ${fact('Retours', `${d.nb_retours_detailles}<span class="note"> / ${d.nb_retours}</span>`, recoTip(d), 'ret:' + d.id)}
      ${fact('Recommandent', reco != null ? reco + ' %' : '—', reco != null ? recoTip(d) : "Aucun retour résumé ne donne d'avis", 'ret:' + d.id)}
      ${fact('Nomination', n ? fmtFR(n) : '—', n ? `Date limite de nomination par TSP : <b>${esc(dt.nomination)}</b> (${rel(n)})` : 'Pas de date dans le tableau DRI automne 2027')}
      ${fact('Langue', esc(d._langs.join(', ')), `<b>Langue exigée</b><br>${esc(d.langue || 'non précisée par la DRI')}`)}
    </div>
    <div class="dtabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="dbody scroll">${body}</div>`;
  el.classList.add('open');
}

/* ------------------------------------------------------------------ Domaines */
function renderDomaines() {
  const L = filtered();
  const tiles = DOMS.map(x => {
    const r = L.filter(d => d.domaines.some(y => y.id === x.id)).sort((a, b) => domScore(b, new Set([x.id])) - domScore(a, new Set([x.id])));
    return `<div class="dtile ${S.doms.has(x.id) ? 'on' : ''}" ${dc(x.id)}><h4><a href="#" data-dom="${x.id}"${tipA(`<b>${esc(x.label)}</b><br>${esc(DOMDESC[x.id])}<span class="tl2">Clic : classer toutes les écoles sur ce domaine</span>`)}>${esc(x.label)}</a><span class="note">${r.length}</span></h4>
      <ol>${r.slice(0, 8).map(d => { const y = d.domaines.find(z => z.id === x.id);
        return `<li data-go="${d.id}"${tipA(`<b>${esc(d.nom)}</b> · score ${y.score}<br>${y.preuves.slice(0, 3).map(p => '• ' + esc(p)).join('<br>')}<span class="tl2">Clic : ouvrir la fiche</span>`)}>${flag(d.pays)}<a href="#/explorer?d=${d.id}">${esc(d.nom)}</a> <span class="note">${d.nb_retours_detailles} ret.</span></li>`; }).join('')}</ol>
      ${r.length > 8 ? `<div class="note">+ ${r.length - 8} autres : cliquez sur le titre</div>` : ''}</div>`;
  }).join('');
  let rank = '';
  if (S.doms.size) {
    const R2 = L.slice().sort((a, b) => domScore(b, S.doms) - domScore(a, S.doms));
    rank = `<div class="rank"><h3 style="margin:0 0 8px">Classement pour : ${[...S.doms].map(k => esc(DOMLAB[k])).join(' + ')}</h3>
      <table><thead><tr><th>#</th><th>Destination</th><th${tipA('Somme des scores des domaines choisis')}>Score</th><th>Pourquoi</th><th${tipA('Retours résumés')}>Retours</th></tr></thead><tbody>
      ${R2.map((d, i) => `<tr data-go="${d.id}"><td>${i + 1}</td><td>${flag(d.pays)}<a href="#/explorer?d=${d.id}">${esc(d.nom)}</a><div class="note">${esc(d.ville || '')}${d.ville ? ', ' : ''}${esc(d.pays)}</div></td>
        <td>${domScore(d, S.doms)}</td><td><ul class="proofs">${d.domaines.filter(x => S.doms.has(x.id)).flatMap(x => x.preuves.slice(0, 3)).slice(0, 4).map(p => `<li>${esc(p)}</li>`).join('')}</ul></td>
        <td${tipA(recoTip(d))}>${d.nb_retours_detailles}</td></tr>`).join('')}</tbody></table></div>`;
  }
  $('#dom-main').innerHTML = rank + `<div class="dgrid">${tiles}</div>`;
}

/* ------------------------------------------------------------------ Carte */
let map, markers;
function renderCarte() {
  if (!window.L) { $('#map').innerHTML = "<div class=\"empty\">La carte n'a pas pu être chargée (connexion requise).</div>"; return; }
  if (!map) {
    map = L.map('map', { worldCopyJump: true, zoomControl: true }).setView([35, 10], 3);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© contributeurs OpenStreetMap', maxZoom: 18 }).addTo(map);
    markers = L.layerGroup().addTo(map);
  }
  markers.clearLayers();
  const Lf = filtered().filter(d => d.lat != null);
  Lf.forEach(d => {
    const col = '#2356a8';
    L.circleMarker([d.lat, d.lon], { radius: 5 + Math.min(8, d.nb_retours_detailles), color: col, weight: 2, fillColor: col, fillOpacity: .3 })
      .bindTooltip(`<b>${esc(d.nom)}</b><br>${esc(d.ville || '')}, ${esc(d.pays)} · ${d.nb_retours_detailles} retours`, { direction: 'top', offset: [0, -6] })
      .bindPopup(`<b>${esc(d.nom)}</b><br>${esc(d.ville || '')}, ${esc(d.pays)}<br>${esc(s9Label(d))} · ${d.nb_retours_detailles} retours détaillés<br><a href="#/explorer?d=${d.id}">Voir la fiche →</a>`)
      .addTo(markers);
  });
  $('#maplegend').innerHTML = `<span><i style="border-color:#2356a8;background:rgba(35,86,168,.3)"></i>Échange S9</span><span>taille = nombre de retours · <b>${Lf.length}</b> affichées</span>`;
  setTimeout(() => map.invalidateSize(), 50);
}

/* ------------------------------------------------------------------ Comparer */
function renderComparer() {
  const cols = [
    ['nom', 'Destination', d => d.nom], ['pays', 'Pays', d => d.pays],
    ['langue', 'Langue', d => d._langs.join(', ')], ['s9', 'Statut S9', s9Label],
    ['nom27', 'Nomination', d => parseFR(d.dates_2027?.nomination)?.getTime() ?? Infinity],
    ['deb', 'Semestre 2027', d => parseFR(d.dates_2027?.debut)?.getTime() ?? Infinity],
    ['ret', 'Retours', d => d.nb_retours_detailles], ['reco', 'Recommandent', d => recoPct(d) ?? -1],
    ['dem', 'Demande', d => demande(d)?.id === 'tres' ? 0 : demande(d) ? 2 : 1], ['places', 'Places', d => Math.max(0, ...(d.places || []).map(Number).filter(n => n < 999))], ['last', 'Dernier retour', d => +(d.dernier_retour || 0)], ['dom', 'Domaines principaux', d => d.domaines.map(x => DOMLAB[x.id]).join(', ')],
  ];
  const c = cols.find(x => x[0] === cmpSort.k) || cols[0];
  const L = filtered().sort((a, b) => { const va = c[2](a), vb = c[2](b); return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))) * cmpSort.dir; });
  $('#cmp').innerHTML = `<table><thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${cmpSort.k === k ? 'sorted' : ''}"${tipA(`Trier par ${l.toLowerCase()}`)}>${l}${cmpSort.k === k ? (cmpSort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead><tbody>
    ${L.map(d => { const dt = d.dates_2027, r = recoPct(d), n = parseFR(dt?.nomination); return `<tr data-go="${d.id}">
      <td>${flag(d.pays)}<a href="#/explorer?d=${d.id}">${esc(d.nom)}</a>${d.alerte ? ` <span class="tag warn"${tipA(esc(d.alerte))}>! 2027/28 ?</span>` : ''}</td><td>${esc(d.pays)}</td>
      <td${tipA(`Langue exigée : ${esc(d.langue || 'non précisée')}`)}>${esc(d._langs.join(', '))}</td><td>${esc(s9Label(d))}</td><td${n ? tipA(rel(n)) : ''}>${esc(dt?.nomination || '—')}</td>
      <td>${dt ? esc(dt.debut) + ' → ' + esc(dt.fin) : '—'}</td><td${tipA(recoTip(d))}>${d.nb_retours_detailles} <span class="note">/ ${d.nb_retours}</span></td>
      <td${tipA(recoTip(d))}>${r != null ? r + ' %' : '—'}</td><td>${demTag(d) || '—'}</td><td>${esc((d.places || []).join(' / ') || '—')}</td><td>${esc(d.dernier_retour || '—')}</td><td>${d.domaines.slice(0, 3).map(x => domTag(d, x)).join(' ')}</td></tr>`; }).join('')}
    </tbody></table><div class="note" style="margin-top:8px">${L.length} destinations. Cliquez sur un en-tête pour trier, sur une ligne pour ouvrir la fiche. Dates prévisionnelles (tableau DRI automne 2027).</div>`;
}

/* ------------------------------------------------------------------ Calendrier */
function renderCalendrier() {
  const ev = DATA.meta.calendrier_tsp.map(x => ({ d: new Date(x.date + 'T00:00'), t: x.quoi, s: x.source, tsp: true }));
  DEST.forEach(d => {
    const dt = d.dates_2027; if (!dt) return;
    const n = parseFR(dt.nomination), i = parseFR(dt.inscription);
    if (n) ev.push({ d: n, t: `Nomination : ${d.nom}`, id: d.id });
    if (i) ev.push({ d: i, t: `Inscription chez le partenaire : ${d.nom}`, id: d.id });
  });
  ev.sort((a, b) => a.d - b.d);
  const nxt = ev.find(e => e.d >= TODAY);
  $('#tl').innerHTML = `<h3>Échéances (S9, automne 2027)</h3>` + ev.map(e => `<div class="ev ${e.tsp ? 'tsp' : ''} ${e.d < TODAY ? 'past' : ''} ${e === nxt ? 'next' : ''}"${e.id ? ` data-go="${e.id}"` : ''}${tipA(`<b>${esc(e.t)}</b><br>${e.d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${rel(e.d)}${e === nxt ? '<br>Prochaine échéance' : ''}${e.id ? '<span class="tl2">Clic : ouvrir la fiche</span>' : ''}`)}>
    <span class="d">${e.d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' })}</span>
    <span>${e.id ? `<a href="#/explorer?d=${e.id}">${esc(e.t)}</a>` : `<b>${esc(e.t)}</b>`}${e.s ? `<div class="src">${esc(e.s)}</div>` : ''}</span></div>`).join('') +
    "<div class=\"note\">Nomination = date limite pour TSP ; inscription = date limite pour l'élève nominé. Dates prévisionnelles, à vérifier sur le site du partenaire.</div>";

  const rows = DEST.filter(d => d.dates_2027 && parseFR(d.dates_2027.debut)).sort((a, b) => parseFR(a.dates_2027.debut) - parseFR(b.dates_2027.debut));
  const t0 = new Date(2027, 1, 1), t1 = new Date(2028, 3, 1), span = t1 - t0;
  const pos = dt => Math.max(0, Math.min(100, 100 * (dt - t0) / span));
  const months = []; for (let m = new Date(t0); m <= t1; m.setMonth(m.getMonth() + 2)) months.push(new Date(m));
  $('#gantt').innerHTML = `<div class="gaxis"><span class="note" style="padding-left:10px">Semestre chez le partenaire (${rows.length})</span><div class="ticks">${months.map(m => `<span style="left:${pos(m)}%">${m.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })}</span>`).join('')}</div></div>
    <div class="legend"><span><i></i>semestre</span><span><i class="n"></i>nomination</span><span><i class="ins"></i>inscription</span></div><div class="grows">` +
    rows.map(d => { const dt = d.dates_2027, a = parseFR(dt.debut), b = parseFR(dt.fin), n = parseFR(dt.nomination), i = parseFR(dt.inscription);
      const mois = Math.round((b - a) / (30.4 * 864e5));
      return `<div class="grow" data-go="${d.id}"${tipA(`<b>${esc(d.nom)}</b><br>Semestre : ${esc(dt.debut)} → ${esc(dt.fin)} (~${mois} mois)<br>Nomination : ${esc(dt.nomination || '—')}${n ? ' (' + rel(n) + ')' : ''}<br>Inscription : ${esc(dt.inscription || '—')}<span class="tl2">Clic : ouvrir la fiche</span>`)}><span class="n">${flag(d.pays)} <a href="#/explorer?d=${d.id}">${esc(d.nom)}</a></span><span class="track">
        <span class="bar" style="left:${pos(a)}%;width:${pos(b) - pos(a)}%"></span>${n ? `<span class="mk" style="left:${pos(n)}%"></span>` : ''}${i ? `<span class="mk ins" style="left:${pos(i)}%"></span>` : ''}</span></div>`; }).join('') + '</div>';
}

/* ------------------------------------------------------------------ Retours */
function renderRetoursFilters() {
  const sems = ['S9', '3A', 'S7', 'césure', 'non précisé'];
  const chip = (g, v, t) => `<button class="chip ${R[g].has(v) ? 'on' : ''}" data-rg="${g}" data-v="${esc(v)}"${t ? tipA(t) : ''}>${esc(v)}</button>`;
  $('#f-retours').innerHTML = `
    <div><input class="search" type="search" placeholder="École, ville, cours, mot-clé…" value="${esc(R.q)}" data-rin="q"></div>
    <div><h4>Semestre de l'élève</h4><div class="chips">${sems.map(s => chip('sems', s, s === '3A' ? 'Mobilité en 3e année, semestre non précisé' : s === 'césure' ? 'Année de césure' : '')).join('')}</div></div>
    <div><h4>Depuis</h4><select class="search" data-rin="from">${[2010, 2015, 2018, 2020, 2022, 2023, 2024, 2025].map(y => `<option value="${y}" ${R.from == y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div><label class="toggle"${tipA('Les rapports anciens (surtout 2010-2018) sont seulement listés, pas résumés')}><input type="checkbox" data-rt="detailed" ${R.detailed ? 'checked' : ''}> Retours résumés uniquement</label></div>
    <div class="foot">Uniquement les écoles ouvertes au S9. Chaque retour est cité avec son année, son type, le semestre de l'élève et le dépôt d'origine.</div>`;
}
function renderRetours() {
  const q = norm(R.q).trim();
  const L = RET.filter(({ r, d }) => {
    if (R.detailed && !r.detaille) return false;
    if (+r.annee < R.from) return false;
    if (R.sems.size) { const s = r.semestre || 'non précisé'; if (!R.sems.has(s)) return false; }
    if (q && !r._txt.includes(q) && !d._txt.includes(q)) return false;
    return true;
  }).sort((a, b) => b.r.annee - a.r.annee);
  const by = k => L.reduce((o, { r }) => { const v = r[k] || 'non précisé'; o[v] = (o[v] || 0) + 1; return o; }, {});
  const sem = by('semestre'), rec = by('recommande'), nbRec = L.filter(x => x.r.recommande).length;
  const stats = `<div class="rstats"><div class="stat"${tipA('Retours correspondant aux filtres')}><b>${L.length}</b> retours</div>
    ${['S9', 'S7', '3A', 'césure'].filter(k => sem[k]).map(k => `<div class="stat" data-rsem="${k}" style="cursor:pointer"${tipA(`Clic : ${R.sems.has(k) ? 'retirer le filtre' : `garder seulement les retours d'élèves en ${k}`}`)}><b>${sem[k]}</b> en ${k}</div>`).join('')}
    ${rec['oui'] ? `<div class="stat"${tipA(Object.entries(rec).filter(([k]) => k !== 'non précisé').map(([k, v]) => `${esc(k)} : ${v}`).join('<br>'))}><b>${Math.round(100 * rec['oui'] / Math.max(1, nbRec))} %</b> recommandent</div>` : ''}</div>`;
  $('#rlist').innerHTML = stats + (L.length ? L.slice(0, 300).map(({ r, d }) => retourHTML(r, d, true)).join('') : '<div class="empty">Aucun retour ne correspond.</div>') + (L.length > 300 ? '<div class="empty">Affinez la recherche pour voir les autres retours.</div>' : '');
}

/* ------------------------------------------------------------------ Sources */
function renderSources() {
  const m = DATA.meta;
  $('#doc').innerHTML = `<h2>À propos de ce guide</h2>
    <p>Guide <b>non officiel</b>, fait par des élèves, pour préparer ses vœux d'échange au <b>S9</b> (départ à l'automne 2027, année 2027/2028). Il ne remplace ni la DRI ni Mobility Online : les accords changent chaque année, vérifiez toujours avant de candidater.</p>
    ${m.presentation_s9 ? (() => { const p = m.presentation_s9, r = p.reperes; return `
    <h3>Candidater au S9 : ce que dit la DRI</h3>
    <p class="note">${esc(p.source)}</p>
    <div class="rstats"><div class="stat"><b>${r.candidatures}</b> candidatures au S9 l'an dernier</div><div class="stat"><b>${r.places}</b> places ouvertes</div><div class="stat"><b>${r.pct_voeu_1_2} %</b> affectés sur leur vœu 1 ou 2</div></div>
    <p><b>Très demandés :</b> ${r.tres_demandes.map((x, i) => `${i + 1}. ${esc(x)}`).join(' · ')}<br><b>Places restantes (Europe) :</b> ${r.places_restantes.map(esc).join(' · ')}</p>
    <p><b>Bien choisir ses 4 vœux</b>, sans chercher à deviner les probabilités :</p><ul>${p.methode_voeux.map(([a, b]) => `<li><b>${esc(a)}</b> : ${esc(b)}</li>`).join('')}</ul>
    <p><b>Critères de la commission</b> (début janvier 2027) :</p><ul>${p.criteres.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p>${esc(p.tours)}</p>
    <p><b>Dossier complet</b> (tout dossier incomplet n'est pas traité) :</p><ul>${p.dossier.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p><b>Césure :</b> ${esc(p.cesure)}<br><b>Budget :</b> ${esc(p.budget)}</p>`; })() : ''}
    <h3>Règles à connaître pour le S9</h3><ul>${m.regles_s9.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>D'où viennent les données</h3><ul>
      <li><b>Destinations et statut S9</b> : portail public <a href="${m.liens.portail}" target="_blank" rel="noopener">Mobility Online de TSP</a> (fiches « i » des accords, vue étudiants sortants, 01/12/2026). <b>Le portail fait foi</b> : une école est reprise si un de ses accords d'<b>échange</b> a la case « Départ possible au S9 » cochée (doubles diplômes exclus). Cela donne 61 écoles, le nombre annoncé par la présentation DRI « Échanges S9 &amp; césure » du 16/11/2026, qui fournit aussi les langues exigées. Places et filières viennent des mêmes fiches.</li>
      <li><b>Calendrier</b> : tableau DRI « Échanges automne 2027 : dates à retenir » (dates prévisionnelles) et <a href="${m.liens.site_dri}" target="_blank" rel="noopener">site International Outgoing</a>.</li>
      <li><b>Retours d'anciens élèves</b> : rapports de fin de mobilité déposés à la DRI (Gaspar, 2010 → 2022 ; dépôt DRI, 2023 →). Les rapports récents (2018 → 2026) ont été lus en entier et résumés ; les plus anciens sont seulement recensés. Les résumés sont <b>anonymisés</b> : aucun nom ni coordonnée d'élève.</li>
      <li><b>Domaines</b> : score indicatif calculé à partir des filières de l'accord et des cours cités dans les retours.</li>
      <li><b>Périmètre</b> : uniquement les <b>échanges</b> d'un semestre au S9. Les doubles diplômes et leurs retours ne sont pas repris ici.</li>
    </ul>
    <h3>Liens utiles</h3><p class="links">
      <a href="${m.liens.candidature}" target="_blank" rel="noopener">Formulaire de candidature ↗</a>
      <a href="${m.liens.site_dri}" target="_blank" rel="noopener">Site de la DRI ↗</a>
      <a href="${m.liens.temoignages}" target="_blank" rel="noopener">Rapports complets (DRI) ↗</a>
      <a href="${m.liens.financements}" target="_blank" rel="noopener">Bourses et financements ↗</a></p>
    <p class="note">Données générées le ${esc(m.genere_le)}.</p>`;
}

/* ------------------------------------------------------------------ interactions globales */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 1800); }

function act(a) {
  const i = a.indexOf(':'), k = a.slice(0, i), v = a.slice(i + 1);
  if (k === 'dom') { const on = S.doms.has(v); on ? S.doms.delete(v) : S.doms.add(v); refresh(); toast(`${on ? 'Filtre retiré' : 'Filtre ajouté'} : ${DOMLAB[v]}`); }
  else if (k === 'dem') { const on = S.dem.has(v); on ? S.dem.delete(v) : S.dem.add(v); refresh(); toast(on ? 'Filtre retiré' : 'Filtre ajouté : ' + (v === 'tres' ? 'très demandé' : 'places restantes')); }
  else if (k === 'pays') { S.q = S.q === v ? '' : v; refresh(); toast(S.q ? `Recherche : ${v}` : 'Recherche effacée'); }
  else if (k === 'ret') { S.tab = 'retours'; location.hash = `#/explorer?d=${v}&t=retours`; if (current === 'explorer') { S.sel = v; renderDetail(); } }
}

/* infobulle unique, positionnée près du curseur */
const tip = () => $('#tip');
let tipEl = null;
document.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-tip]');
  if (t === tipEl) return;
  tipEl = t;
  if (!t) { tip().classList.remove('on'); return; }
  tip().innerHTML = t.dataset.tip; tip().classList.add('on'); placeTip(e);
});
document.addEventListener('mousemove', e => { if (tipEl) placeTip(e); });
document.addEventListener('scroll', () => { tipEl = null; tip().classList.remove('on'); }, true);
function placeTip(e) {
  const el = tip(), w = el.offsetWidth, h = el.offsetHeight;
  let x = e.clientX + 14, y = e.clientY + 16;
  if (x + w > innerWidth - 8) x = e.clientX - w - 14;
  if (y + h > innerHeight - 8) y = e.clientY - h - 12;
  el.style.left = Math.max(8, x) + 'px'; el.style.top = Math.max(8, y) + 'px';
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a) { e.preventDefault(); e.stopPropagation(); tipEl = null; tip().classList.remove('on'); act(a.dataset.act); return; }
  if (e.target.closest('[data-reset]')) { resetFilters(); return; }
  const g = e.target.closest('[data-go]');
  if (g && !e.target.closest('a')) { location.hash = '#/explorer?d=' + g.dataset.go; }
}, true);

function renderDeadline() {
  const next = DATA.meta.calendrier_tsp.map(x => ({ d: new Date(x.date + 'T00:00'), t: x.quoi })).filter(x => x.d >= TODAY).sort((a, b) => a.d - b.d)[0];
  const el = $('#deadline');
  if (!next) { el.hidden = true; return; }
  const n = daysTo(next.d);
  el.textContent = `${n === 0 ? "Aujourd'hui" : `J-${n}`} · ${next.d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
  el.classList.toggle('soon', n <= 14);
  el.dataset.tip = `<b>${esc(next.t)}</b><br>${next.d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} (${rel(next.d)})<span class="tl2">Clic : voir le calendrier</span>`;
  el.style.cursor = 'pointer';
  el.onclick = () => { location.hash = '#/calendrier'; };
}
function renderTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#theme').textContent = dark ? '☀' : '☾';
  $('#theme').dataset.tip = dark ? 'Passer en mode clair' : 'Passer en mode sombre';
}

/* ------------------------------------------------------------------ routage */
function route() {
  const [path, qs] = (location.hash.replace(/^#\/?/, '') || 'explorer').split('?');
  const v = ['explorer', 'domaines', 'carte', 'comparer', 'calendrier', 'retours', 'sources'].includes(path) ? path : 'explorer';
  const p = new URLSearchParams(qs || '');
  if (p.get('d')) { S.sel = p.get('d'); S.tab = p.get('t') || 'apercu'; }
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  tipEl = null; tip().classList.remove('on');
  render(v);
}
let current = 'explorer';
function render(v = current) {
  current = v;
  if (v === 'explorer') { renderList(); renderDetail(); const c = $('.card.on'); if (c) c.scrollIntoView({ block: 'nearest' }); }
  if (v === 'domaines') renderDomaines();
  if (v === 'carte') renderCarte();
  if (v === 'comparer') renderComparer();
  if (v === 'calendrier') renderCalendrier();
  if (v === 'retours') renderRetours();
  if (v === 'sources') renderSources();
}
function refresh(keepFocus) { renderFilters(keepFocus); render(); }

/* ------------------------------------------------------------------ démarrage */
renderTheme();
$('#theme').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('s9-theme', t); renderTheme(); tip().classList.remove('on');
});
const NAVTIP = { explorer: 'Liste filtrable des destinations S9 et fiche détaillée', domaines: 'Meilleures écoles par domaine et classement combiné', carte: 'Destinations sur la carte du monde', comparer: 'Tableau triable de toutes les destinations', calendrier: 'Échéances TSP et dates des partenaires', retours: "Tous les retours d'anciens élèves, sourcés", sources: "D'où viennent les données et règles du S9" };
$$('#nav a').forEach(a => { a.dataset.tip = NAVTIP[a.dataset.v]; });

fetch('data/destinations.json').then(r => r.json()).then(data => {
  DATA = data; DEST = data.destinations; DOMS = data.meta.domaines; DOMLAB = Object.fromEntries(DOMS.map(x => [x.id, x.label]));
  DEST.forEach(d => {
    d._langs = langCats(d);
    d._txt = norm([d.nom, d.sigle, d.pays, d.ville, d.continent, d.langue,
      ...d.accords_s9.map(a => a.filiere + ' ' + (a.faculte || '')), ...d.retours.flatMap(r => [r.domaine, ...(r.cours_ou_missions || [])])].join(' '));
    d.retours.forEach(r => { r._txt = norm([r.resume, r.domaine, r.logement, r.vie_sur_place, r.niveau_academique, ...(r.cours_ou_missions || []), ...(r.points_positifs || []), ...(r.points_negatifs || []), ...(r.conseils || [])].join(' ')); RET.push({ r, d }); });
  });
  const nDet = RET.filter(x => x.r.detaille).length;
  $('#meta').innerHTML = `<b>${DEST.length}</b> destinations · <b>${nDet}</b> retours résumés`;
  $('#meta').dataset.tip = `${DEST.length} destinations ouvertes au S9 (automne 2027)<br>${RET.length} rapports d'anciens élèves, dont ${nDet} résumés<br>Données du ${data.meta.genere_le.split('-').reverse().join('/')}`;
  renderDeadline();
  renderFilters(); renderRetoursFilters();
  ['explorer', 'domaines', 'carte', 'comparer'].forEach(v => bindFilters($('#f-' + v)));
  $('#list').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) location.hash = '#/explorer?d=' + c.dataset.id; });
  $('#list').addEventListener('keydown', e => { const c = e.target.closest('.card'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); location.hash = '#/explorer?d=' + c.dataset.id; } });
  $('#list').addEventListener('change', e => { if (e.target.id === 'sort') { S.sort = e.target.value; renderList(); } });
  $('#detail').addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) { S.tab = t.dataset.tab; renderDetail(); }
    if (e.target.id === 'close') { S.sel = null; history.replaceState(null, '', '#/explorer'); renderList(); renderDetail(); }
  });
  $('#dom-main').addEventListener('click', e => { const a = e.target.closest('[data-dom]'); if (a) { e.preventDefault(); S.doms = new Set([a.dataset.dom]); refresh(); $('#dom-main').scrollTop = 0; toast(`Classement : ${DOMLAB[a.dataset.dom]}`); } });
  $('#cmp').addEventListener('click', e => { const th = e.target.closest('th'); if (th) { cmpSort = { k: th.dataset.k, dir: cmpSort.k === th.dataset.k ? -cmpSort.dir : 1 }; renderComparer(); } });
  const fr = $('#f-retours');
  fr.addEventListener('click', e => { const b = e.target.closest('[data-rg]'); if (b) { const s = R[b.dataset.rg]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); b.classList.toggle('on'); renderRetours(); } });
  fr.addEventListener('input', e => { if (e.target.dataset.rin) { R[e.target.dataset.rin] = e.target.value; renderRetours(); } });
  fr.addEventListener('change', e => { if (e.target.dataset.rt) { R[e.target.dataset.rt] = e.target.checked; renderRetours(); } });
  $('#rlist').addEventListener('click', e => { const s = e.target.closest('[data-rsem]'); if (s) { const k = s.dataset.rsem; R.sems.has(k) ? R.sems.delete(k) : R.sems.add(k); renderRetoursFilters(); renderRetours(); } });
  window.addEventListener('hashchange', route);
  route();
}).catch(err => { document.querySelector('main').innerHTML = `<div class="empty">Impossible de charger les données (${esc(err.message)}).</div>`; });
