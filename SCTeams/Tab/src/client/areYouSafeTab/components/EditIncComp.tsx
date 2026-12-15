import React, { useState, useRef, useContext } from "react";
import { EditRegular } from "@fluentui/react-icons";
import { Button } from "@fluentui/react-components";
import { DashboardContext } from "../DashboardNew";

type EditIncCompType = {
  incId: number;
  incTypeId: number;
  status: string;
};

const EditIncComp: React.FC<EditIncCompType> = (props) => {
  const dashboardCtx = useContext(DashboardContext);

  const editInc = () => {
    if (
      dashboardCtx &&
      dashboardCtx.openCreateIncModel &&
      typeof dashboardCtx.openCreateIncModel === "function"
    ) {
      dashboardCtx.openCreateIncModel(
        true,
        false,
        props.incId,
        props.incTypeId,
        true
      );
    }
  };

  return (
    <>
      <Button
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
        }}
        appearance="subtle"
        data-incid={props.incId}
        onClick={(event) => {
          editInc();
        }}
        icon={<EditRegular />}
        disabled={props.status == "Closed" ? true : false}
      >
        {/* <EditRegular style={{ fontSize: "18px", margin: "5px" }} /> */}
        {/* <span style={{ marginRight: "34px" }}>Edit</span> */}
      </Button>
    </>
  );
};

export default EditIncComp;
