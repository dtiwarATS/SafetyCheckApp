import "./polyfillCrypto";
import * as path from "path";
import { webcrypto } from "crypto";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";

// Ensure .env is loaded when this module runs (webpack bundles into dist/server.js).
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const randomUUID = (): string => webcrypto.randomUUID();

type AzureStorageConfig = {
  accountName: string;
  accountKey: string;
  container: string;
};

const getAzureStorageConfig = (): AzureStorageConfig => {
  const accountName =
    process.env.AZURE_STORAGE_ACCOUNT_NAME?.trim() || "safetycheckmediastorage";
  const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY?.trim() || "";
  const container =
    process.env.AZURE_STORAGE_CONTAINER?.trim() || "safetycheckmedia";

  if (!accountKey) {
    throw new Error(
      "AZURE_STORAGE_ACCOUNT_KEY is not set. Create a .env file in the project root (copy from .env.example) and restart the server.",
    );
  }

  return { accountName, accountKey, container };
};

const getBlobServiceClient = (): BlobServiceClient => {
  const { accountName, accountKey } = getAzureStorageConfig();
  const credential = new StorageSharedKeyCredential(accountName, accountKey);
  const endpointSuffix =
    process.env.AZURE_STORAGE_ENDPOINT_SUFFIX?.trim() || "core.windows.net";
  const protocol =
    process.env.AZURE_STORAGE_DEFAULT_PROTOCOL?.trim() || "https";

  return new BlobServiceClient(
    `${protocol}://${accountName}.blob.${endpointSuffix}`,
    credential,
  );
};

type UploadBufferToBlobParams = {
  buffer: Buffer;
  contentType?: string;
  originalName?: string;
  containerName?: string;
};

export const uploadBufferToBlob = async ({
  buffer,
  contentType,
  originalName,
  containerName,
}: UploadBufferToBlobParams) => {
  const config = getAzureStorageConfig();
  const resolvedContainer = containerName || config.container;

  const blobServiceClient = getBlobServiceClient();
  const containerClient =
    blobServiceClient.getContainerClient(resolvedContainer);
  await containerClient.createIfNotExists();

  const safeName = (originalName || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
  const blobName = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID()}-${safeName}`;
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  await blockBlobClient.uploadData(buffer, {
    blobHTTPHeaders: {
      blobContentType: contentType || "application/octet-stream",
    },
  });

  return {
    url: blockBlobClient.url,
    blobName,
    container: resolvedContainer,
  };
};
