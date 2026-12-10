import { describe, expect, it, vi } from "vitest";
import {
  createMerchantClient,
  uploadToStorage,
} from "../src/merchant/client.js";

const stubFetch = () =>
  vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(null, { status: 200 }),
  );

const cloudinaryTarget = {
  key: "products/abc123.webp",
  uploadUrl: "https://api.cloudinary.test/v1_1/demo/image/upload",
  method: "POST" as const,
  fileField: "file",
  fields: {
    public_id: "store/products/abc123",
    timestamp: "1764892800",
    overwrite: "false",
    api_key: "key-1",
    signature: "sig-1",
  },
};

describe("uploadToStorage", () => {
  it("PUTs the raw body with the target headers when the target is presigned", async () => {
    const fetch = stubFetch();
    const blob = new Blob(["webp-bytes"], { type: "image/webp" });
    await uploadToStorage(
      {
        key: "a/photo.webp",
        uploadUrl: "https://s3.test/a/photo.webp?sig=1",
        headers: { "Content-Type": "image/webp", "x-amz-acl": "private" },
      },
      blob,
      { fetch },
    );
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://s3.test/a/photo.webp?sig=1");
    expect(init.method).toBe("PUT");
    expect(init.body).toBe(blob);
    expect(init.credentials).toBe("omit");
    const headers = new Headers(init.headers);
    expect(headers.get("content-type")).toBe("image/webp");
    expect(headers.get("x-amz-acl")).toBe("private");
  });

  it("POSTs FormData with every signed field and the file under the provider's field name", async () => {
    const fetch = stubFetch();
    const file = new File(["webp-bytes"], "photo.webp", { type: "image/webp" });
    await uploadToStorage(
      { ...cloudinaryTarget, fileField: "upload_file" },
      file,
      { fetch },
    );
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(cloudinaryTarget.uploadUrl);
    expect(init.method).toBe("POST");
    expect(init.headers).toBeUndefined();
    const form = init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    for (const [name, value] of Object.entries(cloudinaryTarget.fields))
      expect(form.get(name)).toBe(value);
    const sent = form.get("upload_file") as File;
    expect(sent.name).toBe("photo.webp");
    expect(await sent.text()).toBe("webp-bytes");
    expect(form.has("file")).toBe(false);
  });

  it("refuses a target method it does not understand without sending anything", async () => {
    const fetch = stubFetch();
    await expect(
      uploadToStorage(
        JSON.parse(
          '{"key":"k","uploadUrl":"https://storage.test/k","method":"PATCH"}',
        ),
        new Blob(["x"]),
        { fetch },
      ),
    ).rejects.toThrow(/Unsupported storage upload method "PATCH"/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails when storage rejects the upload", async () => {
    const fetch = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(null, { status: 401 }),
    );
    await expect(
      uploadToStorage(cloudinaryTarget, new Blob(["x"]), { fetch }),
    ).rejects.toThrow("Image upload failed (401)");
  });
});

it("merchant media uploads to a signed multipart POST target", async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({}),
  );
  fetch.mockResolvedValueOnce(
    Response.json({ kind: "presigned", upload: cloudinaryTarget }),
  );
  fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
  fetch.mockResolvedValueOnce(
    Response.json({ _id: "media-1", url: "https://cdn.test/a", filename: "photo.webp" }),
  );
  const client = createMerchantClient({
    apiUrl: "https://api.test/api/v1",
    token: "secret",
    organizationId: "store-a",
    fetch,
  });
  await client.media.upload(
    new File(["webp-bytes"], "photo.webp", { type: "image/webp" }),
  );
  const [url, init] = fetch.mock.calls[1]!;
  expect(url).toBe(cloudinaryTarget.uploadUrl);
  expect(init.method).toBe("POST");
  const form = init.body as FormData;
  expect(form.get("signature")).toBe("sig-1");
  expect((form.get("file") as File).name).toBe("photo.webp");
  expect(new Headers(init.headers).has("authorization")).toBe(false);
});
