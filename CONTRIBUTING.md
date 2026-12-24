# Contribuer

Merci de contribuer aux applications Bilan Carbone+ et MIP ! Vous pouvez notamment corriger un bug, améliorer la documentation, reproduire un problème ou proposer une fonctionnalité.

## Signaler un problème ou proposer une idée

Consultez d'abord les [issues existantes](https://github.com/ABC-TransitionBasCarbone/bilan-carbone/issues). Si nécessaire, utilisez les modèles disponibles pour [signaler un bug](.github/ISSUE_TEMPLATE/ticket-de-bugs.md) ou [proposer une fonctionnalité](.github/ISSUE_TEMPLATE/ticket-de-fonctionnalité.md).

Pour un bug, précisez les étapes de reproduction, le comportement attendu et le comportement observé. Pour un changement important, décrivez votre proposition dans une issue avant de commencer.

## Installer le projet

Suivez les instructions du [README principal](README.md#get-started) pour les prérequis et le setup local. Des informations complémentaires sont disponibles pour [BC](apps/bc/README.md) et [MIP](apps/mip/README.md).

Le monorepo contient les applications dans `apps/` et les packages partagés dans `packages/`. Les commandes suivantes se lancent depuis la racine :

```bash
yarn bc:dev
yarn mip:dev
```

## Préparer une contribution

1. Créez une branche dédiée à partir de `develop` ; si nécessaire, commencez par créer un fork du dépôt.
2. Limitez votre changement à un sujet et ajoutez des tests pour la logique modifiée.
3. Lancez les vérifications adaptées aux applications et packages concernés.
4. Ouvrez une pull request vers `develop` en utilisant le [modèle du dépôt](.github/pull_request_template.md). Reliez les issues concernées et indiquez le contexte, les points d'attention, les environnements impactés et les tests effectués.
5. Prenez en compte les retours de review avant la fusion.

## Vérifier les changements

Depuis la racine, les commandes suivantes exécutent les vérifications dans les workspaces :

```bash
yarn lint
yarn ts
yarn test
```

Pour cibler une application ou les packages partagés :

```bash
yarn bc:test
yarn mip:test
yarn packages:test
```

Ajoutez des tests unitaires pour la nouvelle logique ou une régression corrigée, et des tests end-to-end pour les parcours critiques lorsque nécessaire. Vérifiez également les environnements concernés par votre changement.

## Conventions

- Utilisez TypeScript et les conventions de formatage et de lint du projet.
- Localisez les textes visibles dans l'interface avec `next-intl`.
- Réutilisez les composants et utilitaires partagés lorsque c'est pertinent.
- Ne commitez pas de secrets ni de fichiers d'environnement personnels.
