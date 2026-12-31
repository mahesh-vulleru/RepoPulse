import { Client, ID, Storage } from 'node-appwrite';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { InputFile } = require('node-appwrite/file') as {
  InputFile: { fromBuffer: (buffer: Buffer, filename: string) => any };
};

const endpoint = process.env.APPWRITE_ENDPOINT?.trim();
const projectId = process.env.APPWRITE_PROJECT_ID?.trim();
const apiKey = process.env.APPWRITE_API_KEY?.trim();
const bucketId = process.env.APPWRITE_BUCKET_ID?.trim();

export const isAppwriteConfigured = Boolean(
  endpoint && projectId && apiKey && bucketId
);

const storage = isAppwriteConfigured
  ? new Storage(
      new Client()
        .setEndpoint(endpoint!)
        .setProject(projectId!)
        .setKey(apiKey!)
    )
  : null;

function requireStorage(): { storage: Storage; bucketId: string } {
  if (!storage || !bucketId) {
    throw new Error(
      'Appwrite Storage is not configured. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY, and APPWRITE_BUCKET_ID.'
    );
  }
  return { storage, bucketId };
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
  if (!storage || !bucketId) return;
  await storage.deleteFile(bucketId, fileId);
}
