import { tokens } from "@fluentui/react-components";
import React, { useState, useEffect } from "react";
import { Button, Modal } from "react-bootstrap";
import * as Icon from "react-bootstrap-icons";
import { Image32Regular, Dismiss16Regular } from "@fluentui/react-icons";
type IncidentMediaAttachmentType = {
  files: any[];
  onRemoveFileClick: (fileInfo) => {};
};

const IncidentMediaAttachment: React.FC<IncidentMediaAttachmentType> = (
  prop
) => {
  const ImageFile = (props) => {
    let details = props.details;
    const [isShown, setIsShown] = useState(false);
    const onRemove = (fileDetails) => {
      setIsShown(false);
      props.removeFn(fileDetails);
    };
    return (
      <div
        style={{ float: "left", margin: "10px", position: "relative" }}
        onMouseEnter={() => setIsShown(true)}
        onMouseLeave={() => setIsShown(false)}
      >
        <div className="dvImg">
          <img
            src={details.blobdata}
            style={{ height: "120px" }}
            alt={details?.name ? `Attachment: ${details.name}` : "Attachment preview"}
          />
        </div>
        {isShown && (
          <div
            id="dvRemove"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              height: "100%",
              width: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "end",
              opacity: "0.7",
              backgroundColor: "black",
            }}
          >
            <button
              type="button"
              onClick={() => onRemove(details)}
              style={{
                cursor: "pointer",
                opacity: "1",
                textAlign: "center",
                padding: "5px",
                backgroundColor: tokens.colorNeutralBackground1,
                width: "100%",
                fontWeight: "600",
                color: tokens.colorNeutralForeground1,
                border: "none",
              }}
              aria-label={
                details?.name
                  ? `Remove attachment ${details.name}`
                  : "Remove attachment"
              }
            >
              <Icon.Trash aria-hidden="true" className="bi bi-trash" /> Remove Attachment
            </button>
          </div>
        )}
      </div>
    );
  };

  console.log("HIIIIIIIIIIIIIIIIIIIIII");

  const displayFiles = prop?.files || [];
  console.log({ displayFiles });

  return (
    <>
      {displayFiles && displayFiles.length > 0 && (
        displayFiles.map((fileDetails: any) => {
          console.log({ fileDetails });

          if (!fileDetails) {
            return <></>;
          } else {
            return (
              <ImageFile
                details={fileDetails}
                removeFn={prop.onRemoveFileClick}
              ></ImageFile>
            );
          }
        })
      )}
    </>
  );
};

export default IncidentMediaAttachment;
