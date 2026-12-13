// Sends one file to an endpoint with progress reporting.
// Rejects on a non-2xx response, an unreadable response and a network error, and can be cancelled with an AbortSignal.
export function sendFile(url, file, { field = "file", onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(new Error("Cancelled"));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => onProgress && e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(`Upload failed: ${xhr.status}`));
      try { resolve(JSON.parse(xhr.responseText || "{}")); } catch { reject(new Error("Upload failed: unreadable response")); }
    };
    xhr.onerror = () => reject(new Error("Network error"));
    signal && signal.addEventListener("abort", () => { xhr.abort(); reject(new Error("Cancelled")); });
    const body = new FormData();
    body.append(field, file);
    xhr.send(body);
  });
}
