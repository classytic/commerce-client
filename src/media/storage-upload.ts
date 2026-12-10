/**
 * A storage target a media `start-write` returns: a presigned raw-body PUT
 * (S3, R2, GCS; `method` absent or `PUT`) or a signed multipart POST
 * (Cloudinary; `fields` signed, file under `fileField`, default `file`).
 */
export interface StorageUploadTarget {
  key: string;
  uploadUrl: string;
  method?: "PUT" | "POST";
  headers?: Record<string, string>;
  fields?: Record<string, string>;
  fileField?: string;
}

export interface StorageUploadOptions {
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  /** Multipart filename; defaults to the File's name, else `upload`. */
  filename?: string;
  signal?: AbortSignal;
}

/** Send bytes straight to storage in the shape the target names; never sends API credentials. */
export async function uploadToStorage(
  target: StorageUploadTarget,
  body: Blob,
  options: StorageUploadOptions = {},
): Promise<void> {
  const send = options.fetch ?? fetch;
  const signal = options.signal ?? AbortSignal.timeout(60_000);
  const method = target.method ?? "PUT";
  let init: RequestInit;
  if (method === "POST") {
    /** Signed fields precede the file; no content-type so the runtime sets the boundary. */
    const form = new FormData();
    for (const [name, value] of Object.entries(target.fields ?? {}))
      form.append(name, value);
    const filename =
      options.filename ??
      (body instanceof File && body.name ? body.name : "upload");
    form.append(target.fileField ?? "file", body, filename);
    init = { method, body: form };
  } else if (method === "PUT") {
    const headers = new Headers(target.headers);
    if (!headers.has("content-type") && body.type)
      headers.set("content-type", body.type);
    init = { method, headers, body };
  } else {
    throw new Error(
      `Unsupported storage upload method "${String(method)}". Update the client before uploading.`,
    );
  }
  const response = await send(target.uploadUrl, {
    ...init,
    credentials: "omit",
    signal,
  });
  if (!response.ok)
    throw new Error(
      `Image upload failed (${response.status}). Please retry.`,
    );
}
