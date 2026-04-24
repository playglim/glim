import 'dotenv/config';

export interface AppConfig {
  port: number;
  database: { url: string };
  minio: {
    endPoint: string;
    port: number;
    accessKey: string;
    secretKey: string;
    bucket: string;
  };
  settingsEncryptionKey: Buffer;
}

export function loadConfig(): AppConfig {
  const raw = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      'SETTINGS_ENCRYPTION_KEY is required. Generate one with: openssl rand -base64 32',
    );
  }

  let key: Buffer;
  try {
    key = Buffer.from(raw, 'base64');
  } catch {
    throw new Error('SETTINGS_ENCRYPTION_KEY must be valid base64');
  }
  if (key.length !== 32) {
    throw new Error(
      `SETTINGS_ENCRYPTION_KEY must decode to 32 bytes (AES-256); got ${key.length}`,
    );
  }

  return {
    port: parseInt(process.env.PORT ?? '3001', 10),
    database: { url: process.env.DATABASE_URL! },
    minio: {
      endPoint: process.env.MINIO_ENDPOINT ?? 'localhost',
      port: parseInt(process.env.MINIO_PORT ?? '9000', 10),
      accessKey: process.env.MINIO_ACCESS_KEY ?? 'minioadmin',
      secretKey: process.env.MINIO_SECRET_KEY ?? 'minioadmin',
      bucket: process.env.MINIO_BUCKET ?? 'embers-tiles',
    },
    settingsEncryptionKey: key,
  };
}

export const config = loadConfig();
