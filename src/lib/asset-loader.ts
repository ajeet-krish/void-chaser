const assetUrlCache = new Map<string, Promise<string>>();

export function loadAssetUrl(name: string, mime: string): Promise<string> {
  const cached = assetUrlCache.get(name);
  if (cached) {
    return cached;
  }

  const promise = (async () => {
    const parts: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const response = await fetch(
        `/assets-b64/${name}-${String(i).padStart(2, "0")}.txt`
      );
      if (!response.ok) {
        if (i === 0) {
          throw new Error(
            `Failed to load asset "${name}": HTTP ${response.status}`
          );
        }
        break;
      }
      parts.push(await response.text());
    }

    const text = parts.join("").trim();
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  })();

  assetUrlCache.set(name, promise);

  promise.catch(() => {
    if (assetUrlCache.get(name) === promise) {
      assetUrlCache.delete(name);
    }
  });

  return promise;
}

export function assetMimeForTexture(key: string): string {
  return key === "saturn-ring" ? "image/png" : "image/jpeg";
}
