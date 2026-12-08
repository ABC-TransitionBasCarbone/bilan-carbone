import { CopyObjectCommand, S3Client } from '@aws-sdk/client-s3'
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

export const copyFileInBucket = async (fileKey: string) => {
  const key = uuidv4()
  const copySource = `${encodeURIComponent(bucketName)}/${fileKey.split('/').map(encodeURIComponent).join('/')}`
  const result = await getS3Client().send(
    new CopyObjectCommand({ Bucket: bucketName, Key: key, CopySource: copySource }),
  )
  return { key, ETag: result.CopyObjectResult?.ETag || '' }
}
