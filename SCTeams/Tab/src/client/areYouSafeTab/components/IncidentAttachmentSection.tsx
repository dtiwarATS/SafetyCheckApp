import React from "react";
import {
  tokens,
  makeStyles,
  Text,
  Tooltip,
  Spinner,
  ProgressBar,
  Button,
  Label,
} from "@fluentui/react-components";
import {
  CloudArrowUp48Regular,
  DocumentPdfRegular,
  DocumentRegular,
  ImageRegular,
  CheckmarkCircle24Regular,
  Dismiss24Regular,
  Open24Regular,
} from "@fluentui/react-icons";
import {
  formatFileSize,
  getAttachmentFileKind,
  type AttachmentFileKind,
} from "../utils/attachmentConfig";
import { useTranslation } from "../utils/translations";

const FLUENT_BLUE = "#5B5FC7";

const useStyles = makeStyles({
  section: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    width: "100%",
    maxWidth: "100%",
    marginTop: "8px",
  },
  fileList: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    width: "100%",
  },
  uploadCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    width: "100%",
    padding: "24px 16px",
    borderRadius: "12px",
    border: `1px dashed #D1D1D1`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
    cursor: "pointer",
    transition: "border-color 200ms ease, background-color 200ms ease, box-shadow 200ms ease, transform 200ms ease",
    textAlign: "center",
    ":hover": {
      borderColor: FLUENT_BLUE,
      backgroundColor: "#F5F5FF",
      boxShadow: "0 4px 12px rgba(91, 95, 199, 0.15)",
    },
    ":focus-visible": {
      outline: `2px solid ${FLUENT_BLUE}`,
      outlineOffset: "2px",
    },
    "@media (max-width: 640px)": {
      padding: "16px 12px",
    },
  },
  uploadCardCompact: {
    padding: "16px 12px",
  },
  uploadCardDragOver: {
    border: `2px solid ${FLUENT_BLUE}`,
    backgroundColor: "#EBEBFF",
    boxShadow: "0 4px 12px rgba(91, 95, 199, 0.2)",
  },
  uploadCardDisabled: {
    cursor: "not-allowed",
    opacity: 0.6,
    ":hover": {
      borderColor: "#D1D1D1",
      backgroundColor: tokens.colorNeutralBackground1,
      boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
    },
  },
  uploadIcon: {
    color: FLUENT_BLUE,
    width: "48px",
    height: "48px",
    transition: "transform 200ms ease",
    "@media (max-width: 640px)": {
      width: "32px",
      height: "32px",
    },
  },
  uploadIconDragOver: {
    transform: "scale(1.05)",
  },
  primaryText: {
    fontSize: "14px",
    fontWeight: 600,
    color: tokens.colorNeutralForeground1,
    lineHeight: "20px",
  },
  secondaryText: {
    fontSize: "13px",
    fontWeight: 400,
    color: FLUENT_BLUE,
    lineHeight: "18px",
  },
  supportedText: {
    fontSize: "12px",
    fontWeight: 400,
    color: "#616161",
    lineHeight: "16px",
    marginTop: "4px",
  },
  fileCard: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    flex: "0 0 auto",
    width: "auto",
    maxWidth: "min(100%, 260px)",
    boxSizing: "border-box",
    padding: "8px 10px 8px 12px",
    borderRadius: "10px",
    backgroundColor: tokens.colorNeutralBackground1,
    border: "1px solid #E0E0E0",
    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
    animationName: {
      from: { opacity: 0, transform: "translateY(4px)" },
      to: { opacity: 1, transform: "translateY(0)" },
    },
    animationDuration: "200ms",
    animationTimingFunction: "ease",
    animationFillMode: "both",
    ":hover": {
      borderColor: "#C5C5F7",
      boxShadow: "0 2px 6px rgba(91, 95, 199, 0.12)",
    },
    "@media (max-width: 640px)": {
      maxWidth: "100%",
      flex: "1 1 100%",
    },
  },
  fileCardUploading: {
    backgroundColor: "#F5F5FF",
    borderColor: "#C5C5F7",
    maxWidth: "min(100%, 320px)",
  },
  fileIcon: {
    flexShrink: 0,
    width: "24px",
    height: "24px",
    color: FLUENT_BLUE,
  },
  fileInfo: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "1px",
  },
  fileName: {
    fontSize: "13px",
    fontWeight: 600,
    color: tokens.colorNeutralForeground1,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    lineHeight: "18px",
  },
  fileMeta: {
    fontSize: "11px",
    color: "#616161",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    lineHeight: "14px",
  },
  fileActions: {
    display: "flex",
    alignItems: "center",
    gap: "0",
    flexShrink: 0,
    marginLeft: "2px",
  },
  actionButton: {
    minWidth: "28px",
    minHeight: "28px",
    padding: "0",
  },
  successIcon: {
    color: "#107C10",
    flexShrink: 0,
    width: "18px",
    height: "18px",
  },
  progressWrapper: {
    width: "100%",
    marginTop: "4px",
  },
  errorBlock: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  errorLabel: {
    color: "#D13438",
  },
});

