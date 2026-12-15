/**
 * Quick local test: node scripts/test-blob-upload.js
 * Verifies .env credentials can upload to Azure Blob Storage.
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const {
  BlobServiceClient,
  StorageSharedKeyCredential,
} = require("@azure/storage-blob");

const accountName =
  process.env.AZURE_STORAGE_ACCOUNT_NAME || "safetycheckmediastorage";
const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY || "";
const container =
  process.env.AZURE_STORAGE_CONTAINER || "safetycheckmedia";

if (!accountKey) {
  console.error("FAIL: AZURE_STORAGE_ACCOUNT_KEY missing from .env");
  process.exit(1);
}

const client = new BlobServiceClient(
  `https://${accountName}.blob.core.windows.net`,
  new StorageSharedKeyCredential(accountName, accountKey),
);

client
  .getContainerClient(container)
  .createIfNotExists()
  .then(() => {
    console.log("OK: Azure Blob Storage connection works.");
    console.log(`  Account: ${accountName}`);
    console.log(`  Container: ${container}`);
  })
  .catch((err) => {
    console.error("FAIL:", err.message);
    process.exit(1);
  });
