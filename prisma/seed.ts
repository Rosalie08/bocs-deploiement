import { PrismaClient } from '../app/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

async function main() {
  // Créer les ministères
  const ministeres = [
    { sigle: 'MEN', nom: "Ministère de l'Éducation Nationale", status: 'pending', etape: 0 },
    { sigle: 'MASAE', nom: 'Min. Agriculture & Souveraineté Alimentaire', status: 'pending', etape: 0 },
    { sigle: 'MINCOM', nom: "Ministère de l'Industrie et du Commerce", status: 'active', etape: 1 },
    { sigle: 'MEP', nom: "Ministère de l'Énergie et du Pétrole", status: 'pending', etape: 0 },
    { sigle: 'MI', nom: 'Ministère des Infrastructures', status: 'pending', etape: 0 },
  ]

  for (const m of ministeres) {
    await prisma.ministere.upsert({
      where: { sigle: m.sigle },
      update: {},
      create: m,
    })
  }

  // Données cadrage MINCOM
  const mincom = await prisma.ministere.findUnique({ where: { sigle: 'MINCOM' } })
  if (mincom) {
    await prisma.etapeData.upsert({
      where: { ministereId_stepIndex: { ministereId: mincom.id, stepIndex: 0 } },
      update: {},
      create: {
        ministereId: mincom.id,
        stepIndex: 0,
        status: 'done',
        notes: 'Réunion tenue le 08/07/2026',
        next: 'Point de suivi semaine prochaine',
        copro: ['Coordo. adjoint DU', 'Coordo. CEPSE', 'Coordo. informatique'],
        besoins: [
          { t: 'Gestion de projet (tâches, Gantt)', c: 't' },
          { t: 'Intégration des programmes CEPSE', c: 't' },
          { t: "Niveaux d'habilitation et accès", c: 'm' },
          { t: 'Interopérabilité des outils', c: 't' },
          { t: 'Base de données interministérielle', c: 's' },
        ],
      },
    })
  }

  // Créer les tâches initiales
  const taches = [
    { titre: 'Recevoir liste membres Co-proj', ministereId: mincom?.id, etape: 'Cadrage', assignee: 'PATE', priorite: 'Haute', statut: 'doing' },
    { titre: 'Valider calendrier déploiement', ministereId: mincom?.id, etape: 'Préparation', assignee: 'PATE', priorite: 'Haute', statut: 'todo' },
    { titre: 'Rédiger TDR atelier opérationnalisation', ministereId: mincom?.id, etape: 'Opérationnalisation', assignee: 'PATE', priorite: 'Haute', statut: 'doing' },
    { titre: 'Planifier réunion cadrage MEN', ministereId: null, etape: 'Cadrage', assignee: 'PATE', priorite: 'Haute', statut: 'todo' },
    { titre: 'Planifier réunion cadrage MASAE', ministereId: null, etape: 'Cadrage', assignee: 'PCS', priorite: 'Haute', statut: 'todo' },
    { titre: 'Planifier réunion cadrage MEP', ministereId: null, etape: 'Cadrage', assignee: 'PSII', priorite: 'Moyenne', statut: 'todo' },
    { titre: 'Planifier réunion cadrage MI', ministereId: null, etape: 'Cadrage', assignee: 'PSII', priorite: 'Moyenne', statut: 'todo' },
  ]

  for (const t of taches) {
    await prisma.tache.create({ data: t })
  }

  console.log('✅ Données importées avec succès')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
