'use server'

import { bucketName, getS3Client, putFileInBucket, readFileFromBucket } from '@/services/scaleway'
import { withServerResponse } from '@/utils/serverResponse'
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

export const uploadFileToBucket = async (file: File) =>
  withServerResponse('uploadFileToBucket', async () => {
    const fileContent = await file.arrayBuffer()
    return putFileInBucket(Buffer.from(fileContent), file.type)
  })

export const deleteFileFromBucket = async (fileKey: string) =>
  withServerResponse('deleteFileFromBucket', async () => {
    return getS3Client().send(new DeleteObjectCommand({ Bucket: bucketName, Key: fileKey }))
  })

export const getFileUrlFromBucket = async (fileKey: string) =>
  withServerResponse('getFileUrlFromBucket', async () => {
    const client = getS3Client()
    // Check if the file exists, otherwise throw an error
    await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: fileKey }))
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucketName, Key: fileKey }), { expiresIn: 3600 })
  })

export const getFileFromBucket = async (fileKey: string) =>
  withServerResponse('getFileFromBucket', async () => {
    const file = await readFileFromBucket(fileKey)
    return file.content
  })
