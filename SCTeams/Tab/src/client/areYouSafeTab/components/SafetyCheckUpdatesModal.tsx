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
import { useTranslation } from "../utils/translations";
import { SAFETY_CHECK_UPDATES } from "../safetyCheckUpdates";

export interface SafetyCheckUpdatesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Matches banner “what’s new” styling; light surface for the changelog dialog. */
const MODAL_SURFACE_BG = "#E1F5FE";

export const SafetyCheckUpdatesModal: React.FC<SafetyCheckUpdatesModalProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useTranslation();

  return (
    <Dialog
      open={open}
      onOpenChange={(_, data) => onOpenChange(data.open)}
    >
      <DialogSurface
        style={{
          maxWidth: "600px",
          borderRadius: "8px",
          boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
          //backgroundColor: MODAL_SURFACE_BG,
        }}
      >
        <DialogBody>
          <DialogTitle
            style={{ fontWeight: 700, fontSize: "18px", color: tokens.colorNeutralForeground1 }}
          >
            {t("safetyCheckUpdatesModalTitle")}
          </DialogTitle>
          <DialogContent
            style={{
              maxHeight: "min(60vh, 400px)",
              overflowY: "auto",
              paddingTop: "8px",
            }}
          >
            <ul
              style={{
                margin: 0,
                paddingLeft: "20px",
                color: tokens.colorNeutralForeground1,
                fontSize: "14px",
                lineHeight: 1.6,
              }}
            >
              {SAFETY_CHECK_UPDATES.map((item, index) => (
                <li key={index} style={{ marginBottom: "16px" }}>
                  <div>{t(item.translationKey)}</div>
                </li>
              ))}
            </ul>
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={() => onOpenChange(false)}>
              {t("close")}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default SafetyCheckUpdatesModal;
