import { webcrypto } from "crypto";

// Webpack-bundled server.js does not define globalThis.crypto; @azure/storage-blob requires it.
if (typeof globalThis.crypto === "undefined") {
  (globalThis as typeof globalThis & { crypto: Crypto }).crypto =
    webcrypto as unknown as Crypto;
}
