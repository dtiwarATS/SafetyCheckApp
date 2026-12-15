/* eslint-disable multiline-ternary */
/* eslint-disable indent */
import * as React from "react";
import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import Style from "./dashboard.module.css";
import { tabConfig } from "./tabConfig";

export function DashboardTitle(prop) {
  return (
    <div className={Style.mainContainer}>
      <div className={Style.dashboardIncTitle}>Test Inc Title</div>
      <div className={Style.infoContainer}>
        <div>
          <span>
            <b>Status: </b>
          </span>
          <span className={Style.greenText}>In progress</span>
        </div>
        <div>
          <span>
            <b>Created by: John Smith</b>
          </span>
        </div>
        <div>
          <span>
            <b>Started on: June 29th, 2022</b>
          </span>
        </div>
        <div>
          <span>
            <b>Duration: 8W</b>
          </span>
        </div>
      </div>
      <div>
        <div className={Style.dashboardCard}>
          <div className={Style.response}>Need Assistance</div>
          <div className={Style.responseCount}>
            <span className={Style.redText}>7</span>
          </div>
        </div>
        <div className={Style.dashboardCard}>
          <div className={Style.response}>Not Responded</div>
          <div className={Style.responseCount}>
            <span className={Style.orangeText}>20</span>
          </div>
        </div>
        <div className={Style.dashboardCard}>
          <div className={Style.response}>I am safe</div>
          <div className={Style.responseCount}>
            <span className={Style.greenText}>20</span>
          </div>
        </div>
        <div className={Style.dashboardCard}>
          <div className={Style.response}>Response rate</div>
          <div className={Style.responseCount}>
            <span className={Style.blueText}>25%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/*
import * as React from "react";
import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import Style from "./dashboard.module.css";
import { tabConfig } from "./tabConfig";

export function DataFetching(prop) {
  console.log(prop.teamId);
  const [allIncData, setAllIncData] = useState([]);
  // const teamId: string = prop.teamId;
  const teamId: string = tabConfig.isDevEnv ? tabConfig.teamId : prop.teamId; // Only use for development
  const userId: string = prop.userId;

  let url: string = "";
  if (teamId != null) {
    url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllIncDataByTeamId/?teamId=${teamId}`;
  } else if (userId != null) {
    url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllIncDataByUserId/?userId=${userId}`;
  }

  useEffect(() => {
    if (url !== "") {
      axios
        .get(url)
        .then((res) => {
          console.log(res);
          setAllIncData(res.data);
        })
        .catch((err) => {
          console.log(err);
        });
    }
  }, [url]);

  const sortMembers = (members) => {
    const result = {
      membersSafe: [],
      membersUnsafe: [],
      membersNotResponded: []
    };

    members.forEach((m: any) => {
      const { userName, response, responseValue } = m;

      if (response === "na" || response === false) {
        result.membersNotResponded.push(userName);
      } else if (response === true) {
        if (responseValue === true) {
          result.membersSafe.push(userName);
        } else if (responseValue === false || responseValue == null) {
          result.membersUnsafe.push(userName);
        }
      }
    });

    return result;
  };

  const IncTitleComp = (prop) => {
    const incNum: number = Number(prop.incNum) + 1;
    return (
      <div>
        <h3>
          {incNum}. {prop.incTitle}
        </h3>
      </div>
    );
  };

  const StatusComp = (prop) => {
    const members: any = prop.members;
    return (
      <div>
        <div className={[Style.circle, Style.redCircle].join(" ")}></div>
        <span>Need Assistance: {members.membersUnsafe.length}</span>
        <span> | </span>
        <div className={[Style.circle, Style.yellowCircle].join(" ")}></div>
        <span>Not responded: {members.membersNotResponded.length}</span>
        <span> | </span>
        <div className={[Style.circle, Style.greenCircle].join(" ")}></div>
        <span>Safe: {members.membersSafe.length}</span>
      </div>
    );
  };

  const showIncDetails = (detailsDivId, btnShowId, btnHideId) => {
    const divDetails = document.getElementById(detailsDivId);
    if (divDetails != null) {
      divDetails.style.display = "block";
    }
    const btnShowDashboard = document.getElementById(btnShowId);
    if (btnShowDashboard != null) {
      btnShowDashboard.style.display = "none";
    }
    const btnHideDashboard = document.getElementById(btnHideId);
    if (btnHideDashboard != null) {
      btnHideDashboard.style.display = "inline-block";
    }
  };

  const hideIncDetails = (detailsDivId, btnShowId, btnHideId) => {
    const divDetails = document.getElementById(detailsDivId);
    if (divDetails != null) {
      divDetails.style.display = "none";
    }
    const btnShowDashboard = document.getElementById(btnShowId);
    if (btnShowDashboard != null) {
      btnShowDashboard.style.display = "inline-block";
    }
    const btnHideDashboard = document.getElementById(btnHideId);
    if (btnHideDashboard != null) {
      btnHideDashboard.style.display = "none";
    }
  };

  const DetailedResponseComp = (prop) => {
    const inc = prop.inc;
    const members = prop.members;
    const detailsDivId = prop.detailsDivId;
    const style = { display: "none" };
    return (
      <div
        id={detailsDivId}
        className={[Style.displaynone, Style.dashboardDetailsResponse].join(
          " "
        )}
      >
        <div className={[Style.circle, Style.redCircle].join(" ")}></div>
        <span>Need Assistance: {members.membersUnsafe.length}</span>
        <div>{members.membersUnsafe}</div>
        <div className={[Style.circle, Style.yellowCircle].join(" ")}></div>
        <span>Not responded: {members.membersNotResponded.length}</span>
        <div>{members.membersNotResponded}</div>
        <div className={[Style.circle, Style.greenCircle].join(" ")}></div>
        <span>Safe: {members.membersSafe.length}</span>
        <div>{members.membersSafe}</div>
      </div>
    );
  };

  const ActionBtnComp = (prop) => {
    const inc = prop.inc;
    const members = prop.members;
    const detailsDivId = `divIncDetails-${inc.incId}`;
    const btnShowId = `btnShowDashboard-${inc.incId}`;
    const btnHideId = `btnHideDashboard-${inc.incId}`;
    return (
      <div>
        <div>
          <button
            id={btnShowId}
            className={Style.dashboardbutton}
            onClick={() => {
              showIncDetails(detailsDivId, btnShowId, btnHideId);
            }}
          >
            Show Details
          </button>
          <button
            id={btnHideId}
            className={[Style.dashboardbutton, Style.displaynone].join(" ")}
            onClick={() => {
              hideIncDetails(detailsDivId, btnShowId, btnHideId);
            }}
          >
            Hide Details
          </button>
        </div>
        <>
          <DetailedResponseComp
            inc={inc}
            members={members}
            detailsDivId={detailsDivId}
          />
        </>
      </div>
    );
  };

  const DashboardComp = (prop) => {
    const inc = prop.inc;
    const incNum = prop.incNum;
    const members = sortMembers(inc.members);

    return (
      <div key={incNum} className={Style.dashboardCard}>
        <IncTitleComp incTitle={inc.incTitle} incNum={incNum} />
        <StatusComp members={members} />
        <ActionBtnComp inc={inc} members={members} />
      </div>
    );
  };

  return (
    <div>
      {allIncData?.length ? (
        <>
          <h2>Incident List</h2>
          <div>
            {allIncData.map((inc: any, i) => (
              <>
                <DashboardComp inc={inc} incNum={i} />
              </>
            ))}
          </div>
        </>
      ) : (
        <h2>No incidents are available</h2>
      )}
    </div>
  );
}
 */
