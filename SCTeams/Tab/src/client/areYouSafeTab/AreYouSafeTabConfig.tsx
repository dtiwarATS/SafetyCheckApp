import * as React from "react";
import { Provider, Flex, Header, Input } from "@fluentui/react-northstar";
import { useState, useEffect, useRef } from "react";
import { useTeams } from "msteams-react-base-component";
import { app, pages } from "@microsoft/teams-js";
import msteasm from "./img/msTeam.png";
import { GlobalUserActivityProvider } from "../analytics/GlobalUserActivityProvider";
import { TeamsFluentThemeProvider } from "./theme/teamsFluentTheme";

/**
 * Implementation of AreYouSafe? configuration page
 */
export const AreYouSafeTabConfig = () => {
  const [{ inTeams, theme, context }] = useTeams({});
  const [text, setText] = useState<string>();
  const [teamsThemeName, setTeamsThemeName] = useState<string | undefined>(
    () => context?.app?.theme,
  );
  const entityId = useRef("");

  const onSaveHandler = (saveEvent: pages.config.SaveEvent) => {
    const host = "https://" + window.location.host;
    pages.config
      .setConfig({
        contentUrl:
          host +
          "/areYouSafeTab/?name={loginHint}&tenant={tid}&group={groupId}&theme={theme}",
        websiteUrl:
          host +
          "/areYouSafeTab/?name={loginHint}&tenant={tid}&group={groupId}&theme={theme}",
        suggestedDisplayName: "Safety Check",
        removeUrl: host + "/areYouSafeTab/remove.html?theme={theme}",
        entityId: entityId.current,
      })
      .then(() => {
        try {
          // Persist that this tab was configured (installed in a Team context)
          localStorage.setItem("safetyBot_installedInTeam", "1");
        } catch {
          // Ignore storage failures (e.g., blocked storage)
        }
        saveEvent.notifySuccess();
      });
  };

  useEffect(() => {
    if (context) {
      setText(context.page.id);
      entityId.current = context.page.id;
      if (context.app?.theme) {
        setTeamsThemeName(context.app.theme);
      }
      pages.config.registerOnSaveHandler(onSaveHandler);
      pages.config.setValidityState(true);
      app.notifySuccess();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context]);

  useEffect(() => {
    app.registerOnThemeChangeHandler((nextTheme) => {
      setTeamsThemeName(nextTheme);
    });
  }, []);

  return (
    <TeamsFluentThemeProvider themeName={teamsThemeName}>
    <GlobalUserActivityProvider
      userId={context?.user?.id ?? null}
      teamId={context?.team?.internalId ?? null}
      tenantId={context?.user?.tenant?.id ?? undefined}
      moduleName="AreYouSafeTabConfig"
    >
      <Provider theme={theme}>
        <Flex fill={true}>
          <Flex.Item>
            <div>
              <img src={msteasm} alt="" />
            </div>
          </Flex.Item>
        </Flex>
      </Provider>
    </GlobalUserActivityProvider>
    </TeamsFluentThemeProvider>
  );
};
