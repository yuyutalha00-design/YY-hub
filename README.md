# YY-hub

Site vitrine (`index.html`) et bot Discord YY HUB. Démarrage : `npm start`.

## Variables (Railway)

| Nom | Rôle |
| --- | --- |
| `DISCORD_TOKEN` | Token du bot (secret) |
| `GUILD_ID` | ID du serveur YY HUB |
| `STAFF_ROLE_ID` | ID du rôle modérateur |
| `TICKET_CATEGORY_ID` | Facultatif : catégorie des tickets |

## Invitation du bot

Portail développeur Discord → OAuth2 → URL Generator : scopes `bot` et `applications.commands`.
Permissions : Gérer les salons, Gérer les rôles, Voir les salons, Envoyer des messages,
Intégrer des liens, Joindre des fichiers, Voir l'historique, Mentionner tous les rôles.
Aucun « privileged intent » n'est nécessaire.

## Utilisation

- `type` (PvP par défaut, ou Farm) sur `/panel`, `/setscript`, `/genkey` et `/deliver-key` :
  chaque script a son panel et ses clés ; une clé PvP n'ouvre pas le Farm.
- `/panel` : publie le panel (activer la clé, script, rôle, reset HWID, stats, ticket).
- `/setscript fichier` : ajoute ou remplace le script (ne le mets jamais dans le dépôt).
- `/genkey nombre` : crée des clés à vendre. `/deliver-key membre` : envoie script + clé.
- `/revoke membre` : désactive sa clé. `/close` : ferme le ticket.

## Liaison clé / script

Le script est envoyé seul dans son message. Sur mobile : appui long → « Copier le texte ».

Le client colle `script_key="…"` puis `loadstring(game:HttpGet(".../loader"))()`.
Le serveur ne rend le script que si la clé est active et sur le même appareil (HWID).

Sur Railway il faut un **volume** (clés et script) et un **domaine public**.
