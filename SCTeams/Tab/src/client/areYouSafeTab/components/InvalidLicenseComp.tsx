import React, { useEffect, useState, useContext } from "react";
import { Alert } from "react-bootstrap";
export const InvalidLicenseComp: React.FC<any> = (props) => {
  const botUserInfoObj = props.botUserInfoObj;
  return (
    <div>
      <Alert variant="warning" style={{ marginRight: "8px" }}>
        {console.log({
          botUserInfoObj,
          isTrialExpired: botUserInfoObj?.userLicenseDetails?.isTrialExpired,
          previousSubscriptionType:
            botUserInfoObj?.userLicenseDetails?.previousSubscriptionType,
        })}
        {botUserInfoObj?.userLicenseDetails?.isTrialExpired === true &&
        botUserInfoObj?.userLicenseDetails?.previousSubscriptionType == 2 ? (
          <div>
            <p>
              Hello <b>{botUserInfoObj?.user_name}</b>,
            </p>
            <p>
              Your license has been deactivated since the <b>Safety Check </b>{" "}
              bot free trial period for your{" "}
              <b>{botUserInfoObj?.userLicenseDetails.teamName}</b> team has
              ended. Please contact your admin{" "}
              <b>{botUserInfoObj?.userLicenseDetails.adminUsrName}</b> to
              upgrade to a premium subscription plan.
            </p>
            <p>
              With Gratitude,
              <br />
              Team Safety Check
            </p>
          </div>
        ) : (
          <div>
            <p>
              Hello <b>{botUserInfoObj?.user_name}</b>,
            </p>
            <p>
              You do not have the <b>Safety Check </b> bot license assigned for
              your <b>{botUserInfoObj?.userLicenseDetails.teamName}</b>. Please
              contact your admin{" "}
              <b>{botUserInfoObj?.userLicenseDetails.adminUsrName}</b> to assign
              you the license.
            </p>
            <p>
              With Gratitude,
              <br />
              Team Safety Check
            </p>
          </div>
        )}
      </Alert>
    </div>
  );
};
