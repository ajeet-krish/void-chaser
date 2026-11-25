const assetUrlCache = new Map<string, Promise<string>>();

let manifestPromise: Promise<Record<string, number>> | null = null;

function getManifest(): Promise<Record<string, number>> {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      const response = await fetch("/assets-b64/manifest.json");
      if (!response.ok) {
        throw new Error(`Failed to load asset manifest: HTTP ${response.status}`);
      }
      return (await response.json()) as Record<string, number>;
    })();
    manifestPromise.catch(() => {
      manifestPromise = null;
    });
  }
  return manifestPromise;
}

export function loadAssetUrl(name: string, mime: string): Promise<string> {
  const cached = assetUrlCache.get(name);
  if (cached) {
    return cached;
  }

  const promise = (async () => {
    const manifest = await getManifest();
    const count = manifest[name];
    if (!Number.isInteger(count) || count <= 0) {
      throw new Error(`Unknown asset "${name}": not present in manifest`);
    }

    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const response = await fetch(
        `/assets-b64/${name}-${String(i).padStart(2, "0")}.txt`
      );
      if (!response.ok) {
        throw new Error(
          `Failed to load asset "${name}": HTTP ${response.status}`
        );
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