export type AttachmentFileInfo = {
  inc_id?: number;
  name: string;
  filesize: number;
  blobdata: string;
};

export type UploadingFileInfo = {
  name: string;
  size: number;
};

type IncidentAttachmentSectionProps = {
  files: AttachmentFileInfo[];
  isDragOver: boolean;
  isUploading: boolean;
  uploadingFile: UploadingFileInfo | null;
  disabled: boolean;
  onBrowseClick: () => void;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onRemoveFile: (file: AttachmentFileInfo) => void;
  onViewFile: (file: AttachmentFileInfo) => void;
  showSizeError?: boolean;
  showTypeError?: boolean;
  showUploadError?: boolean;
  showLimitError?: boolean;
};

const FileKindIcon: React.FC<{ kind: AttachmentFileKind; className: string }> = ({
  kind,
  className,
}) => {
  switch (kind) {
    case "image":
      return <ImageRegular className={className} />;
    case "pdf":
      return <DocumentPdfRegular className={className} />;
    case "word":
      return <DocumentRegular className={className} />;
    default:
      return <DocumentRegular className={className} />;
  }
};

const IncidentAttachmentSection: React.FC<IncidentAttachmentSectionProps> = ({
  files,
  isDragOver,
  isUploading,
  uploadingFile,
  disabled,
  onBrowseClick,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onRemoveFile,
  onViewFile,
  showSizeError,
  showTypeError,
  showUploadError,
  showLimitError,
}) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const showUploadCard = files.length < 5 && !disabled;
  const isCompactUpload = files.length > 0;

  const handleUploadKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onBrowseClick();
    }
  };

  const renderUploadCard = () => {
    if (!showUploadCard) return null;

    return (
      <div
        id="fldAttachments"
        className={[
          styles.uploadCard,
          isCompactUpload ? styles.uploadCardCompact : "",
          isDragOver ? styles.uploadCardDragOver : "",
          disabled ? styles.uploadCardDisabled : "",
        ]
          .filter(Boolean)
          .join(" ")}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${t("attachmentDropPrimary")}. ${t("attachmentDropSecondary")}`}
        aria-dropeffect={isDragOver ? "copy" : undefined}
        onClick={() => {
          if (!disabled) onBrowseClick();
        }}
        onKeyDown={handleUploadKeyDown}
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
        <CloudArrowUp48Regular
          className={[
            styles.uploadIcon,
            isDragOver ? styles.uploadIconDragOver : "",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-hidden
        />
        <Text className={styles.primaryText}>{t("attachmentDropPrimary")}</Text>
        <Text className={styles.secondaryText}>
          {t("attachmentDropSecondary")}
        </Text>
        <Text className={styles.supportedText}>
          {t("attachmentSupportedTypes")}
        </Text>
      </div>
    );
  };

  const renderPendingCard = () => {
    if (!isUploading || !uploadingFile) return null;

    const kind = getAttachmentFileKind(uploadingFile.name);

    return (
      <div className={`${styles.fileCard} ${styles.fileCardUploading}`}>
        <FileKindIcon kind={kind} className={styles.fileIcon} />
        <div className={styles.fileInfo}>
          <Tooltip content={uploadingFile.name} relationship="label">
            <span className={styles.fileName}>{uploadingFile.name}</span>
          </Tooltip>
          <div className={styles.fileMeta}>
            <Spinner size="tiny" />
            <span>{t("attachmentUploading")}</span>
            <span>{formatFileSize(uploadingFile.size)}</span>
          </div>
          <div className={styles.progressWrapper}>
            <ProgressBar thickness="medium" />
          </div>
        </div>
      </div>
    );
  };

  const renderFileCard = (file: AttachmentFileInfo, index: number) => {
    const kind = getAttachmentFileKind(file.name);
    const canView = Boolean(file.blobdata);

    return (
      <div key={`${file.name}-${index}`} className={styles.fileCard}>
        <FileKindIcon kind={kind} className={styles.fileIcon} />
        <div className={styles.fileInfo}>
          <Tooltip content={file.name} relationship="label">
            <span className={styles.fileName}>{file.name}</span>
          </Tooltip>
          <div className={styles.fileMeta}>
            <span>{formatFileSize(file.filesize)}</span>
          </div>
        </div>
        {/* <CheckmarkCircle24Regular
          className={styles.successIcon}
          aria-label="Upload complete"
        /> */}
        <div className={styles.fileActions}>
          {/* {canView && (
            <Tooltip content={t("attachmentViewFile")} relationship="label">
              <Button
                className={styles.actionButton}
                appearance="subtle"
                size="small"
                icon={<Open24Regular />}
                aria-label={`${t("attachmentViewFile")} ${file.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onViewFile(file);
                }}
              />
            </Tooltip>
          )} */}
          <Tooltip content={t("attachmentRemoveFile")} relationship="label">
            <Button
              className={styles.actionButton}
              appearance="subtle"
              size="small"
              icon={<Dismiss24Regular />}
              aria-label={`${t("attachmentRemoveFile")} ${file.name}`}
              data-track-module="CreateIncident"
              data-track-action="Remove Attachment"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveFile(file);
              }}
            />
          </Tooltip>
        </div>
      </div>
    );
  };

  const hasErrors =
    showSizeError || showTypeError || showUploadError || showLimitError;
  const hasFiles = files.length > 0 || isUploading;

  // Avoid rendering an empty section that only adds margin and can
  // contribute to a few pixels of dialog overflow / phantom scroll.
  if (!hasFiles && !hasErrors) {
    return null;
  }

  return (
    <div className={styles.section}>
      {hasFiles && (
        <div className={styles.fileList}>
          {renderPendingCard()}
          {files.map((file, index) => renderFileCard(file, index))}
        </div>
      )}
      {/* {renderUploadCard()} */}
      {hasErrors && (
        <div className={styles.errorBlock}>
          {showSizeError && (
            <Label className={styles.errorLabel}>
              {t("yourAttachmentSizeExceedsTheAllowedLimit")}
            </Label>
          )}
          {showTypeError && (
            <Label className={styles.errorLabel}>
              {t("fileTypeNotSupported")}
            </Label>
          )}
          {showUploadError && (
            <Label className={styles.errorLabel}>
              {t("attachmentUploadFailed")}
            </Label>
          )}
          {showLimitError && (
            <Label className={styles.errorLabel}>
              {t("youHaveReachedAttachmentLimit")}
            </Label>
          )}
        </div>
      )}
    </div>
  );
};

export default IncidentAttachmentSection;
