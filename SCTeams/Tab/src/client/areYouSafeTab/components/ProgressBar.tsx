import { ProgressBar } from "@fluentui/react-components";
import React, { useState } from "react";

type progressBarType = {
  max: number;
  messageCount: number;
  deliveredMessageCount: number;
};
export const ProgressBarCompUI: React.FC<progressBarType> = (prop) => {
  return (
    <>
      <br />
      <ProgressBar max={prop.max} thickness="large" />
      <div className="textAlignRight">
        <span>
          {prop.deliveredMessageCount}/{prop.messageCount}
        </span>
      </div>
    </>
  );
};
