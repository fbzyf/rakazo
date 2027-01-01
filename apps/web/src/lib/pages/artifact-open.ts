import { ATTACHMENT_SINGLE_UPLOAD_MAX_BYTES } from "@rakazo/contracts";
import { bestEffort } from "@rakazo/logging/best-effort";
import { recheckSessionOnUnauthorized, selectedSpaceId, withSpaceHeaders } from "../query/rpc";

// A stalled upload fails rather than holding its send open; the deadline grows with the file, so
// a slow connection that is still moving finishes.
const UPLOAD_BASE_TIMEOUT_MS = 60_000;
const UPLOAD_MIN_BYTES_PER_MS = 32;

export type ArtifactTarget = { botId: string } | { groupId: string };

/**
 * An artifact used to travel as base64 inside the RPC body. The default RPC timeout is sized
 * for small JSON replies and gives up on a multi-megabyte video, which the UI then reports as
 * "Could not reach the server". Downloads use a binary route and this longer budget instead.
 */
export const ARTIFACT_DOWNLOAD_TIMEOUT_MS = 120_000;

export function artifactContentUrl(
  artifactId: string,
  options?: { download?: boolean; spaceId?: string | null },
): string {
  const params = new URLSearchParams();
  const spaceId = options?.spaceId === undefined ? selectedSpaceId() : options.spaceId;
  if (spaceId) params.set("space", spaceId);
  if (options?.download) params.set("download", "1");
  const query = params.toString();
  return `/api/artifacts/${encodeURIComponent(artifactId)}${query ? `?${query}` : ""}`;
}

