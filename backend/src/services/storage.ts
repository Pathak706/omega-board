/**
 * Unified storage service — MinIO (S3-compatible) with local disk fallback.
 *
 * When MINIO_ENDPOINT is configured: uploads to MinIO, returns public URLs.
 * When not configured: falls back to local /uploads disk + express.static serving.
 */

import { Client as MinioClient } from 'minio';
import { config } from '../config/index.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// ============================================================================
// TYPES
// ============================================================================

export interface UploadResult {
  key: string;       // Storage key (e.g., "attachments/abc123.pdf")
  url: string;       // Public URL to access the file
  size: number;
  mimeType: string;
}

export interface StorageProvider {
  upload(buffer: Buffer, key: string, mimeType: string): Promise<string>;
  getUrl(key: string): string;
  delete(key: string): Promise<void>;
  getPresignedUploadUrl(key: string, mimeType: string, expiresSeconds?: number): Promise<string>;
}

// ============================================================================
// MINIO PROVIDER
// ============================================================================

class MinioProvider implements StorageProvider {
  private client: MinioClient;
  private bucket: string;
  private publicUrl: string | undefined;

  constructor() {
    this.client = new MinioClient({
      endPoint: config.minio.endpoint!,
      port: config.minio.port,
      useSSL: config.minio.useSSL,
      accessKey: config.minio.accessKey!,
      secretKey: config.minio.secretKey!,
    });
    this.bucket = config.minio.bucket;
    this.publicUrl = config.minio.publicUrl;
  }

  async ensureBucket() {
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket);
      // Set bucket policy for public read
      const policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [{
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${this.bucket}/*`],
        }],
      });
      await this.client.setBucketPolicy(this.bucket, policy);
      console.log(`[Storage] Created MinIO bucket: ${this.bucket}`);
    }
  }

  async upload(buffer: Buffer, key: string, mimeType: string): Promise<string> {
    await this.ensureBucket();
    await this.client.putObject(this.bucket, key, buffer, buffer.length, {
      'Content-Type': mimeType,
    });
    return this.getUrl(key);
  }

  getUrl(key: string): string {
    if (this.publicUrl) {
      return `${this.publicUrl}/${key}`;
    }
    const protocol = config.minio.useSSL ? 'https' : 'http';
    return `${protocol}://${config.minio.endpoint}:${config.minio.port}/${this.bucket}/${key}`;
  }

  async delete(key: string): Promise<void> {
    await this.client.removeObject(this.bucket, key);
  }

  async getPresignedUploadUrl(key: string, _mimeType: string, expiresSeconds = 3600): Promise<string> {
    await this.ensureBucket();
    return this.client.presignedPutObject(this.bucket, key, expiresSeconds);
  }
}

// ============================================================================
// LOCAL DISK PROVIDER (fallback)
// ============================================================================

class LocalProvider implements StorageProvider {
  private baseDir: string;

  constructor() {
    this.baseDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async upload(buffer: Buffer, key: string, _mimeType: string): Promise<string> {
    const filePath = path.join(this.baseDir, key);
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, buffer);
    return this.getUrl(key);
  }

  getUrl(key: string): string {
    return `/uploads/${key}`;
  }

  async delete(key: string): Promise<void> {
    const filePath = path.join(this.baseDir, key);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  async getPresignedUploadUrl(_key: string, _mimeType: string, _expiresSeconds?: number): Promise<string> {
    throw new Error('Pre-signed uploads not supported with local storage');
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let provider: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  if (!provider) {
    if (config.minio.enabled) {
      provider = new MinioProvider();
      console.log(`[Storage] Using MinIO: ${config.minio.endpoint}:${config.minio.port}/${config.minio.bucket}`);
    } else {
      provider = new LocalProvider();
      console.log('[Storage] Using local disk: /uploads');
    }
  }
  return provider;
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Generate a unique storage key for a file.
 * Pattern: {folder}/{timestamp}-{random}.{ext}
 */
export function generateKey(folder: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  const hash = crypto.randomBytes(8).toString('hex');
  const timestamp = Date.now();
  return `${folder}/${timestamp}-${hash}${ext}`;
}

/**
 * Upload a multer file to storage.
 */
export async function uploadFile(
  file: Express.Multer.File,
  folder: string = 'attachments'
): Promise<UploadResult> {
  const storage = getStorage();
  const key = generateKey(folder, file.originalname);
  const buffer = file.buffer || fs.readFileSync(file.path);
  const url = await storage.upload(buffer, key, file.mimetype);

  // Clean up temp file if multer wrote to disk
  if (file.path && fs.existsSync(file.path)) {
    fs.unlinkSync(file.path);
  }

  return {
    key,
    url,
    size: file.size,
    mimeType: file.mimetype,
  };
}

/**
 * Delete a file from storage by its URL or key.
 */
export async function deleteFile(urlOrKey: string): Promise<void> {
  const storage = getStorage();
  // Extract key from URL if needed
  const key = urlOrKey.startsWith('/uploads/')
    ? urlOrKey.replace('/uploads/', '')
    : urlOrKey.includes('/')
    ? urlOrKey.split('/').slice(-2).join('/')  // "folder/filename"
    : urlOrKey;

  await storage.delete(key).catch((err) => {
    console.warn(`[Storage] Failed to delete ${key}:`, err.message);
  });
}
