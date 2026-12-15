/**
 * Dashboard Content Component
 * Extracted from DashboardNew.tsx lines 1627-1686
 * Handles main content area rendering
 */

import React from "react";
import { Button } from "react-bootstrap";
import { useAppContext } from "../context/AppContext";
import { useUserPermissions } from "../context/AppContext";
import { useLoadingStates } from "../context/AppContext";
import IncTab from "./IncTab";

import { Spinner } from "@fluentui/react-components";
import NeedAssistanceComp from "./NeedAssistance";
import { useTranslation } from "../utils/translations";
import { isAllowUsersToSendSosRequestForTeam } from "../utils/teamSosSettings";
import type { Incident } from "./Incident";

interface DashboardContentProps {
  app: any;
  userId: string;
  teamId: string;
  TenantId: boolean;
  UserTeamData: any[];
  userName: string;
  currentAssistanceData: any;
  needassistancetxt: any;
  sosRecipientNames?: string;
  showNeedAssistanceComment: boolean;
  showNSSpinner: boolean;
  showInstantNeedAssistanceMessage: boolean;
  showAssistanceRequestError?: boolean;
  setShowAssistanceRequestError?: (show: boolean) => void;
  onOpenGetStartedPanel?: () => void;
  updateUserResponse: (
    userResponse: any,
    cardType: string,
    teamId: string,
    incType: string,
    incId: any,
    resendContext?: {
      incTitle: string;
      createdByObject: any;
      notRespondedCount: number;
    },
  ) => void;
}

const DashboardContent: React.FC<DashboardContentProps> = ({
  app,
  userId,
  teamId,
  TenantId,
  UserTeamData,
  userName,
  currentAssistanceData,
  needassistancetxt,
  sosRecipientNames = "",
  showNeedAssistanceComment,
  showNSSpinner,
  showInstantNeedAssistanceMessage,
  showAssistanceRequestError,
  setShowAssistanceRequestError,
  onOpenGetStartedPanel,
  updateUserResponse,
}) => {
  const { state } = useAppContext();
  const { isAdminUser } = useUserPermissions();
  const { isIncidentListLoading, isAssistanceDataLoading } = useLoadingStates();
  const { t } = useTranslation();

  const allowUsersToSendSosRequest = isAllowUsersToSendSosRequestForTeam(
    UserTeamData,
    teamId,
    state
  );

  return (
    <>
      {state.needAssistance ? (
        <div
          style={{
            flex: "1 1 0%",
            minHeight: 0,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            width: "100%",
          }}
        >
          {/* {isAssistanceDataLoading && (
            <div className="text-center p-3">
              <Spinner
                size="large"
                label={t("loading")}
                style={{
                  position: "absolute",
                  right: "50px",
                  top: "50px",
                  bottom: "50px",
                  left: "50px",
                }}
              />
            </div>
          )} */}
          <NeedAssistanceComp
            currentAssistanceData={currentAssistanceData}
            userId={userId}
            showComment={true}
            needassistancetxt={needassistancetxt}
            sosRecipientNames={sosRecipientNames}
            showNeedAssistanceComment={showNeedAssistanceComment}
            teamid={teamId}
            showNSSpinner={showNSSpinner}
            showInstantNeedAssistanceMessage={showInstantNeedAssistanceMessage}
            showAssistanceRequestError={showAssistanceRequestError}
            setShowAssistanceRequestError={setShowAssistanceRequestError}
          />
        </div>
      ) : (
        <div
          style={{
            flex: "1 1 0%",
            minHeight: 0,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            width: "100%",
          }}
        >
          {isIncidentListLoading ? (
            <div className="text-center p-3">
              <Spinner
                size="large"
                label={t("loading")}
                style={{
                  position: "absolute",
                  right: "50px",
                  top: "50px",
                  bottom: "50px",
                  left: "50px",
                }}
              />
            </div>
          ) : (
            <>
              {/* Show IncTab for all users - non-admin users will only see SOS Requests tab
                  Admin users see all tabs, non-admin users see only SOS Requests tab */}
              <IncTab
                app={app}
                incidentData={(state.incidentList || []) as unknown as Incident[]}
                updateUserResponse={updateUserResponse}
                defaultIncTab={state.defaultIncTab}
                AllUserAssistanceData={state.allUserAssistanceData}
                TenantId={TenantId}
                userId={userId}
                UserTeamData={UserTeamData}
                userName={userName}
                hideIncidentList={state.hideNewCreateIncidentForm}
                teamId={teamId}
                showAssistanceRequestError={showAssistanceRequestError}
                setShowAssistanceRequestError={setShowAssistanceRequestError}
                allowUsersToSendSosRequest={allowUsersToSendSosRequest}
                onOpenGetStartedPanel={onOpenGetStartedPanel}
              />
            </>
          )}
        </div>
      )}
    </>
  );
};

DashboardContent.displayName = "DashboardContent";

export default DashboardContent;
