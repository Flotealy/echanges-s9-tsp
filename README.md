# Échanges S9 · Télécom SudParis

Guide **non officiel** pour choisir son échange au **S9** (départ à l'automne 2027, année 2027/2028).

**Site :** https://flotealy.github.io/echanges-s9-tsp/

## Ce que fait le site

| Vue | À quoi elle sert |
|---|---|
| **Explorer** | Filtrer les 70 destinations ouvertes au S9 par domaine, type (échange / double diplôme), continent et langue, puis ouvrir une fiche : statut S9 et sources, langue exigée, calendrier 2027, informations du partenaire, retours d'anciens élèves |
| **Domaines** | Voir, pour chaque domaine (IA, réseaux, cybersécurité, embarqué…), les écoles les plus adaptées, et un classement justifié quand on combine plusieurs domaines |
| **Carte** | Situer les destinations |
| **Comparer** | Tableau triable : langue, statut S9, dates de nomination, semestre, nombre de retours, taux de recommandation |
| **Calendrier** | Échéances TSP et partenaires (nomination, inscription) et diagramme des semestres d'automne 2027 |
| **Retours** | Tous les retours d'anciens élèves, avec leur source (année, type de mobilité, semestre de l'élève, période, dépôt) |

## Sources

- Portail public **Mobility Online** de TSP (extraction du 30/11/2026) : accords, statut « Départ possible au S9 », filières, fiches partenaires.
- Présentation DRI « Les échanges au S7 » du 09/11/2026 : départs possibles au S9, langues exigées.
- Tableau DRI « Échanges automne 2027 : dates à retenir » : dates prévisionnelles.
- Présentation 2A « Double diplôme & second diplôme 2026-27 ».
- Rapports de fin de mobilité déposés à la DRI (2010 → 2026) : résumés **anonymisés**, sans nom ni coordonnée d'élève.

Les accords changent chaque année : vérifiez toujours sur Mobility Online et auprès de la DRI avant de candidater.

## Technique

Site statique (HTML, CSS, JavaScript sans framework). Toutes les données tiennent dans `data/destinations.json`. La carte utilise Leaflet et les tuiles OpenStreetMap.

Pour le tester en local :

```
python -m http.server
```
