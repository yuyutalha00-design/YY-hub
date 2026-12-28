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

- `/panel` : publie le panel avec le bouton « Ouvrir un ticket ».
- Boutons du ticket : prendre en charge, fermer, rouvrir, supprimer (staff).
- `/deliver-key membre cle` : envoie une clé en message privé (staff).
- `/close` : ferme le ticket (auteur ou staff).
