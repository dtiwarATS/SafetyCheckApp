// Default entry point for client scripts
// Automatically generated
// Please avoid from modifying to much...
import * as ReactDOM from "react-dom";
import * as React from "react";
export const render = (type: any, element: HTMLElement) => {
    ReactDOM.render(React.createElement(type, {}), element);
};
// Automatically added for the areYouSafeTab tab
export * from "./areYouSafeTab/AreYouSafeTab";
export * from "./areYouSafeTab/AreYouSafeTabConfig";
export * from "./areYouSafeTab/AreYouSafeTabRemove";
// Sign-in popup pages (auth-start.html / auth-end.html)
export { authStart, authEnd } from "./areYouSafeTab/service/apiAuth";
