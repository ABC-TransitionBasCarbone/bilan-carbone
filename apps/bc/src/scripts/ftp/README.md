# Inscription, import et activation des utilisateurs

TILT apparaît dans les deux schémas : un même environnement permet des études simplifiées et avancées. Les parcours d'inscription et d'activation ne constituent pas deux comptes TILT distincts.

## Parcours simplifiés : CUT, Clickson et TILT

```mermaid
flowchart LR
  subgraph Inscription["Inscription"]
    direction TB
    Register["Inscription<br/>CUT : /count/register<br/>Clickson : /clickson/register<br/>TILT : /tilt/register"]
    Signup["Créer ou retrouver le compte<br/>et identifier l'organisation"]
    Type{"Environnement ?"}
    Active{"CUT ou TILT : compte actif dans l'organisation<br/>et compte non déjà VALIDATED ?"}
    Exists{"Clickson : l'organisation<br/>existe-t-elle déjà ?"}
    First["Validation et email d'activation"]
    Approval["Demande d'approbation<br/>à un administrateur ou gestionnaire"]
    Approve["Validation par un responsable"]
    Email["Email avec lien pour définir le mot de passe"]
    Account["Compte actif"]
    Register --> Signup
    Signup --> Type
    Type -->|CUT ou TILT| Active
    Type -->|Clickson| Exists
    Active -->|Non| First
    Active -->|Oui| Approval
    Exists -->|Non| First
    Exists -->|Oui| Approval
    First --> Email
    Approval --> Approve --> Email
    Email --> Account
  end
  subgraph Invitation["Invitation"]
    direction TB
    Invite["Invitation par un utilisateur autorisé"]
    Member["Ajouter à l'organisation<br/>avec un rôle"]
    Student["Clickson : inviter un élève sur une étude<br/>Rôle comme un contributeur lecteur"]
    MemberActive{"Compte actif dans<br/>un environnement ?"}
    StudentActive{"Compte Clickson actif ?"}
    InviteEmail["Email avec lien pour définir le mot de passe"]
    InvitedAccount["Compte actif"]
    Login["Email de notification et accès"]

    Invite --> Member --> MemberActive
    Invite --> Student --> StudentActive
    MemberActive -->|Non| InviteEmail
    StudentActive -->|Non| InviteEmail
    MemberActive -->|Oui| Login
    StudentActive -->|Oui| Login
    InviteEmail --> InvitedAccount
  end
  Inscription ~~~ Invitation
```

Les pages d'inscription sont [CUT](https://bilancarbone-app.com/count/register) (email et SIRET ou CNC), [Clickson](https://bilancarbone-app.com/clickson/register) (email et établissement) et [TILT](https://bilancarbone-app.com/tilt/register) (email et SIRET). Pour CUT et TILT, une autre activation déjà réservée peut temporairement bloquer une inscription. Pour Clickson, la demande d'approbation dépend de l'existence de l'organisation, pas du nombre de comptes actifs.

Sur Clickson, un élève invité à contribuer reçoit, s'il n'a pas déjà de droit sur l'étude, le rôle `Reader`. Il reçoit également des droits de contribution pour les postes ou sous-postes attribués ; il peut notamment y saisir des données.

## Parcours avancés : BC+ et TILT

