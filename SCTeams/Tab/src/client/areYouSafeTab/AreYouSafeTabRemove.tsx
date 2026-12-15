import * as React from "react";
import { Provider, Flex, Text, Header } from "@fluentui/react-northstar";
import { useEffect, useState } from "react";
import { useTeams } from "msteams-react-base-component";
import { app } from "@microsoft/teams-js";
import { GlobalUserActivityProvider } from "../analytics/GlobalUserActivityProvider";
import { TeamsFluentThemeProvider } from "./theme/teamsFluentTheme";

/**
 * Implementation of AreYouSafe? remove page
 */
export const AreYouSafeTabRemove = () => {
  const [{ inTeams, theme, context }] = useTeams();
  const [teamsThemeName, setTeamsThemeName] = useState<string | undefined>(
    () => context?.app?.theme,
  );

  useEffect(() => {
    if (inTeams === true) {
      app.notifySuccess();
    }
  }, [inTeams]);

  useEffect(() => {
    if (context?.app?.theme) {
      setTeamsThemeName(context.app.theme);
    }
  }, [context?.app?.theme]);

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
      moduleName="AreYouSafeTabRemove"
    >
      <Provider theme={theme} style={{ textAlign: "center" }}>
        <Flex fill={true} styles={{ display: "block" }}>
          <Flex.Item>
            <div>
              {/* <Header content="Sorry to see you go! Your AreYouSafe tab will be  removed" /> */}
              <Text
                style={{
                  fontSize: "18px",
                  color: "rgb(1, 144, 247)",
                  fontWeight: "700",
                }}
                content="Sorry to see you go! Your Safety Check tab will be  removed"
              />
            </div>
          </Flex.Item>
        </Flex>
      </Provider>
    </GlobalUserActivityProvider>
    </TeamsFluentThemeProvider>
  );
};
