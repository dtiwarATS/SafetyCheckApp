import React, { useState } from "react";
import ProgressBar from "react-bootstrap/ProgressBar";

type progressBarType = {
  now: number;
  messageCount: number;
  deliveredMessageCount: number;
};
export const ProgressBarComp: React.FC<progressBarType> = (prop) => {
  return (
    <>
      <br />
      <ProgressBar now={prop.now} animated={false} />
      <div className="textAlignRight">
        <span>
          {prop.deliveredMessageCount}/{prop.messageCount}
        </span>
      </div>
    </>
  );
};