```mermaid
flowchart LR
  subgraph ImportFlow["Import et activation"]
    direction TB
    WordPress["Adhésion sur abc-transitionbascarbone.fr<br/>et renseignement du niveau de formation"]
    ProviderCron["CRON du prestataire<br/>toutes les 10 minutes"]
    UserFile["FTP partagé : fichier JSON utilisateurs"]
    UserCron["CRON Next.js toutes les 10 minutes<br/>/cron/import-users"]
    Import["Créer ou actualiser les comptes BC+ et TILT"]
    Activation["Activation :<br/>BC+ : /activation<br/>TILT : /tilt/register"]
    Check["Vérifier le compte et l'organisation<br/>Licence nécessaire pour BC+"]
    Active{"L'organisation a des comptes actifs<br/>et le compte n'est pas VALIDATED ?"}
    First["Réserver pendant 24 h l'activation<br/>de ce compte dans l'organisation"]
    Approval["Compte suivant : demande d'approbation"]
    Approve["Validation par un administrateur<br/>ou gestionnaire actif"]
    Email["Email avec lien d'activation"]
    Password["Définir son mot de passe"]
    Account["Compte actif"]
    WordPress --> ProviderCron --> UserFile --> UserCron --> Import
    Import -. Action de l'utilisateur .-> Activation
    Activation --> Check
    Check --> Active
    Active -->|Non| First --> Email
    Active -->|Oui| Approval --> Approve --> Email
    Email --> Password --> Account
  end
  subgraph InvitationAvancee["Invitation"]
    direction TB
    Invite["Invitation par un utilisateur autorisé"]
    Member["Organisation : rattacher le compte<br/>avec un rôle d'organisation"]
    Study["Étude : attribuer un droit sur l'étude<br/>sans rattachement automatique à l'organisation"]
    MemberActive{"Compte actif dans<br/>un environnement ?"}
    StudyActive{"Compte actif dans<br/>l'environnement de l'étude ?"}
    InviteEmail["Email avec lien pour définir le mot de passe"]
    InvitedAccount["Compte actif"]
    Login["Email de notification et accès"]

    Invite --> Member --> MemberActive
    Invite --> Study --> StudyActive
    MemberActive -->|Non| InviteEmail
    StudyActive -->|Non| InviteEmail
    MemberActive -->|Oui| Login
    StudyActive -->|Oui| Login
    InviteEmail --> InvitedAccount
  end
  ImportFlow ~~~ InvitationAvancee
```

L'invitation à une organisation et celle à une étude attribuent des droits différents. Pour l'email, l'invitation à l'organisation tient compte d'un compte actif dans n'importe quel environnement ; celle à l'étude vérifie le compte de l'environnement concerné.

