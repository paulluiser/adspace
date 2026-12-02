import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { blobToken, checkAdminKey, error, json } from '../server/core.js';

/** Issues short-lived Vercel Blob upload tokens, so large files go straight from the browser to Blob storage. */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request: req,
      token: blobToken || undefined,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        if (!checkAdminKey(clientPayload)) throw new Error('Wrong password');
        return { allowedContentTypes: ['image/*', 'video/*'], maximumSizeInBytes: 200 * 1024 * 1024, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {},
    });
    return json(result);
  } catch (e) {
    return error((e as Error).message, 400);
  }
}