export function decodeArtifactBase64(contentBase64: string): Uint8Array {
  const binary = atob(contentBase64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Sends the file's bytes as a stream (single request <= 50 MiB, chunked above that). */
export async function uploadArtifactFile(
  target: ArtifactTarget,
  file: Blob,
  meta: {
    name: string;
    mimeType: string;
    clientNonce: string;
    expectedThreadId?: string;
    pointSource?: "1";
  },
  spaceId: string | null,
): Promise<{ id: string; replayed?: boolean }> {
  if (file.size > ATTACHMENT_SINGLE_UPLOAD_MAX_BYTES) {
    return uploadArtifactFileChunked(target, file, meta, spaceId);
  }
  const { name, ...rest } = meta;
  const params = new URLSearchParams({ ...target, ...rest });
  return readArtifactResponse(
    await fetch(`/api/artifacts?${params}`, {
      method: "POST",
      headers: withSpaceHeaders(
        {
          "content-type": "application/octet-stream",
          "x-rakazo-file-name": encodeURIComponent(name),
        },
        spaceId,
      ),
      body: file,
      signal: AbortSignal.timeout(
        UPLOAD_BASE_TIMEOUT_MS + Math.ceil(file.size / UPLOAD_MIN_BYTES_PER_MS),
      ),
    }),
  ).then((response) => response.json());
}

async function uploadArtifactFileChunked(
  target: ArtifactTarget,
  file: Blob,
  meta: {
    name: string;
    mimeType: string;
    clientNonce: string;
    expectedThreadId?: string;
    pointSource?: "1";
  },
  spaceId: string | null,
): Promise<{ id: string; replayed?: boolean }> {
  const init = (await readArtifactResponse(
    await fetch("/api/artifacts/uploads", {
      method: "POST",
      headers: withSpaceHeaders({ "content-type": "application/json" }, spaceId),
      body: JSON.stringify({
        ...target,
        name: meta.name,
        mimeType: meta.mimeType,
        size: file.size,
        clientNonce: meta.clientNonce,
        ...(meta.expectedThreadId ? { expectedThreadId: meta.expectedThreadId } : {}),
        ...(meta.pointSource === "1" ? { pointSource: true } : {}),
      }),
      signal: AbortSignal.timeout(UPLOAD_BASE_TIMEOUT_MS),
    }),
  ).then((response) => response.json())) as {
    uploadId: string;
    uploadToken: string;
    chunkSize: number;
    partCount: number;
  };

  const uploadedParts: Array<{ partNumber: number; receipt: string }> = [];
  try {
    for (let partNumber = 1; partNumber <= init.partCount; partNumber += 1) {
      const start = (partNumber - 1) * init.chunkSize;
      const chunk = file.slice(start, Math.min(start + init.chunkSize, file.size));
      const putPart = async () =>
        (await readArtifactResponse(
          await fetch(
            `/api/artifacts/uploads/${encodeURIComponent(init.uploadId)}/parts/${partNumber}`,
            {
              method: "PUT",
              headers: withSpaceHeaders(
                {
                  "content-type": "application/octet-stream",
                  "x-rakazo-upload-token": init.uploadToken,
                },
                spaceId,
              ),
              body: chunk,
              signal: AbortSignal.timeout(
                UPLOAD_BASE_TIMEOUT_MS + Math.ceil(chunk.size / UPLOAD_MIN_BYTES_PER_MS),
              ),
            },
          ),
        ).then((response) => response.json())) as { partNumber: number; receipt: string };

      let uploaded: { partNumber: number; receipt: string };
      try {
        uploaded = await putPart();
      } catch {
        // Retry once on transient network/proxy hiccups before failing the upload.
        uploaded = await putPart();
      }
      uploadedParts.push({ partNumber: uploaded.partNumber, receipt: uploaded.receipt });
    }

    return readArtifactResponse(
      await fetch(`/api/artifacts/uploads/${encodeURIComponent(init.uploadId)}/complete`, {
        method: "POST",
        headers: withSpaceHeaders(
          {
            "content-type": "application/json",
            "x-rakazo-upload-token": init.uploadToken,
          },
          spaceId,
        ),
        body: JSON.stringify({ parts: uploadedParts }),
        signal: AbortSignal.timeout(
          UPLOAD_BASE_TIMEOUT_MS + Math.ceil(file.size / UPLOAD_MIN_BYTES_PER_MS),
        ),
      }),
    ).then((response) => response.json());
  } catch (error) {
    if (uploadedParts.length > 0) {
      void bestEffort(
        "abort chunked artifact upload",
        fetch(`/api/artifacts/uploads/${encodeURIComponent(init.uploadId)}`, {
          method: "DELETE",
          headers: withSpaceHeaders(
            {
              "content-type": "application/json",
              "x-rakazo-upload-token": init.uploadToken,
            },
            spaceId,
          ),
          body: JSON.stringify({ receipts: uploadedParts.map((part) => part.receipt) }),
        }),
      );
    }
    throw error;
  }
}

export async function fetchArtifactBlob(target: ArtifactTarget, artifactId: string): Promise<Blob> {
  const params = new URLSearchParams(target);
  const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}?${params}`, {
    headers: withSpaceHeaders(),
  });
  return (await readArtifactResponse(response)).blob();
}

async function readArtifactResponse(response: Response): Promise<Response> {
  if (response.ok) return response;
  recheckSessionOnUnauthorized(response.status);
  const body = await bestEffort("read artifact error", response.json());
  throw new Error(
    typeof body?.error === "string" ? body.error : `Request failed (${response.status})`,
  );
}

export async function fetchArtifactBytes(
  _target: ArtifactTarget,
  artifactId: string,
): Promise<Uint8Array> {
  const response = await fetch(artifactContentUrl(artifactId), {
    credentials: "include",
    headers: withSpaceHeaders(),
    signal: AbortSignal.timeout(ARTIFACT_DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw Object.assign(new Error(response.statusText || "Could not load this file."), {
      status: response.status,
    });
  }
  return new Uint8Array(await response.arrayBuffer());
}

export function downloadArtifactBytes(name: string, mimeType: string, bytes: Uint8Array): void {
  downloadBlob(name, new Blob([new Uint8Array(bytes)], { type: mimeType }));
}

export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  downloadArtifactUrl(name, url);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function downloadArtifactUrl(name: string, url: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
}

/** Saves the file through a same-origin navigation so WebViews that block blob downloads still get it. */
export function startArtifactDownload(artifactId: string, name: string): void {
  const anchor = document.createElement("a");
  anchor.href = artifactContentUrl(artifactId, { download: true });
  anchor.download = name;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

export async function downloadArtifact(
  _target: ArtifactTarget,
  artifactId: string,
  name: string,
  _mimeType?: string,
): Promise<void> {
  startArtifactDownload(artifactId, name);
}
