import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

import { getEnv } from '@/infra/config/env'

export interface StoredObject {
  key: string
}

let client: S3Client | undefined

function storageClient(config: ReturnType<typeof storageConfig>): S3Client {
  client ??= new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  })
  return client
}

function storageConfig() {
  const env = getEnv()
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY || !env.R2_BUCKET) {
    throw new Error(
      'Falta configurar R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY o R2_BUCKET',
    )
  }
  return {
    accountId: env.R2_ACCOUNT_ID,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    bucket: env.R2_BUCKET,
  }
}

export async function putObject(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<StoredObject> {
  const config = storageConfig()
  await storageClient(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  )
  return { key }
}

/** Remove an object. Used by the pilot check to clean up its test write. */
export async function deleteObject(key: string): Promise<void> {
  const config = storageConfig()
  await storageClient(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }))
}
