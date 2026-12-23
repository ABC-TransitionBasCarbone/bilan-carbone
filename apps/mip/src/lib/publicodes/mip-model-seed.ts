import mipModel from '../../../prisma/seed/co2-model.FR-lang.fr-opti.json'
import type { MipSimulationState } from '../../utils/survey'

export const mipSeedResponses: MipSimulationState[] = Array.from({ length: 15 }, (_, index) => {
  const n = index + 1
  const fullyVegan = n === 15
  const redMeatDaily = n === 14
  const vegetarianMeals = fullyVegan || redMeatDaily ? 0 : n <= 3 ? 5 : n <= 12 ? 3 : 0
  const redMeatMeals = fullyVegan ? 0 : redMeatDaily ? 5 : n <= 3 ? 0 : n <= 12 ? 1 : 2
  const veganMeals = fullyVegan ? 5 : n % 5 === 0 ? 1 : 0
  const fatFishMeals = fullyVegan || redMeatDaily ? 0 : n % 6 === 0 ? 1 : 0
  const whiteFishMeals = fullyVegan || redMeatDaily ? 0 : n % 7 === 0 ? 1 : 0
  const whiteMeatMeals = 5 - vegetarianMeals - redMeatMeals - veganMeals - fatFishMeals - whiteFishMeals
  const videoHours = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7][index]
  const internetHours = [0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 6, 7, 10][index]
  const trainHours = [1, 2, 3][index % 3]
  const commuteCarPresent = n % 5 === 0
  const commuteBusPresent = n % 5 === 1
  const commuteMetroPresent = n % 5 === 2
  const commuteActiveModePresent = n % 5 === 3
  const businessTrainPresent = n % 2 === 0
  const businessCarPresent = n % 5 === 4
  const businessPlanePresent = n % 7 === 0
  const hotelNights = n % 4 === 0 ? (n % 3) + 1 : 0
  const coffeeCups = [0.5, 1, 1.5, 2][index % 4]
  const teaCups = [0, 0.5, 1][index % 3]
  const recyclingAnswer = ["'jamais'", "'parfois'", "'toujours'", "'zéro déchet'"][index % 4]

  return {
    situation: {
      'DT . filtrage': Math.ceil(n / 3) === 5 ? 99 : Math.ceil(n / 3),
      'DT . congé': 25,
      'DT . TT': 2,
      'DT . train . présent': n % 3 === 0 ? 'oui' : 'non',
      'DT . train . heure': n % 3 === 0 ? trainHours : 0,
      'DT . voiture . présent': commuteCarPresent ? 'oui' : 'non',
      'DT . deux roues . présent': 'non',
      'DT . transports commun . présent': commuteBusPresent || commuteMetroPresent ? 'oui' : 'non',
      'DT . transports commun . type . bus . présent': commuteBusPresent ? 'oui' : 'non',
      'DT . transports commun . type . bus . heures': commuteBusPresent ? 0.5 + (n % 3) * 0.25 : 0,
      'DT . transports commun . type . métro ou tram . présent': commuteMetroPresent ? 'oui' : 'non',
      'DT . transports commun . type . métro ou tram . heures': commuteMetroPresent ? 0.5 + (n % 3) * 0.25 : 0,
      'DT . mobilité douce . présent': commuteActiveModePresent ? 'oui' : 'non',
      'DT . mobilité douce . type . marche . présent': commuteActiveModePresent ? 'oui' : 'non',
      'DT . mobilité douce . type . vélo . présent': 'non',
      'DT . mobilité douce . type . vae . présent': 'non',
      'DT . mobilité douce . type . trottinette . présent': 'non',
      'DT . mobilité douce . type . trottinette électrique . présent': 'non',
      'DT . voiture . km': commuteCarPresent ? 10 + (n % 3) * 5 : 0,
      ...(commuteCarPresent
        ? {
            'DT . voiture . utilisateur': "'propriétaire'",
            'DT . voiture . gabarit': "'moyenne'",
            'DT . voiture . motorisation': "'thermique'",
            'DT . voiture . thermique . carburant': "'essence E5 ou E10'",
            'DT . voiture . thermique . consommation aux 100': 6,
            'DT . voiture . voyageurs': 1,
          }
        : {}),
      'transport . train . présent': businessTrainPresent ? 'oui' : 'non',
      'transport . train . heure': businessTrainPresent ? trainHours * 1.5 : 0,
      'transport . train . km': businessTrainPresent ? 100 + (n % 3) * 100 : 0,
      'transport . voiture . présent': businessCarPresent ? 'oui' : 'non',
      'transport . voiture . km': businessCarPresent ? 100 + n * 10 : 0,
      ...(businessCarPresent
        ? {
            'transport . voiture . meme voiture': 'non',
            'transport . voiture . motorisation': "'électrique'",
            'transport . voiture . gabarit': "'petite'",
            'transport . voiture . électrique . consommation aux 100': 15,
            'transport . voiture . passagers': 1,
          }
        : {}),
      'transport . deux roues . présent': 'non',
      'transport . transports commun . présent': 'non',
      'transport . mobilité douce . présent': 'non',
      'transport . taxi . présent': 'non',
      'transport . avion . présent': businessPlanePresent ? 'oui' : 'non',
      'transport . avion . court courrier . heures de vol': businessPlanePresent ? 1 : 0,
      'transport . avion . moyen courrier . heures de vol': businessPlanePresent ? 3 : 0,
      'transport . avion . long courrier . heures de vol': 0,
      'transport . hébergement . nuitées . hotel . présent': hotelNights > 0 ? 'oui' : 'non',
      'transport . hébergement . nuitées . hotel . nombre de nuitées': hotelNights,
      'transport . hébergement . nuitées . locations . présent': 'non',
      'transport . hébergement . nuitées . famille ou amis . présent': 'non',
      'alimentation . plats . végétalien . nombre': veganMeals,
      'alimentation . plats . végétarien . nombre': vegetarianMeals,
      'alimentation . plats . viande blanche . nombre': whiteMeatMeals,
      'alimentation . plats . viande rouge . nombre': redMeatMeals,
      'alimentation . plats . poisson gras . nombre': fatFishMeals,
      'alimentation . plats . poisson blanc . nombre': whiteFishMeals,
      'alimentation . boisson . chaude . café . nombre': coffeeCups,
      'alimentation . boisson . chaude . thé . nombre': teaCups,
      'alimentation . boisson . chaude . chocolat chaud . nombre': n % 6 === 0 ? 1 : 0,
      'alimentation . boisson . chaude . chicorée . nombre': n % 7 === 0 ? 0.5 : 0,
      'alimentation . boisson . eau en bouteille . consommateur': n % 4 === 0 ? 'oui' : 'non',
      'alimentation . boisson . sucrées . sirop . nombre': n % 6 === 0 ? 0.5 : 0,
      'alimentation . boisson . sucrées . soda . nombre': n % 4 === 0 ? 1 : 0,
      'alimentation . boisson . sucrées . jus de fruit . nombre': n % 5 === 0 ? 1 : 0,
      'numérique . ia . nombre de requêtes par jour': n * 3,
      'numérique . visio . durée journalière': videoHours,
      'numérique . internet . durée journalière': internetHours,
      'numérique . appareils . téléphone . nombre': n % 3 === 0 ? 2 : 1,
      'numérique . appareils . ordinateur portable . nombre': n % 4 === 0 ? 2 : 1,
      'numérique . appareils . ordinateur fixe . nombre': n % 5 === 0 ? 1 : 0,
      'numérique . appareils . tablette . nombre': n % 7 === 0 ? 1 : 0,
      'numérique . appareils . écran . nombre': n % 3 === 1 ? 1 : 0,
      'numérique . appareils . imprimante . nombre': n % 11 === 0 ? 1 : 0,
      'bureaux . énergie . question rhétorique': "'ok'",
      'bureaux . déchets . tri': recyclingAnswer,
    },
    foldedSteps: ['bureaux . énergie . question rhétorique'],
    actionChoices: {},
    progression: 100,
    questionOrder: [],
  }
})

export default mipModel
