// Sends one file to an endpoint with progress reporting.
// Rejects on a non-2xx response and on a network error, and can be cancelled with an AbortSignal.
export function sendFile(url, file, { field = "file", onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => onProgress && e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(JSON.parse(xhr.responseText || "{}")) : reject(new Error(`Upload failed: ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Network error"));
    signal && signal.addEventListener("abort", () => { xhr.abort(); reject(new Error("Cancelled")); });
    const body = new FormData();
    body.append(field, file);
    xhr.send(body);
  });
}
