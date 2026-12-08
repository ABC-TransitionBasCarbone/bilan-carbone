import type { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'

export const createDocument = (document: Prisma.DocumentCreateInput) => prismaClient.document.create({ data: document })

export const deleteDocument = (documentId: string) => prismaClient.document.delete({ where: { id: documentId } })

export const getDocumentById = (documentId: string) => prismaClient.document.findUnique({ where: { id: documentId } })

export const getDocumentsForStudy = (studyId: string, tx: Prisma.TransactionClient = prismaClient) =>
  tx.document.findMany({ where: { studyId } })
