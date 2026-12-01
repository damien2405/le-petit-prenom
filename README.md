# Le Petit Prénom

Le « Tinder des prénoms » : chacun swipe de son côté, et quand vous aimez tous les deux le même prénom, c'est un match.

- 2 195 prénoms tirés du fichier de l'Insee (naissances en France 1900–2025), classés Fille / Garçon / Mixte
- Courbe de popularité depuis 1950, nombre de naissances et rang en 2025, étiquettes Top 50 / En vogue / Rétro
- Swipe à droite = oui, à gauche = non, vers le haut = coup de cœur ★ (ou les boutons, ou les flèches du clavier)
- Animation quand vous matchez, liste des matchs avec une shortlist ★ partagée, tri et filtres
- Ajout de prénoms perso, qui arrivent en tête du paquet de l'autre
- Les « oui » de l'autre restent secrets, mais ses prénoms aimés vous sont proposés un peu plus souvent pour accélérer les matchs
- Installable sur l'écran d'accueil (PWA)

## Structure

```
public/          le site (index.html, names.json, icônes, manifest, service worker)
src/worker.js    l'API + la base de données (un Durable Object SQLite par duo)
wrangler.toml    la config Cloudflare (rien à créer à la main dans le dashboard)
```

## Mise en ligne via GitHub (comme tes autres projets)

1. Le code est sur GitHub : damien2405/le-petit-prenom.
2. Sur Cloudflare : **Workers & Pages → Create → Import a repository** → choisis le repo.
3. Laisse les réglages par défaut (deploy command : `npx wrangler deploy`) → **Deploy**.

C'est tout : le Durable Object et sa base SQLite sont créés automatiquement au premier déploiement (ça marche sur le plan gratuit).

## Mise en ligne depuis le terminal

Dans le dossier du projet :

```
npm install
```

```
npx wrangler login
```

```
npx wrangler deploy
```

## Tester en local

```
npx wrangler dev
```

Puis ouvre http://localhost:8787 dans deux navigateurs différents (ou une fenêtre normale + une fenêtre privée).

## Utilisation

1. L'un des deux ouvre le site → **Créer notre duo** → vos deux prénoms.
2. Il envoie le lien d'invitation à l'autre, qui choisit « Qui es-tu ? ».
3. Swipez ! Sur téléphone : menu du navigateur → « Ajouter à l'écran d'accueil » pour l'avoir comme une appli.

Pour regénérer la liste des prénoms (nouveau fichier Insee), voir `scripts/build_names.py`.
