import React from "react";
import { Dismiss16Regular, Image32Regular, Document24Regular } from "@fluentui/react-icons";

type IncidentMediaAttachmentType = {
  files: any[];
  onRemoveFileClick: (fileInfo) => {};
};

const isImageBlobdata = (blobdata: string): boolean =>
  typeof blobdata === "string" &&
  (blobdata.startsWith("data:image") || blobdata.startsWith("blob:"));

const AttachmentFile = (props: {
  details: any;
  removeFn: (fileInfo) => void;
}) => {
  const details = props.details;
  const isImage = isImageBlobdata(details?.blobdata);

  const onRemove = (fileDetails) => {
    props.removeFn(fileDetails);
  };

  return (
    <div id="attachment" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <div style={{ display: "flex", alignItems: "center", flex: 1 }}>
        {isImage ? (
          <Image32Regular style={{ marginBottom: "2px" }} />
        ) : (
          <Document24Regular style={{ marginBottom: "2px" }} />
        )}
        <label
          style={{
            fontSize: "14px",
            fontWeight: "600",
            color: "rgb(37,36,36)",
            marginLeft: "8px",
            marginTop: "8px",
          }}
        >
          {details.name.length > 20
            ? `${details.name.substring(0, 20)}...`
            : details.name}
        </label>
      </div>

      <Dismiss16Regular
        style={{ cursor: "pointer" }}
        aria-label={
          details?.name
            ? `Remove attachment ${details.name}`
            : "Remove attachment"
        }
        data-track-module="CreateIncident"
        data-track-action="Remove Attachment"
        onClick={() => onRemove(details)}
      />
    </div>
  );
};

const IncidentMediaAttachment: React.FC<IncidentMediaAttachmentType> = (
  prop,
) => {
  const displayFiles = prop?.files || [];

  return (
    <>
      {displayFiles &&
        displayFiles.length > 0 &&
        displayFiles.map((fileDetails: any, index: number) => {
          if (!fileDetails) {
            return null;
          }

          return (
            <AttachmentFile
              key={`${fileDetails.name}-${index}`}
              details={fileDetails}
              removeFn={prop.onRemoveFileClick}
            />
          );
        })}
    </>
  );
};

export default IncidentMediaAttachment;
