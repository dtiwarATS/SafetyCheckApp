import React, { useState, useRef, useContext } from "react";
import { Copy24Regular } from "@fluentui/react-icons";
import { Button, Tooltip } from "@fluentui/react-components";
import { DashboardContext } from "../DashboardNew";
import { useTranslation } from "../utils/translations";

type copyIncProp = {
  incId: number;
  incTypeId: number;
  status: string;
};

const CopyIncComp: React.FC<copyIncProp> = (props) => {
  const dashboardCtx = useContext(DashboardContext);
  const { t } = useTranslation();

  const copyInc = () => {
    console.log(dashboardCtx);
    if (
      dashboardCtx &&
      dashboardCtx.openCreateIncModel &&
      typeof dashboardCtx.openCreateIncModel === "function"
    ) {
      dashboardCtx.openCreateIncModel(true, true, props.incId, props.incTypeId);
    }
  };

  return (
    <>
      <Tooltip content={t("copy")} relationship="label">
        <Button
          className="incopybtn"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
          }}
          data-incid={props.incId}
          appearance="subtle"
          aria-label={t("copy")}
          onClick={(event) => {
            copyInc();
          }}
          icon={<Copy24Regular />}
        ></Button>
      </Tooltip>
    </>
  );
};

export default CopyIncComp;
