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
const flag = p => FLAGS[p] ? `<span class="cc">${FLAGS[p]}</span>` : '';
const LANGS = ['Anglais', 'Espagnol', 'Français', 'Portugais', 'Non précisé'];

let DATA, DEST, DOMS, DOMLAB, RET = [];
const S = { q: '', doms: new Set(), types: new Set(), conts: new Set(), langs: new Set(), withRet: false, hideUnsure: false, sort: 'pertinence', sel: null, tab: 'apercu' };
const R = { q: '', sems: new Set(), types: new Set(), detailed: true, from: 2010 };
let cmpSort = { k: 'nom', dir: 1 };

/* ------------------------------------------------------------------ données */
function langCats(d) {
  const src = norm((d.langue || '') + ' ' + (d.double_diplome?.langue || ''));
  const out = new Set();
  if (/anglais|english/.test(src)) out.add('Anglais');
  if (/espagnol/.test(src)) out.add('Espagnol');
  if (/francais/.test(src)) out.add('Français');
  if (/portugais/.test(src)) out.add('Portugais');
  if (!out.size) {
    const c = {};
    d.retours.forEach(r => (r.langue_travail || []).forEach(l => { const n = norm(l); if (/anglais/.test(n)) c.Anglais = (c.Anglais || 0) + 1; if (/espagnol/.test(n)) c.Espagnol = (c.Espagnol || 0) + 1; if (/francais/.test(n)) c['Français'] = (c['Français'] || 0) + 1; }));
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

/* ------------------------------------------------------------------ filtres partagés */
function filtered() {
  const q = norm(S.q).trim();
  let L = DEST.filter(d => {
    if (S.types.size && !d.types.some(t => S.types.has(t))) return false;
    if (S.conts.size && !S.conts.has(d.continent)) return false;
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
  const count = (fn) => DEST.filter(fn).length;
  const chip = (group, val, label, n) => `<button class="chip ${S[group].has(val) ? 'on' : ''}" data-g="${group}" data-v="${esc(val)}">${esc(label)}${n != null ? `<small>${n}</small>` : ''}</button>`;
  const conts = [...new Set(DEST.map(d => d.continent))].sort();
  return `
    <div><input class="search" type="search" placeholder="École, pays, ville, cours…" value="${esc(S.q)}" data-in="q"></div>
    <div><h4>Domaine</h4><div class="chips">${DOMS.map(x => chip('doms', x.id, x.label, count(d => d.domaines.some(y => y.id === x.id)))).join('')}</div></div>
    <div><h4>Type</h4><div class="chips">${['Échange', 'Double diplôme'].map(t => chip('types', t, t, count(d => d.types.includes(t)))).join('')}</div></div>
    <div><h4>Continent</h4><div class="chips">${conts.map(c => chip('conts', c, c, count(d => d.continent === c))).join('')}</div></div>
    <div><h4>Langue des cours</h4><div class="chips">${LANGS.map(l => chip('langs', l, l, count(d => d._langs.includes(l)))).join('')}</div></div>
    <div>
      <label class="toggle"><input type="checkbox" data-t="withRet" ${S.withRet ? 'checked' : ''}> Avec retours d'élèves détaillés</label>
      <label class="toggle"><input type="checkbox" data-t="hideUnsure" ${S.hideUnsure ? 'checked' : ''}> Masquer les accords à confirmer</label>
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
function renderFilters(keepFocus) {
  ['explorer', 'domaines', 'carte', 'comparer'].forEach(v => {
    const el = $('#f-' + v);
    if (keepFocus && el.contains(document.activeElement)) {  // ne pas recréer le champ en cours de saisie
      $$('.chips', el).forEach((c, i) => { const tmp = document.createElement('div'); tmp.innerHTML = filterPanel(v); c.innerHTML = $$('.chips', tmp)[i].innerHTML; });
      return;
    }
    el.innerHTML = filterPanel(v);
  });
}

/* ------------------------------------------------------------------ Explorer */
function card(d) {
  const top = d.domaines.slice(0, 3).map(x => `<span class="tag dom ${S.doms.has(x.id) ? 'on' : ''}">${esc(DOMLAB[x.id])}</span>`).join('');
  const reco = recoPct(d);
  return `<button class="card ${S.sel === d.id ? 'on' : ''}" data-id="${d.id}">
    <div class="t"><span class="flag">${flag(d.pays)}</span>${esc(d.nom)}</div>
    <div class="s">${esc(d.ville || '')}${d.ville ? ', ' : ''}${esc(d.pays)} · ${esc(d._langs.join(', '))}</div>
    <div class="row">${d.types.map(t => `<span class="tag type">${esc(t)}</span>`).join('')}${top}
      ${d.alerte ? `<span class="tag warn" title="${esc(d.alerte)}">à confirmer</span>` : ''}
      <span class="kpi"><b>${d.nb_retours_detailles}</b>/${d.nb_retours} retours${reco != null ? ` · <b>${reco} %</b> recommandent` : ''}</span></div>
  </button>`;
}
function renderList() {
  const L = filtered();
  $('#list').innerHTML = `<div class="listhead"><span><b>${L.length}</b> destination${L.length > 1 ? 's' : ''} S9</span>
    <select id="sort">${[['pertinence', 'Pertinence'], ['retours', 'Nombre de retours'], ['reco', 'Recommandation'], ['nomination', 'Date de nomination'], ['pays', 'Pays'], ['nom', 'Nom']]
      .map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` +
    (L.length ? L.map(card).join('') : '<div class="empty">Aucune destination ne correspond.<br>Retirez un filtre.</div>');
}

function retourHTML(r, d, withDest) {
  const cite = [`<b>Rapport ${esc(r.annee)}</b>`, esc(r.type || 'échange'), r.semestre ? esc(r.semestre) : 'semestre non précisé',
    r.periode ? esc(r.periode) : null, r.duree_mois ? `${esc(r.duree_mois)} mois` : null].filter(Boolean).join(' · ');
  const head = `${withDest ? `<a class="dest" href="#/explorer?d=${d.id}">${flag(d.pays)} ${esc(d.nom)}</a> · ` : ''}${cite}`;
  if (!r.detaille) return `<div class="ret light"><div class="cite">${head}</div><div class="src">${esc(r.depot)} — rapport non résumé ici, consultable via le <a href="${DATA.meta.liens.temoignages}" target="_blank" rel="noopener">site de la DRI</a> (accès ENT)</div></div>`;
  const li = a => (a || []).length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="note" style="margin:4px 0 0">non précisé</p>';
  const m = [['Logement / mois', r.cout_logement_mensuel], ['Budget', r.budget_mensuel_total], ['Crédits', r.credits_ects], ['Langue', (r.langue_travail || []).join(', ')], ['Domaine', r.domaine]]
    .filter(x => x[1]).map(([k, v]) => `<div><span>${k} :</span> ${esc(v)}</div>`).join('');
  return `<div class="ret">
    <div class="cite">${head}${r.recommande ? ` · <span class="rec-${esc(r.recommande)}">recommande : ${esc(r.recommande)}</span>` : ''}</div>
    ${r.resume ? `<p>${esc(r.resume)}</p>` : ''}
    ${m ? `<div class="meta2">${m}</div>` : ''}
    <details><summary>Détails : cours, logement, vie sur place, conseils</summary>
      ${(r.cours_ou_missions || []).length ? `<h5 style="margin:8px 0 0;font-size:12px">Cours suivis</h5>${li(r.cours_ou_missions)}` : ''}
      ${r.niveau_academique ? `<p><b>Niveau :</b> ${esc(r.niveau_academique)}</p>` : ''}
      ${r.logement ? `<p><b>Logement :</b> ${esc(r.logement)}</p>` : ''}
      ${r.demarches ? `<p><b>Démarches :</b> ${esc(r.demarches)}</p>` : ''}
      ${r.vie_sur_place ? `<p><b>Vie sur place :</b> ${esc(r.vie_sur_place)}</p>` : ''}
      ${(r.aides_financieres || []).length ? `<p><b>Aides :</b> ${esc(r.aides_financieres.join(' ; '))}</p>` : ''}
      <div class="pn"><div><h5>Points positifs</h5>${li(r.points_positifs)}</div><div><h5>Points négatifs</h5>${li(r.points_negatifs)}</div></div>
      ${(r.conseils || []).length ? `<h5 style="margin:8px 0 0;font-size:12px">Conseils</h5>${li(r.conseils)}` : ''}
    </details>
    <div class="src" style="margin-top:6px">${esc(r.depot)} · retour d'expérience de fin de mobilité, résumé et anonymisé</div>
  </div>`;
}

function renderDetail() {
  const el = $('#detail');
  const d = DEST.find(x => x.id === S.sel);
  if (!d) { el.innerHTML = `<div class="placeholder"><div><b>Choisissez une destination</b>Filtrez par domaine à gauche, puis ouvrez une école pour voir l'accord, le calendrier 2027 et les retours des anciens élèves.</div></div>`; el.classList.remove('open'); return; }
  const dt = d.dates_2027;
  const tabs = [['apercu', 'Aperçu'], ['retours', `Retours (${d.nb_retours})`], ['domaines', 'Domaines']];
  let body = '';
  if (S.tab === 'apercu') {
    const dd = d.double_diplome;
    const infos = Object.entries(d.infos_portail || {}).filter(([k]) => k !== 'Courriel du bureau international');
    body = `
      ${d.alerte ? `<div class="alert">⚠ ${esc(d.alerte)}.</div>` : ''}
      <div class="sec"><h3>Départ au S9</h3><dl class="kv">
        <dt>Statut</dt><dd>${esc(s9Label(d))}</dd>
        <dt>Type</dt><dd>${esc(d.types.join(' · '))}</dd>
        <dt>Langue exigée</dt><dd>${esc(d.langue || 'non précisée par la DRI')}</dd>
        <dt>Validité 2027/2028</dt><dd>${d.valide_2027_2028 === true ? 'oui (portail)' : d.valide_2027_2028 === false ? 'non indiquée sur le portail' : 'à confirmer'}</dd>
        ${d.accords_s9.length ? `<dt>Filières de l'accord</dt><dd>${esc([...new Set(d.accords_s9.map(a => a.filiere).filter(f => f && f !== '-'))].join(' · ') || 'non précisées')}</dd>` : ''}
        ${[...new Set(d.accords_s9.map(a => a.faculte).filter(Boolean))].length ? `<dt>Faculté</dt><dd>${esc([...new Set(d.accords_s9.map(a => a.faculte).filter(Boolean))].join(' · '))}</dd>` : ''}
      </dl>${d.sources_s9.map(s => `<div class="src">${esc(s.source)} (${esc(s.date)}) — ${esc(s.detail)}</div>`).join('')}</div>
      ${dt ? `<div class="sec"><h3>Calendrier automne 2027</h3><div class="dates">
        <div class="date"><small>Nomination par TSP</small><b>${esc(dt.nomination)}</b></div>
        <div class="date"><small>Inscription chez le partenaire</small><b>${esc(dt.inscription)}</b></div>
        <div class="date"><small>Début du semestre</small><b>${esc(dt.debut)}</b></div>
        <div class="date"><small>Fin du semestre</small><b>${esc(dt.fin)}</b></div></div>
        <div class="src">Tableau DRI « Échanges automne 2027 : dates à retenir » (dates prévisionnelles, ${esc(dt.programme)})</div></div>` : ''}
      ${dd ? `<div class="sec"><h3>Double diplôme</h3><dl class="kv">
        ${dd.diplome ? `<dt>Diplôme</dt><dd>${esc(dd.diplome)}</dd>` : ''}${dd.duree ? `<dt>Durée</dt><dd>${esc(dd.duree)}</dd>` : ''}
        ${dd.domaine ? `<dt>Domaine</dt><dd>${esc(dd.domaine)}</dd>` : ''}${dd.frais ? `<dt>Frais</dt><dd>${esc(dd.frais)}</dd>` : ''}
        ${dd.details ? `<dt>Détails</dt><dd>${esc(dd.details)}</dd>` : ''}</dl>
        <div class="src">Présentation 2A « Double diplôme & second diplôme 2026-27 » — candidatures closes le 08/10/2026</div></div>` : ''}
      ${infos.length ? `<div class="sec"><h3>Informations du partenaire</h3><dl class="kv">${infos.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v.join(' / '))}</dd>`).join('')}</dl><div class="src">Fiches « i » des accords, portail Mobility Online (30/11/2026)</div></div>` : ''}
      <div class="sec"><h3>Liens</h3><div class="links">
        ${(d.liens || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.type)} ↗</a>`).join('')}
        ${(d.infos_portail?.['Courriel du bureau international'] || []).map(m => `<a href="mailto:${esc(m)}">${esc(m)}</a>`).join('')}
        <a href="${DATA.meta.liens.portail}" target="_blank" rel="noopener">Fiche sur Mobility Online ↗</a></div></div>
      <div class="sec"><a class="btn fill" href="${DATA.meta.liens.candidature}" target="_blank" rel="noopener">Candidater sur Mobility Online</a></div>`;
  } else if (S.tab === 'retours') {
    const det = d.retours.filter(r => r.detaille), light = d.retours.filter(r => !r.detaille);
    body = d.retours.length ? `<div class="note" style="margin-bottom:10px">Résumés établis à partir des retours d'expérience déposés à la DRI. Le semestre indiqué est celui de l'élève (le retour peut concerner un S7 ou une césure).</div>
      ${det.map(r => retourHTML(r, d)).join('')}${light.length ? `<div class="sec"><h3>Autres rapports (${light.length})</h3>${light.map(r => retourHTML(r, d)).join('')}</div>` : ''}`
      : '<div class="empty">Aucun retour d\'élève trouvé pour cette école.<br>Vous pourriez être le premier !</div>';
  } else {
    const max = Math.max(1, ...d.domaines.map(x => x.score));
    body = d.domaines.length ? d.domaines.map(x => `<div class="dbar ${S.doms.has(x.id) ? 'on' : ''}"><span>${esc(DOMLAB[x.id])}</span><span class="b"><i style="width:${100 * x.score / max}%"></i></span><span>${x.score}</span></div>
      <ul class="proofs">${x.preuves.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`).join('') +
      '<div class="note">Score indicatif : filières de l\'accord (1 point), programme de double diplôme et cours cités dans les retours (2 points chacun)</div>'
      : '<div class="empty">Pas assez d\'informations pour classer cette école par domaine.</div>';
  }
  el.innerHTML = `<div class="dhead"><button class="close mobile-only" id="close">✕</button>
      <h2>${flag(d.pays)} ${esc(d.nom)}</h2>
      <div class="s">${esc(d.ville || '')}${d.ville ? ', ' : ''}${esc(d.pays)}${d.sigle ? ' · ' + esc(d.sigle) : ''}${d.dernier_retour ? ' · dernier retour : ' + esc(d.dernier_retour) : ''}</div>
      <div class="row">${d.types.map(t => `<span class="tag type">${esc(t)}</span>`).join('')}${d.domaines.slice(0, 4).map(x => `<span class="tag dom ${S.doms.has(x.id) ? 'on' : ''}">${esc(DOMLAB[x.id])}</span>`).join('')}</div></div>
    <div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="dbody scroll">${body}</div>`;
  el.classList.add('open');
}

/* ------------------------------------------------------------------ Domaines */
function renderDomaines() {
  const L = filtered();
  const tiles = DOMS.map(x => {
    const r = L.filter(d => d.domaines.some(y => y.id === x.id)).sort((a, b) => domScore(b, new Set([x.id])) - domScore(a, new Set([x.id])));
    return `<div class="dtile ${S.doms.has(x.id) ? 'on' : ''}"><h4><a href="#" data-dom="${x.id}">${esc(x.label)}</a><span class="note">${r.length}</span></h4>
      <ol>${r.slice(0, 8).map(d => `<li><a href="#/explorer?d=${d.id}">${flag(d.pays)} ${esc(d.nom)}</a> <span class="note">${d.nb_retours_detailles} retours</span></li>`).join('')}</ol>
      ${r.length > 8 ? `<div class="note">+ ${r.length - 8} autres — cliquez sur le titre</div>` : ''}</div>`;
  }).join('');
  let rank = '';
  if (S.doms.size) {
    const R2 = L.slice().sort((a, b) => domScore(b, S.doms) - domScore(a, S.doms));
    rank = `<div class="rank"><h3 style="margin:0 0 8px">Classement pour : ${[...S.doms].map(k => esc(DOMLAB[k])).join(' + ')}</h3>
      <table><thead><tr><th>#</th><th>Destination</th><th>Score</th><th>Pourquoi</th><th>Retours</th></tr></thead><tbody>
      ${R2.map((d, i) => `<tr><td>${i + 1}</td><td><a href="#/explorer?d=${d.id}">${flag(d.pays)} ${esc(d.nom)}</a><div class="note">${esc(d.pays)} · ${esc(d.types.join(', '))}</div></td>
        <td>${domScore(d, S.doms)}</td><td><ul class="proofs" style="margin:0">${d.domaines.filter(x => S.doms.has(x.id)).flatMap(x => x.preuves.slice(0, 3)).slice(0, 4).map(p => `<li>${esc(p)}</li>`).join('')}</ul></td>
        <td>${d.nb_retours_detailles}</td></tr>`).join('')}</tbody></table></div>`;
  }
  $('#dom-main').innerHTML = rank + `<div class="dgrid">${tiles}</div>`;
}

/* ------------------------------------------------------------------ Carte */
let map, markers;
function renderCarte() {
  if (!window.L) { $('#map').innerHTML = '<div class="empty">La carte n\'a pas pu être chargée (connexion requise).</div>'; return; }
  if (!map) {
    map = L.map('map', { worldCopyJump: true, zoomControl: true }).setView([35, 10], 3);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© contributeurs OpenStreetMap', maxZoom: 18 }).addTo(map);
    markers = L.layerGroup().addTo(map);
  }
  markers.clearLayers();
  const Lf = filtered().filter(d => d.lat != null);
  Lf.forEach(d => {
    const dd = d.types.includes('Double diplôme') && !d.types.includes('Échange');
    L.circleMarker([d.lat, d.lon], { radius: 5 + Math.min(8, d.nb_retours_detailles), color: dd ? '#1c2b3a' : '#e2703a', weight: 2, fillColor: dd ? '#1c2b3a' : '#e2703a', fillOpacity: .35 })
      .bindPopup(`<b>${flag(d.pays)} ${esc(d.nom)}</b><br>${esc(d.ville || '')}, ${esc(d.pays)}<br>${esc(d.types.join(' · '))} · ${d.nb_retours_detailles} retours détaillés<br><a href="#/explorer?d=${d.id}">Voir la fiche →</a>`)
      .addTo(markers);
  });
  setTimeout(() => map.invalidateSize(), 50);
}

/* ------------------------------------------------------------------ Comparer */
function renderComparer() {
  const cols = [
    ['nom', 'Destination', d => d.nom], ['pays', 'Pays', d => d.pays], ['type', 'Type', d => d.types.join(', ')],
    ['langue', 'Langue', d => d._langs.join(', ')], ['s9', 'Statut S9', s9Label],
    ['nom27', 'Nomination', d => parseFR(d.dates_2027?.nomination)?.getTime() ?? Infinity],
    ['deb', 'Semestre 2027', d => parseFR(d.dates_2027?.debut)?.getTime() ?? Infinity],
    ['ret', 'Retours', d => d.nb_retours_detailles], ['reco', 'Recommandent', d => recoPct(d) ?? -1],
    ['last', 'Dernier retour', d => +(d.dernier_retour || 0)], ['dom', 'Domaines principaux', d => d.domaines.map(x => DOMLAB[x.id]).join(', ')],
  ];
  const c = cols.find(x => x[0] === cmpSort.k) || cols[0];
  const L = filtered().sort((a, b) => { const va = c[2](a), vb = c[2](b); return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))) * cmpSort.dir; });
  $('#cmp').innerHTML = `<table><thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${cmpSort.k === k ? 'sorted' : ''}">${l}${cmpSort.k === k ? (cmpSort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead><tbody>
    ${L.map(d => { const dt = d.dates_2027; const r = recoPct(d); return `<tr>
      <td><a href="#/explorer?d=${d.id}">${flag(d.pays)} ${esc(d.nom)}</a>${d.alerte ? ' <span class="tag warn">à confirmer</span>' : ''}</td><td>${esc(d.pays)}</td><td>${esc(d.types.join(', '))}</td>
      <td>${esc(d._langs.join(', '))}</td><td>${esc(s9Label(d))}</td><td>${esc(dt?.nomination || '—')}</td>
      <td>${dt ? esc(dt.debut) + ' → ' + esc(dt.fin) : '—'}</td><td>${d.nb_retours_detailles} <span class="note">/ ${d.nb_retours}</span></td>
      <td>${r != null ? r + ' %' : '—'}</td><td>${esc(d.dernier_retour || '—')}</td><td>${esc(d.domaines.slice(0, 3).map(x => DOMLAB[x.id]).join(', '))}</td></tr>`; }).join('')}
    </tbody></table><div class="note" style="margin-top:8px">${L.length} destinations — cliquez sur un en-tête pour trier. Dates prévisionnelles (tableau DRI automne 2027).</div>`;
}

/* ------------------------------------------------------------------ Calendrier */
function renderCalendrier() {
  const today = new Date();
  const ev = DATA.meta.calendrier_tsp.map(x => ({ d: new Date(x.date), t: x.quoi, s: x.source, tsp: true }));
  DEST.forEach(d => {
    const dt = d.dates_2027; if (!dt) return;
    const n = parseFR(dt.nomination), i = parseFR(dt.inscription);
    if (n) ev.push({ d: n, t: `Nomination : ${d.nom}`, id: d.id });
    if (i) ev.push({ d: i, t: `Inscription chez le partenaire : ${d.nom}`, id: d.id });
  });
  ev.sort((a, b) => a.d - b.d);
  $('#tl').innerHTML = `<h3>Échéances (S9, automne 2027)</h3>` + ev.map(e => `<div class="ev ${e.tsp ? 'tsp' : ''} ${e.d < today ? 'past' : ''}">
    <span class="d">${e.d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' })}</span>
    <span>${e.id ? `<a href="#/explorer?d=${e.id}">${esc(e.t)}</a>` : `<b>${esc(e.t)}</b>`}${e.s ? `<div class="src">${esc(e.s)}</div>` : ''}</span></div>`).join('') +
    '<div class="note" style="margin-top:10px">Nomination = date limite pour TSP ; inscription = date limite pour l\'élève nominé. Dates prévisionnelles, à vérifier sur le site du partenaire.</div>';

  const rows = DEST.filter(d => d.dates_2027 && parseFR(d.dates_2027.debut)).sort((a, b) => parseFR(a.dates_2027.debut) - parseFR(b.dates_2027.debut));
  const t0 = new Date(2027, 1, 1), t1 = new Date(2028, 3, 1), span = t1 - t0;
  const pos = dt => Math.max(0, Math.min(100, 100 * (dt - t0) / span));
  const months = []; for (let m = new Date(t0); m <= t1; m.setMonth(m.getMonth() + 2)) months.push(new Date(m));
  $('#gantt').innerHTML = `<div class="gaxis"><span class="note">Semestre chez le partenaire</span><div class="ticks">${months.map(m => `<span style="left:${pos(m)}%">${m.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })}</span>`).join('')}</div></div>
    <div class="legend"><span><i></i>semestre</span><span><i class="n"></i>nomination</span><span><i class="ins"></i>inscription</span></div>` +
    rows.map(d => { const dt = d.dates_2027, a = parseFR(dt.debut), b = parseFR(dt.fin), n = parseFR(dt.nomination), i = parseFR(dt.inscription);
      return `<div class="grow"><span class="n">${flag(d.pays)} <a href="#/explorer?d=${d.id}" title="${esc(d.nom)}">${esc(d.nom)}</a></span><span class="track" title="${esc(dt.debut)} → ${esc(dt.fin)}">
        <span class="bar" style="left:${pos(a)}%;width:${pos(b) - pos(a)}%"></span>${n ? `<span class="mk" style="left:${pos(n)}%" title="Nomination ${esc(dt.nomination)}"></span>` : ''}${i ? `<span class="mk ins" style="left:${pos(i)}%" title="Inscription ${esc(dt.inscription)}"></span>` : ''}</span></div>`; }).join('');
}

/* ------------------------------------------------------------------ Retours */
function renderRetoursFilters() {
  const sems = ['S9', '3A', 'S7', 'césure', 'non précisé'];
  const chip = (g, v) => `<button class="chip ${R[g].has(v) ? 'on' : ''}" data-rg="${g}" data-v="${esc(v)}">${esc(v)}</button>`;
  $('#f-retours').innerHTML = `
    <div><input class="search" type="search" placeholder="École, ville, cours, mot-clé…" value="${esc(R.q)}" data-rin="q"></div>
    <div><h4>Semestre de l'élève</h4><div class="chips">${sems.map(s => chip('sems', s)).join('')}</div></div>
    <div><h4>Type</h4><div class="chips">${['échange', 'double diplôme'].map(s => chip('types', s)).join('')}</div></div>
    <div><h4>Depuis</h4><select class="search" data-rin="from">${[2010, 2015, 2018, 2020, 2022, 2023, 2024, 2025].map(y => `<option value="${y}" ${R.from == y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div><label class="toggle"><input type="checkbox" data-rt="detailed" ${R.detailed ? 'checked' : ''}> Retours résumés uniquement</label></div>
    <div class="foot">Uniquement les écoles ouvertes au S9. Chaque retour est cité avec son année, son type, le semestre de l'élève et le dépôt d'origine.</div>`;
}
function renderRetours() {
  const q = norm(R.q).trim();
  const L = RET.filter(({ r, d }) => {
    if (R.detailed && !r.detaille) return false;
    if (+r.annee < R.from) return false;
    if (R.types.size && !R.types.has(r.type)) return false;
    if (R.sems.size) { const s = r.semestre || 'non précisé'; if (!R.sems.has(s)) return false; }
    if (q && !r._txt.includes(q) && !d._txt.includes(q)) return false;
    return true;
  }).sort((a, b) => b.r.annee - a.r.annee);
  $('#rlist').innerHTML = `<div class="note" style="margin-bottom:10px"><b>${L.length}</b> retours</div>` + (L.length ? L.slice(0, 300).map(({ r, d }) => retourHTML(r, d, true)).join('') : '<div class="empty">Aucun retour ne correspond.</div>') + (L.length > 300 ? '<div class="empty">Affinez la recherche pour voir les autres retours.</div>' : '');
}

/* ------------------------------------------------------------------ Sources */
function renderSources() {
  const m = DATA.meta;
  $('#doc').innerHTML = `<h2>À propos de ce guide</h2>
    <p>Guide <b>non officiel</b>, fait par des élèves, pour préparer ses vœux d'échange au <b>S9</b> (départ à l'automne 2027, année ${esc(m.annee_cible)}). Il ne remplace ni la DRI ni Mobility Online : les accords changent chaque année, vérifiez toujours avant de candidater.</p>
    <h3>Règles à connaître pour le S9</h3><ul>${m.regles_s9.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>D'où viennent les données</h3><ul>
      <li><b>Destinations et statut S9</b> : portail public <a href="${m.liens.portail}" target="_blank" rel="noopener">Mobility Online de TSP</a> (extraction du 30/11/2026), croisé avec la présentation DRI « Les échanges au S7 » du 09/11/2026, qui précise aussi les départs possibles au S9 et les langues exigées. Quand les deux sources divergent, la fiche affiche « à confirmer ».</li>
      <li><b>Calendrier</b> : tableau DRI « Échanges automne 2027 : dates à retenir » (dates prévisionnelles) et <a href="${m.liens.site_dri}" target="_blank" rel="noopener">site International Outgoing</a>.</li>
      <li><b>Doubles diplômes</b> : présentation 2A « Double diplôme & second diplôme 2026-27 » (candidatures closes le 08/10/2026).</li>
      <li><b>Retours d'anciens élèves</b> : rapports de fin de mobilité déposés à la DRI (Gaspar, 2010 → 2022 ; dépôt DRI, 2023 →). Les rapports récents (2018 → 2026) ont été lus en entier et résumés ; les plus anciens sont seulement recensés. Les résumés sont <b>anonymisés</b> : aucun nom ni coordonnée d'élève.</li>
      <li><b>Domaines</b> : score indicatif calculé à partir des filières de l'accord, du programme de double diplôme et des cours cités dans les retours.</li>
    </ul>
    <h3>Liens utiles</h3><p class="links">
      <a href="${m.liens.candidature}" target="_blank" rel="noopener">Formulaire de candidature ↗</a>
      <a href="${m.liens.site_dri}" target="_blank" rel="noopener">Site de la DRI ↗</a>
      <a href="${m.liens.temoignages}" target="_blank" rel="noopener">Rapports complets (DRI) ↗</a>
      <a href="${m.liens.financements}" target="_blank" rel="noopener">Bourses et financements ↗</a></p>
    <p class="note">Données générées le ${esc(m.genere_le)}.</p>`;
}

/* ------------------------------------------------------------------ routage */
function route() {
  const [path, qs] = (location.hash.replace(/^#\/?/, '') || 'explorer').split('?');
  const v = ['explorer', 'domaines', 'carte', 'comparer', 'calendrier', 'retours', 'sources'].includes(path) ? path : 'explorer';
  const p = new URLSearchParams(qs || '');
  if (p.get('d')) { S.sel = p.get('d'); S.tab = p.get('t') || S.tab; }
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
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
fetch('data/destinations.json').then(r => r.json()).then(data => {
  DATA = data; DEST = data.destinations; DOMS = data.meta.domaines; DOMLAB = Object.fromEntries(DOMS.map(x => [x.id, x.label]));
  DEST.forEach(d => {
    d._langs = langCats(d);
    d._txt = norm([d.nom, d.sigle, d.pays, d.ville, d.continent, d.types.join(' '), d.langue, d.double_diplome?.domaine, d.double_diplome?.details,
      ...d.accords_s9.map(a => a.filiere + ' ' + (a.faculte || '')), ...d.retours.flatMap(r => [r.domaine, ...(r.cours_ou_missions || [])])].join(' '));
    d.retours.forEach(r => { r._txt = norm([r.resume, r.domaine, r.logement, r.vie_sur_place, r.niveau_academique, ...(r.cours_ou_missions || []), ...(r.points_positifs || []), ...(r.points_negatifs || []), ...(r.conseils || [])].join(' ')); RET.push({ r, d }); });
  });
  $('#meta').innerHTML = `<b>${DEST.length}</b> destinations S9 · <b>${RET.filter(x => x.r.detaille).length}</b> retours résumés · données du ${data.meta.genere_le.split('-').reverse().join('/')}`;
  renderFilters(); renderRetoursFilters();
  ['explorer', 'domaines', 'carte', 'comparer'].forEach(v => bindFilters($('#f-' + v)));
  $('#list').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) { location.hash = '#/explorer?d=' + c.dataset.id; } });
  $('#list').addEventListener('change', e => { if (e.target.id === 'sort') { S.sort = e.target.value; renderList(); } });
  $('#detail').addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) { S.tab = t.dataset.tab; renderDetail(); }
    if (e.target.id === 'close') { S.sel = null; history.replaceState(null, '', '#/explorer'); renderList(); renderDetail(); }
  });
  $('#dom-main').addEventListener('click', e => { const a = e.target.closest('[data-dom]'); if (a) { e.preventDefault(); S.doms = new Set([a.dataset.dom]); refresh(); $('#dom-main').scrollTop = 0; } });
  $('#cmp').addEventListener('click', e => { const th = e.target.closest('th'); if (th) { cmpSort = { k: th.dataset.k, dir: cmpSort.k === th.dataset.k ? -cmpSort.dir : 1 }; renderComparer(); } });
  const fr = $('#f-retours');
  fr.addEventListener('click', e => { const b = e.target.closest('[data-rg]'); if (b) { const s = R[b.dataset.rg]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); b.classList.toggle('on'); renderRetours(); } });
  fr.addEventListener('input', e => { if (e.target.dataset.rin) { R[e.target.dataset.rin] = e.target.value; renderRetours(); } });
  fr.addEventListener('change', e => { if (e.target.dataset.rt) { R[e.target.dataset.rt] = e.target.checked; renderRetours(); } });
  window.addEventListener('hashchange', route);
  route();
}).catch(err => { document.querySelector('main').innerHTML = `<div class="empty">Impossible de charger les données (${esc(err.message)}).</div>`; });
