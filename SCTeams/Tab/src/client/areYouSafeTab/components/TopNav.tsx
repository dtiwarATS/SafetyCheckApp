import React, { useEffect, useState } from "react";
import Breadcrumb from "react-bootstrap/Breadcrumb";

type TopNavType = {
  handleDashboardView: (activeNav: string) => void;
  activeNav: string;
};

const TopNav: React.FC<TopNavType> = (prop) => {
  console.log("top nav");

  const activateNav = (navToActivate: string) => {
    prop.handleDashboardView(navToActivate);
  };

  return (
    <Breadcrumb>
      <Breadcrumb.Item
        active={prop.activeNav == "dashboard"}
        onClick={() => activateNav("dashboard")}
      >
        Dashboard
      </Breadcrumb.Item>
      <Breadcrumb.Item
        active={prop.activeNav == "needAssistance"}
        onClick={() => activateNav("needAssistance")}
      >
        Need Assistance
      </Breadcrumb.Item>
    </Breadcrumb>
  );
};
export default TopNav;
