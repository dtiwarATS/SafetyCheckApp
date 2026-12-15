import React from "react";
import {
  tokens,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
} from "@fluentui/react-components";
import { Dismiss20Regular, Info16Regular } from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import type { FieldTranslationGroup } from "../utils/messageTranslation";

export interface TranslationPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fieldGroups: FieldTranslationGroup[];
  languageCount: number;
}

const TranslationPreviewModal: React.FC<TranslationPreviewModalProps> = ({
  open,
  onOpenChange,
  fieldGroups,
  languageCount,
}) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={(_, data) => onOpenChange(data.open)}>
      <DialogSurface
        style={{
          maxWidth: "640px",
          borderRadius: "8px",
          boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
        }}
      >
        <DialogBody>
          <DialogTitle
            style={{
              fontWeight: 700,
              fontSize: "18px",
              color: tokens.colorNeutralForeground1,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            {t("translationPreview")}
            <Button
              appearance="subtle"
              icon={<Dismiss20Regular />}
              onClick={() => onOpenChange(false)}
              aria-label={t("close")}
            />
          </DialogTitle>
          <DialogContent style={{ paddingTop: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                padding: "12px 14px",
                marginBottom: "16px",
                backgroundColor: "#E1F5FE",
                borderRadius: "6px",
                fontSize: "13px",
                lineHeight: 1.5,
                color: "#242424",
              }}
            >
              <Info16Regular style={{ flexShrink: 0, marginTop: "2px", color: "#242424" }} />
              <span>
                {t("translationPreviewBanner").replace(
                  "{count}",
                  String(languageCount),
                )}
              </span>
            </div>

            <div
              style={{
                maxHeight: "min(60vh, 480px)",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "20px",
              }}
            >
              {fieldGroups.map((group) => (
                <div key={group.fieldKey}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: tokens.colorNeutralForeground1,
                      marginBottom: "10px",
                    }}
                  >
                    {group.fieldLabel}
                  </div>

                  <div style={{ marginBottom: "12px" }}>
                    <div
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: tokens.colorNeutralForeground2,
                        letterSpacing: "0.5px",
                        marginBottom: "8px",
                      }}
                    >
                      {t("originalEnglish")}
                    </div>
                    <div
                      style={{
                        padding: "12px 14px",
                        backgroundColor: tokens.colorNeutralBackground3,
                        border: "1px solid " + tokens.colorNeutralStroke1,
                        borderRadius: "6px",
                        fontSize: "14px",
                        lineHeight: 1.5,
                        color: tokens.colorNeutralForeground1,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {group.originalText}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    {group.entries.map((entry) => (
                      <div
                        key={`${group.fieldKey}-${entry.languageCode}`}
                        style={{
                          padding: "12px 14px",
                          border: "1px solid " + tokens.colorNeutralStroke1,
                          borderRadius: "6px",
                          backgroundColor: tokens.colorNeutralBackground1,
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 8px",
                            marginBottom: "8px",
                            fontSize: "11px",
                            fontWeight: 600,
                            color: "#5b5fc7",
                            backgroundColor: "#f0f0ff",
                            borderRadius: "4px",
                            letterSpacing: "0.5px",
                          }}
                        >
                          {entry.languageLabel}
                        </span>
                        {entry.error ? (
                          <div
                            style={{
                              fontSize: "14px",
                              color: "#a4262c",
                              lineHeight: 1.5,
                            }}
                          >
                            {t("translationNotAvailable")}
                          </div>
                        ) : (
                          <div
                            style={{
                              fontSize: "14px",
                              lineHeight: 1.5,
                              color: tokens.colorNeutralForeground1,
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {entry.displayText || entry.text}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={() => onOpenChange(false)}>
              {t("closePreview")}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default TranslationPreviewModal;
