# Héberger AutoReprise Pro gratuitement (Vercel)

L'application a besoin de 2 proxys (Anthropic + SIV). Vercel héberge **gratuitement** les
fichiers statiques ET ces proxys (dossier `api/`), accessible partout — iPhone inclus,
sans laisser le Mac allumé.

## Méthode la plus simple — par glisser-déposer (sans terminal)

1. Créez un compte gratuit sur **https://vercel.com** (connexion avec Google possible).
2. Allez sur **https://vercel.com/new**
3. En bas, cliquez sur l'option **"deploy a folder"** / ou installez l'outil ci-dessous.

> Vercel privilégie le déploiement via Git ou l'outil en ligne de commande.
> La méthode terminal ci-dessous est la plus fiable.

## Méthode recommandée — outil en ligne de commande (5 min)

Dans un terminal :

```bash
# 1. Installer l'outil Vercel (nécessite Node.js — voir note plus bas)
npm install -g vercel

# 2. Se placer dans le dossier de l'app
cd "/Users/imac/Desktop/app"

# 3. Déployer
vercel
```

À la première exécution, Vercel pose quelques questions :
- *Set up and deploy?* → **yes**
- *Which scope?* → votre compte
- *Link to existing project?* → **no**
- *Project name?* → `autoreprise` (ou autre)
- *Directory?* → `./` (valeur par défaut)

Puis pour la mise en production :

```bash
vercel --prod
```

Vercel affiche une **URL publique** du type `https://autoreprise.vercel.app`.
Ouvrez-la sur l'iPhone — ça marche partout, tout le temps.

## ⚠️ Node.js requis pour l'outil Vercel

Votre Mac n'a pas Node.js installé. Deux options :

**Option A — installer Node.js** (recommandé)
Téléchargez l'installeur sur **https://nodejs.org** (version LTS), installez-le,
puis reprenez les commandes ci-dessus.

**Option B — déploiement via GitHub** (aucun outil local)
1. Créez un dépôt sur https://github.com
2. Uploadez tout le dossier `app/` (bouton "Add file → Upload files")
3. Sur https://vercel.com/new, importez ce dépôt GitHub → Deploy
4. Vercel détecte automatiquement le dossier `api/` et publie tout.

## Fichiers concernés

- `index.html` — l'application
- `api/messages.js` — proxy Anthropic (serverless)
- `api/plaque.js` — proxy SIV (serverless)
- `vercel.json` — configuration

## Alternatives gratuites équivalentes
- **Netlify** (https://netlify.com) — même principe, dossier `netlify/functions/`
- **Cloudflare Pages** — gratuit, très rapide

## Sécurité
- La clé API Anthropic n'est **jamais** stockée sur le serveur : elle reste dans le
  navigateur (localStorage) et transite uniquement au moment de l'appel.
- Pensez à protéger l'URL publique si vous ne voulez pas qu'elle soit ouverte à tous.
