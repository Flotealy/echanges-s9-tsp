# Échanges S9 · Télécom SudParis

Guide **non officiel** pour choisir son échange au **S9** (départ à l'automne 2027, année 2027/2028).
Seuls les **échanges** d'un semestre sont couverts, pas les doubles diplômes.

**Site :** https://flotealy.github.io/echanges-s9-tsp/

## Ce que fait le site

| Vue | À quoi elle sert |
|---|---|
| **Explorer** | Filtrer les 61 échanges ouverts au S9 par domaine, continent et langue, puis ouvrir une fiche : statut S9 et sources, langue exigée, calendrier 2027, informations du partenaire, retours d'anciens élèves |
| **Domaines** | Voir, pour chaque domaine (IA, réseaux, cybersécurité, embarqué…), les écoles les plus adaptées, et un classement justifié quand on combine plusieurs domaines |
| **Carte** | Situer les destinations |
| **Comparer** | Tableau triable : langue, statut S9, dates de nomination, semestre, nombre de retours, taux de recommandation |
| **Calendrier** | Échéances TSP et partenaires (nomination, inscription) et diagramme des semestres d'automne 2027 |
| **Retours** | Tous les retours d'anciens élèves, avec leur source (année, type de mobilité, semestre de l'élève, période, dépôt) |

## Sources

- Portail public **Mobility Online** de TSP (extraction du 30/11/2026) : **il fait foi**. Une école est reprise si la fiche « i » d'un de ses accords d'échange a la case « Départ possible au S9 » cochée (vue étudiants sortants). Places et filières viennent des mêmes fiches.
- Présentation DRI « Les échanges au S7 » du 09/11/2026 : langues exigées seulement.
- Tableau DRI « Échanges automne 2027 : dates à retenir » : dates prévisionnelles.
- Rapports de fin de mobilité déposés à la DRI (2010 → 2026) : résumés **anonymisés**, sans nom ni coordonnée d'élève.

Les accords changent chaque année : vérifiez toujours sur Mobility Online et auprès de la DRI avant de candidater.

## Technique

Site statique (HTML, CSS, JavaScript sans framework). Toutes les données tiennent dans `data/destinations.json`. La carte utilise Leaflet et les tuiles OpenStreetMap.

Pour le tester en local :

```
python -m http.server
```
