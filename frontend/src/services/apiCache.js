const cacheStore = new Map();
const inFlightStore = new Map();

export function hasCached(key) {
  return cacheStore.has(key);
}

export function getCached(key) {
  return cacheStore.has(key) ? cacheStore.get(key) : undefined;
}

export function setCached(key, value) {
  cacheStore.set(key, value);
  return value;
}

export function fetchWithCache(key, fetcher, { force = false } = {}) {
  if (!force && cacheStore.has(key)) {
    return Promise.resolve(cacheStore.get(key));
  }

  if (!force && inFlightStore.has(key)) {
    return inFlightStore.get(key);
  }

  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((data) => {
      cacheStore.set(key, data);
      return data;
    })
    .finally(() => {
      if (inFlightStore.get(key) === promise) {
        inFlightStore.delete(key);
      }
    });

  inFlightStore.set(key, promise);
  return promise;
}

export function invalidateCache(keyOrPrefix) {
  for (const key of Array.from(cacheStore.keys())) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      cacheStore.delete(key);
    }
  }
  for (const key of Array.from(inFlightStore.keys())) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      inFlightStore.delete(key);
    }
  }
}

export function clearAllCache() {
  cacheStore.clear();
  inFlightStore.clear();
}
