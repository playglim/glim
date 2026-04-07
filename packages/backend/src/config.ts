import 'dotenv/config';

export const config = {
  port: parseInt(process.env.PORT ?? '3001', 10),
  database: {
    url: process.env.DATABASE_URL!,
  },
  minio: {
    endPoint: process.env.MINIO_ENDPOINT ?? 'localhost',
    port: parseInt(process.env.MINIO_PORT ?? '9000', 10),
    accessKey: process.env.MINIO_ACCESS_KEY ?? 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY ?? 'minioadmin',
    bucket: process.env.MINIO_BUCKET ?? 'embers-tiles',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY ?? '',
  },
  nanobanana: {
    apiUrl: process.env.NANOBANANA_API_URL ?? '',
    apiKey: process.env.NANOBANANA_API_KEY ?? '',
  },
};
