import { CopyObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import 'server-only'
import { v4 as uuidv4 } from 'uuid'

export const bucketName = process.env.SCW_BUCKET_NAME as string
const region = process.env.SCW_REGION

let s3: S3Client | null = null
export const getS3Client = () => {
  if (!s3) {
    s3 = new S3Client({
      credentials: {
        accessKeyId: process.env.SCW_ACCESS_KEY as string,
        secretAccessKey: process.env.SCW_SECRET_KEY as string,
      },
      region,
      endpoint: `https://${bucketName}.s3.${region}.scw.cloud`,
      forcePathStyle: true,
    })
  }
  return s3
}

export const readFileFromBucket = async (fileKey: string) => {
  const response = await getS3Client().send(new GetObjectCommand({ Bucket: bucketName, Key: fileKey }))
  if (!response.Body) {
    throw new Error('No file content received')
  }
  return { content: Buffer.from(await response.Body.transformToByteArray()), contentType: response.ContentType }
}

export const putFileInBucket = async (content: Buffer, contentType?: string) => {
  const key = uuidv4()
  const result = await getS3Client().send(
    new PutObjectCommand({ Bucket: bucketName, Key: key, Body: content, ContentType: contentType }),
  )
  return { key, ETag: result.ETag || '' }
}

export const copyFileInBucket = async (fileKey: string) => {
  const key = uuidv4()
  // The bucket-specific endpoint and path-style requests place the bucket name in the object path.
  const copySource = [bucketName, bucketName, ...fileKey.split('/')].map(encodeURIComponent).join('/')
  const result = await getS3Client().send(
    new CopyObjectCommand({ Bucket: bucketName, Key: key, CopySource: copySource }),
  )
  return { key, ETag: result.CopyObjectResult?.ETag || '' }
}
