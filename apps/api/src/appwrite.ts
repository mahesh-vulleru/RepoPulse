import { Client, ID, Storage } from 'node-appwrite';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { InputFile } = require('node-appwrite/file') as {
  InputFile: { fromBuffer: (buffer: Buffer, filename: string) => any };
};

function getConfig() {
  return {
    endpoint: process.env.APPWRITE_ENDPOINT?.trim(),
    projectId: process.env.APPWRITE_PROJECT_ID?.trim(),
    apiKey: process.env.APPWRITE_API_KEY?.trim(),
    bucketId: process.env.APPWRITE_BUCKET_ID?.trim(),
  };
}

export function isAppwriteConfigured(): boolean {
  const { endpoint, projectId, apiKey, bucketId } = getConfig();
  return Boolean(endpoint && projectId && apiKey && bucketId);
}

let cachedKey = '';
let cachedStorage: Storage | null = null;

function requireStorage(): { storage: Storage; bucketId: string } {
  const { endpoint, projectId, apiKey, bucketId } = getConfig();
  if (!endpoint || !projectId || !apiKey || !bucketId) {
    throw new Error(
      'Appwrite Storage is not configured. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY, and APPWRITE_BUCKET_ID.'
    );
  }
  const key = `${endpoint}|${projectId}|${apiKey}`;
  if (!cachedStorage || cachedKey !== key) {
    cachedStorage = new Storage(
      new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey)
    );
    cachedKey = key;
  }
  return { storage: cachedStorage, bucketId };
}

export async function uploadToAppwrite(
  buffer: Buffer,
  originalName: string
): Promise<string> {
  const { storage, bucketId } = requireStorage();
  const created = await storage.createFile(
    bucketId,
    ID.unique(),
    InputFile.fromBuffer(buffer, originalName)
  );
  return created.$id;
}

export async function getAppwriteFileBuffer(
  fileId: string,
  preview = false
): Promise<Buffer> {
  const { storage, bucketId } = requireStorage();
  const result = preview
    ? await storage.getFileView(bucketId, fileId)
    : await storage.getFileDownload(bucketId, fileId);
  return Buffer.from(result);
}

export async function deleteFromAppwrite(fileId: string): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const { storage, bucketId } = requireStorage();
  await storage.deleteFile(bucketId, fileId);
}
