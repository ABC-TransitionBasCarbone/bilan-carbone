import { setStudyTemplate } from '@/services/trainingStudy'
import { DuplicableStudy, Environment } from '@abc-transitionbascarbone/common/db/enums'
import { Command } from 'commander'

const program = new Command()

program
  .name('set-template-study')
  .description('Script pour paramétrer les études clés pour un environnement donné')
  .version('1.0.0')
  .requiredOption('-t, --template <value>', 'Nom du template')
  .requiredOption('-e, --env <value>', "Nom de l'environnement")
  .requiredOption('-v, --value <value>', "Id de l'étude concernée")
  .parse(process.argv)

const params = program.opts()

const setTemplate = async () => {
  if (!Object.values(DuplicableStudy).includes(params.template)) {
    console.log(`Clé non valide. Liste des valeurs possible : `, Object.values(DuplicableStudy).join(', '))
    return
  }
  if (!Object.values(Environment).includes(params.env)) {
    console.log(`Environnement non valide. Liste des valeurs possible : `, Object.values(Environment).join(', '))
    return
  }
  try {
    await setStudyTemplate(params.template as DuplicableStudy, params.env as Environment, params.value)
    console.log('Success')
  } catch (e) {
    console.error(e)
    process.exitCode = 1
  }
}

setTemplate()
