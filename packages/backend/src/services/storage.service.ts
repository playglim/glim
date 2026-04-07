import { Client as MinioClient } from 'minio';

interface StorageConfig {
  endPoint: string;
  port: number;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

export class StorageService {
  private client: MinioClient;
  private bucket: string;

  constructor(config: StorageConfig) {
    this.client = new MinioClient({
      endPoint: config.endPoint,
      port: config.port,
      useSSL: false,
      accessKey: config.accessKey,
      secretKey: config.secretKey,
    });
    this.bucket = config.bucket;
  }

  async ensureBucket(): Promise<void> {
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket);
    }
  }

  async upload(key: string, buffer: Buffer): Promise<string> {
    await this.client.putObject(this.bucket, key, buffer);
    return key;
  }

  async download(key: string): Promise<Buffer> {
    const stream = await this.client.getObject(this.bucket, key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async delete(key: string): Promise<void> {
    await this.client.removeObject(this.bucket, key);
  }
}
