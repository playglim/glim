import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StorageService } from '../../src/services/storage.service.js';

// Mock minio
vi.mock('minio', () => {
  const mockPutObject = vi.fn().mockResolvedValue({});
  const mockGetObject = vi.fn().mockResolvedValue({
    [Symbol.asyncIterator]: async function* () {
      yield Buffer.from('fake-image');
    },
  });
  const mockRemoveObject = vi.fn().mockResolvedValue({});
  const mockBucketExists = vi.fn().mockResolvedValue(true);
  const mockMakeBucket = vi.fn().mockResolvedValue({});

  return {
    Client: vi.fn().mockImplementation(() => ({
      putObject: mockPutObject,
      getObject: mockGetObject,
      removeObject: mockRemoveObject,
      bucketExists: mockBucketExists,
      makeBucket: mockMakeBucket,
    })),
  };
});

describe('StorageService', () => {
  let storage: StorageService;

  beforeEach(() => {
    storage = new StorageService({
      endPoint: 'localhost',
      port: 9000,
      accessKey: 'test',
      secretKey: 'test',
      bucket: 'test-bucket',
    });
  });

  it('uploads a buffer and returns the key', async () => {
    const key = await storage.upload('test-key.png', Buffer.from('image-data'));
    expect(key).toBe('test-key.png');
  });

  it('downloads a buffer by key', async () => {
    const buffer = await storage.download('test-key.png');
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it('deletes an object by key', async () => {
    await expect(storage.delete('test-key.png')).resolves.not.toThrow();
  });
});