Pour BC+, un utilisateur importé peut demander son activation sur [/activation](https://bilancarbone-app.com/activation). Pour TILT, l'inscription sur [/tilt/register](https://bilancarbone-app.com/tilt/register) est également possible sans import préalable.

## Formations BC+ et TILT

```mermaid
flowchart TD
    CourseOrg["Organisme de formation<br/>Déposer les prochaines sessions"]
    CourseFile["Serveur FTP partagé :<br/>fichier des sessions de formation"]
    CourseCron["CRON Next.js toutes les 10 minutes<br/>/cron/import-training-sessions"]
    CourseImport["Importer les sessions et créer ou retrouver<br/>les comptes des participants"]
    CourseOrg --> CourseFile --> CourseCron --> CourseImport

    subgraph Professor["Formateur ou formatrice"]
        ProfessorEmail["Lors d'une nouvelle attribution : email des sessions<br/>et code de session si nécessaire"]
        ProfessorStatus{"Statut du compte ?"}
        ProfessorActivation["Activation BC+ Formation : email, code de session<br/>et choix du mot de passe"]
        ProfessorLogin["Connexion à l'espace de formation"]
        ProfessorSupport["Contacter le support"]
        ProfessorStudies["Accéder aux études des stagiaires<br/>de ses sessions, selon les droits"]
        ProfessorEmail --> ProfessorStatus
        ProfessorStatus -->|À activer| ProfessorActivation --> ProfessorLogin
        ProfessorStatus -->|Actif| ProfessorLogin
        ProfessorStatus -->|Suspendu| ProfessorSupport
        ProfessorLogin --> ProfessorStudies
    end

    subgraph Trainee["Stagiaire"]
        TraineeStatus{"Statut du compte ?"}
        TraineeEmail["Lors de l'ajout : email de bienvenue<br/>et code de session si nécessaire"]
        TraineeActive{"Compte actif ?"}
        TraineeActivation["Activation BC+ Formation : email, code de session<br/>et choix du mot de passe"]
        TraineeLogin["Connexion à l'espace de formation"]
        TraineeSupport["Contacter le support"]
        TraineeStudies["Créer et modifier ses études<br/>selon les conditions de la session"]
        TraineeStatus -->|Actif ou à activer| TraineeEmail --> TraineeActive
        TraineeActive -->|Non| TraineeActivation --> TraineeLogin
        TraineeActive -->|Oui| TraineeLogin
        TraineeStatus -->|Suspendu| TraineeSupport
        TraineeLogin --> TraineeStudies
    end

    CourseImport --> ProfessorEmail
    CourseImport --> TraineeStatus
```

L'import des sessions utilise un fichier FTP distinct du JSON des utilisateurs BC+ et TILT. Lors d'une nouvelle attribution, le formateur reçoit un récapitulatif de ses sessions ; les stagiaires ajoutés reçoivent un email de bienvenue et peuvent recevoir des rappels.

Pour les deux parcours, l'activation BC+ Formation se fait sur [/course-bc/activation](https://bilancarbone-app.com/course-bc/activation) avec l'email et le code d'une session associée. Elle est refusée si un autre compte est déjà actif dans l'organisation de formation. Le dépôt ne contient pas actuellement de page d'activation équivalente pour TILT Formation. L'ajout de membres à une organisation n'est pas autorisé dans les environnements de formation.

### Scripts lancés par CRON

Les utilisateurs adhèrent sur le site WordPress [ABC Transition Bas Carbone](https://abc-transitionbascarbone.fr/), où leur niveau de formation est renseigné. Un CRON géré par le prestataire dépose les données utilisateurs sur le FTP toutes les 10 minutes. Les organismes de formation déposent leurs prochaines sessions sur ce même FTP. Deux CRON de l'application Next.js récupèrent les fichiers utilisateurs et les fichiers de sessions toutes les 10 minutes.

L'import JSON des utilisateurs s'exécute toutes les 10 minutes pour BC et TILT. Il met à jour les données personnelles et le niveau de formation, sans enregistrer les détails de la formation ni modifier le rôle ou le statut des comptes existants. Les nouveaux comptes ont le statut `IMPORTED` et le rôle `DEFAULT`.

Seuls les nouveaux comptes ou ceux au statut `IMPORTED` peuvent être rattachés à une organisation. Les comptes déjà au statut `VALIDATED`, `PENDING_REQUEST` ou `ACTIVE` conservent leur organisation. Si l'organisation cible a des comptes actifs, l'import ne rattache pas le compte et ne modifie pas l'organisation. Si elle n'en a pas, l'import crée ou synchronise l'organisation et y rattache le compte; le nom d'une organisation existante est conservé.

L'activation nécessite une organisation et, pour BC, une licence. Un compte qui rejoint une organisation ayant déjà des comptes actifs doit être approuvé par un administrateur ou un gestionnaire actif, sauf s'il est déjà au statut `VALIDATED`. Sinon, l'activation peut se poursuivre directement : le compte passe au statut `VALIDATED` et un lien d'activation valable 24 heures est envoyé. Pendant ces 24 heures, le créneau d'activation de l'organisation est réservé à ce compte : une demande d'activation directe concurrente est bloquée. Pour une organisation sans compte actif, cela empêche deux personnes de devenir simultanément le premier compte. À l'expiration, une nouvelle demande peut supprimer la réservation et poursuivre l'activation. Les liens ordinaires de réinitialisation du mot de passe restent valables une heure.

Lorsque le mot de passe est défini, le compte passe au statut `ACTIVE`. Pour BC comme pour TILT, le premier compte au statut `VALIDATED` et doté du rôle `DEFAULT` dans une organisation sans compte actif reçoit le rôle `ADMIN` si son niveau de formation est renseigné, ou `GESTIONNAIRE` dans le cas contraire. Les rôles attribués explicitement et ceux des comptes appartenant à une organisation qui a déjà des comptes actifs sont conservés.
