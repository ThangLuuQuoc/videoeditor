import { err, type Result } from "@/shared/lib/result"
import type { MusicSource } from "@/shared/motion"

import { completeMusicUpload, requestMusicUpload } from "../actions"
import { uploadToStorage } from "./upload-to-storage"

/** Uploads a music file for a clip (browser side): sign, send, store. */
export async function sendMusic(
  footageId: string,
  file: File
): Promise<Result<{ source: MusicSource & { kind: "upload" }; url: string }>> {
  try {
    const request = await requestMusicUpload({
      footageId,
      contentType: file.type,
      sizeBytes: file.size,
    })
    if (!request.ok) return request
    await uploadToStorage(request.data.upload, file, { onProgress: () => {} })
    return await completeMusicUpload({
      footageId,
      uploadId: request.data.uploadId,
      name: file.name.slice(0, 120),
    })
  } catch {
    return err({
      code: "PROVIDER_FAILED",
      message: "The upload was interrupted. Choose the track again.",
    })
  }
}
