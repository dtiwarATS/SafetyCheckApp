export const ATTACHMENT_MAX_BYTES = 5_990_000;

export const ALLOWED_IMAGE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
] as const;

export const ALLOWED_DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

export const ALLOWED_EXTENSIONS = [
  ...ALLOWED_IMAGE_EXTENSIONS,
  ...ALLOWED_DOCUMENT_EXTENSIONS,
] as const;

export const ALLOWED_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
] as const;

export const ALLOWED_DOCUMENT_MIMES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export type AttachmentStorageStrategy = "base64" | "azure";

export const getFileExtension = (name: string): string => {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
};

export const isImageExtension = (extension: string): boolean =>
  (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(extension);

export const isDocumentExtension = (extension: string): boolean =>
  (ALLOWED_DOCUMENT_EXTENSIONS as readonly string[]).includes(extension);

export const isImageMime = (mime: string): boolean =>
  (ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime);

export const isDocumentMime = (mime: string): boolean =>
  (ALLOWED_DOCUMENT_MIMES as readonly string[]).includes(mime);

export const getAttachmentStorageStrategy = (
  file: Pick<File, "name" | "type">,
): AttachmentStorageStrategy | null => {
  const extension = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();

  if (mime && isImageMime(mime)) return "base64";
  if (mime && isDocumentMime(mime)) return "azure";
  if (isImageExtension(extension)) return "base64";
  if (isDocumentExtension(extension)) return "azure";

  return null;
};

export const isImageAttachment = (
  file: Pick<File, "name" | "type">,
): boolean => getAttachmentStorageStrategy(file) === "base64";

export const isDocumentAttachment = (
  file: Pick<File, "name" | "type">,
): boolean => getAttachmentStorageStrategy(file) === "azure";

export const isAllowedAttachment = (
  file: Pick<File, "name" | "type">,
): boolean => getAttachmentStorageStrategy(file) !== null;

export const getAcceptAttribute = (): string => ALLOWED_EXTENSIONS.join(",");

export const isAllowedDocumentUpload = (
  contentType: string,
  originalName: string,
): boolean => {
  const mime = (contentType || "").toLowerCase();
  const extension = getFileExtension(originalName);

  if (mime && isDocumentMime(mime)) return true;
  return isDocumentExtension(extension);
};

export type AttachmentFileKind = "image" | "pdf" | "word" | "document";

export const getAttachmentFileKind = (fileName: string): AttachmentFileKind => {
  const extension = getFileExtension(fileName);
  if (isImageExtension(extension)) return "image";
  if (extension === ".pdf") return "pdf";
  if (extension === ".doc" || extension === ".docx") return "word";
  return "document";
};

export const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
