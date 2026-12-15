import React from "react";
import { APP_NAME, APP_LOGO_URL } from "../format";
import { AccountMenu } from "./AccountMenu";

/** Page frames: a fixed header (title + signed-in account) and a scrolling content area. */
export const PageLayout = (props) => {
  return (
    <div className="tb-app">
      <header className="tb-header">
        <div className="tb-header-title">
          <img className="tb-header-logo" src={APP_LOGO_URL} alt="" />
          <h1>Manage {APP_NAME} Subscription</h1>
        </div>
        <AccountMenu />
      </header>
      <main className="tb-shell">{props.children}</main>
    </div>
  );
};
