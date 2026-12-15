const { json } = require("body-parser");
const { getCron, addMinutes } = require("../lib/utility");
const MailServer = require("../lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", true);
const apiObj = {
 apiUrl: process.env.API_END_POINT,

  // apiUrl: "http://localhost:5131",
  async InsertNewRegistrationData(eventObject, JSONresponse) {
    let res = "false";
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      var raw = JSON.stringify(eventObject);

      var requestOptions = {
        method: "PATCH",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };
      await fetch(this.apiUrl + "/company", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          console.log(result);
          res = result;
        })
        .catch((error) => {
          console.log("error in new Installation ", error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred while saving new registration data.`,
          );
        });
      return res;
    } catch (err) {
      console.log("error in new Installation ", err);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving new registration data.`,
      );
    }
    return res;
  },
  async getCompaniesData(teamId, userId) {
    try {
      var data = {};
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      // teamLevel=true: the API returns the team's newest install row no matter which user asks,
      // plus installerIds (every admin who installed the app). Teams with several install rows
      // used to get a different row per user, so settings differed per admin and saves were skipped.
      var req = await fetch(
        this.apiUrl +
          "/company?teamId=" +
          teamId +
          "&userId=" +
          userId +
          "&teamLevel=true",
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          data = JSON.parse(result);
          if (data.superUsers == "") data.superUsers = [];
          if (typeof data.superUsers == "string") {
            data.superUsers = JSON.parse(data.superUsers);
          }
          data.installerIds =
            typeof data.installerIds == "string" && data.installerIds.length
              ? data.installerIds.split(",").filter((id) => id)
              : data.user_id
                ? [data.user_id]
                : [];
        })
        .catch((error) => {
          console.log("Get Company Details error:" + { error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
          data = {};
        });
    } catch (error) {
      console.log("Get Company Details error:" + { error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return data;
  },
  async getAllCompaniesData() {
    try {
      var data = {};
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var req = await fetch(this.apiUrl + "/company/all", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          data = JSON.parse(result);
          if (data.superUsers == "") data.superUsers = [];
          if (typeof data.superUsers == "string") {
            data.superUsers = JSON.parse(data.superUsers);
          }
        })
        .catch((error) => {
          console.log("Get Company Details error:" + { error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
          data = {};
        });
    } catch (error) {
      console.log("Get Company Details error:" + { error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return data;
  },
  async getTeamsForReminders() {
    try {
      const response = await fetch(this.apiUrl + "/company/forReminders", {
        method: "GET",
        redirect: "follow",
      });

      const result = await response.text();

      if (!response.ok) {
        const preview = (result || "").substring(0, 200);
        console.log(
          "getTeamsForReminders Error: HTTP",
          response.status,
          preview,
        );
        errorNotifyMailServer.sendEmail(
          `HTTP ${response.status}: ${preview}`,
          "",
          "",
          `An error occurred get company data.`,
        );
        return [];
      }

      if (!result || result.trim() === "") {
        return [];
      }

      // Non-JSON bodies (e.g. Azure "The service is unavailable.")
      if (result.trim().startsWith("<") || !/^[\[{]/.test(result.trim())) {
        const preview = result.substring(0, 200);
        console.log(
          "getTeamsForReminders Error: non-JSON response:",
          preview,
        );
        errorNotifyMailServer.sendEmail(
          `Non-JSON response from /company/forReminders. Preview: ${preview}`,
          "",
          "",
          `An error occurred get company data.`,
        );
        return [];
      }

      try {
        const data = JSON.parse(result);
        return Array.isArray(data) ? data : [];
      } catch (parseError) {
        console.log(
          "getTeamsForReminders Error: JSON parse failed",
          parseError,
        );
        console.log("Response was:", result.substring(0, 500));
        errorNotifyMailServer.sendEmail(
          `JSON parse error: ${parseError.message}. Response: ${result.substring(0, 500)}`,
          "",
          "",
          `An error occurred get company data.`,
        );
        return [];
      }
    } catch (error) {
      console.log("getTeamsForReminders Error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
      return [];
    }
  },
  // ============================================================================
  // 1. GET TEAMS FROM INSTALLATION TABLE
  // ============================================================================
  async getAllTeams() {
    try {
      let data = {};

      await fetch(this.apiUrl + "/company/getAll", {
        method: "GET",
        redirect: "follow",
      })
        .then((response) => response.text())
        .then((result) => {
          if (result) data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("Get All Teams Error:", error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            "Error fetching team list.",
          );
          data = {};
        });

      return data;
    } catch (error) {
      console.log("Get All Teams Error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        "Error fetching team list.",
      );
      return {};
    }
  },

  // ============================================================================
  // 2. INSERT / UPDATE CHANNEL
  // ============================================================================
  async insertOrUpdateChannel(channelData) {
    try {
      let data = [];

      const response = await fetch(
        this.apiUrl + "/company/insertOrUpdateChannel",
        {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(channelData),
        },
      );

      // Check if response is OK
      if (!response.ok) {
        const errorText = await response.text();
        console.log(
          "Channel Insert/Update Error: HTTP",
          response.status,
          errorText,
        );
        errorNotifyMailServer.sendEmail(
          `HTTP ${response.status}: ${errorText}`,
          "",
          "",
          "Error inserting or updating channel.",
        );
        return [];
      }

      const result = await response.text();

      // Check if result is empty or not valid JSON
      if (!result || result.trim() === "") {
        console.log("Channel Insert/Update Error: Empty response");
        return [];
      }

      // Check if result starts with < (likely HTML error page)
      if (result.trim().startsWith("<")) {
        console.log(
          "Channel Insert/Update Error: Received HTML instead of JSON",
        );
        console.log("Response preview:", result.substring(0, 200));
        errorNotifyMailServer.sendEmail(
          `Received HTML response instead of JSON. Preview: ${result.substring(0, 200)}`,
          "",
          "",
          "Error inserting or updating channel.",
        );
        return [];
      }

      try {
        data = JSON.parse(result);
        // Ensure we return an array
        if (!Array.isArray(data)) {
          console.log(
            "Channel Insert/Update Warning: Response is not an array, converting",
          );
          data = [];
        }
      } catch (parseError) {
        console.log(
          "Channel Insert/Update Error: JSON parse failed",
          parseError,
        );
        console.log("Response was:", result.substring(0, 500));
        errorNotifyMailServer.sendEmail(
          `JSON parse error: ${parseError.message}. Response: ${result.substring(0, 500)}`,
          "",
          "",
          "Error inserting or updating channel.",
        );
        return [];
      }

      return data;
    } catch (error) {
      console.log("Channel Insert/Update Error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        "Error inserting or updating channel.",
      );
      return [];
    }
  },
  async insertOrUpdateChannelUser(mappingData, retries = 3, timeoutMs = 90000) {
    const maxRetries = retries;
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let timeoutId = null;
      try {
        // Create AbortController for timeout
        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        let data = { success: false };

        const response = await fetch(this.apiUrl + "/company/insertMember", {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mappingData),
          signal: controller.signal,
        });

        if (timeoutId) clearTimeout(timeoutId);

        // Check if response is OK
        if (!response.ok) {
          const errorText = await response.text();
          const errorMsg = `HTTP ${response.status}: ${errorText}`;
          console.log("Channel member insert error:", errorMsg);

          // Retry on 500 errors (server errors) or 503 (service unavailable)
          if (
            (response.status === 500 || response.status === 503) &&
            attempt < maxRetries
          ) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 10000); // Exponential backoff, max 10s
            console.log(
              `Retrying after ${delay}ms (attempt ${attempt + 1}/${maxRetries + 1})...`,
            );
            await new Promise((resolve) => setTimeout(resolve, delay));
            lastError = new Error(errorMsg);
            continue;
          }

          errorNotifyMailServer.sendEmail(
            errorMsg,
            "",
            "",
            "Error inserting channel member.",
          );
          return { success: false };
        }

        const result = await response.text();

        // Check if result is empty or not valid JSON
        if (!result || result.trim() === "") {
          console.log("Channel member insert error: Empty response");
          if (attempt < maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
            console.log(
              `Retrying after ${delay}ms (attempt ${attempt + 1}/${maxRetries + 1})...`,
            );
            await new Promise((resolve) => setTimeout(resolve, delay));
            lastError = new Error("Empty response");
            continue;
          }
          return { success: false };
        }

        // Check if result starts with < (likely HTML error page)
        if (result.trim().startsWith("<")) {
          console.log(
            "Channel member insert error: Received HTML instead of JSON",
          );
          console.log("Response preview:", result.substring(0, 200));
          if (attempt < maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
            console.log(
              `Retrying after ${delay}ms (attempt ${attempt + 1}/${maxRetries + 1})...`,
            );
            await new Promise((resolve) => setTimeout(resolve, delay));
            lastError = new Error("Received HTML instead of JSON");
            continue;
          }
          errorNotifyMailServer.sendEmail(
            `Received HTML response instead of JSON. Preview: ${result.substring(0, 200)}`,
            "",
            "",
            "Error inserting channel member.",
          );
          return { success: false };
        }

        try {
          data = JSON.parse(result);
          // Ensure we have a success property
          if (typeof data.success === "undefined") {
            data.success = false;
          }
        } catch (parseError) {
          console.log(
            "Channel member insert error: JSON parse failed",
            parseError,
          );
          console.log("Response was:", result.substring(0, 500));
          if (attempt < maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
            console.log(
              `Retrying after ${delay}ms (attempt ${attempt + 1}/${maxRetries + 1})...`,
            );
            await new Promise((resolve) => setTimeout(resolve, delay));
            lastError = parseError;
            continue;
          }
          errorNotifyMailServer.sendEmail(
            `JSON parse error: ${parseError.message}. Response: ${result.substring(0, 500)}`,
            "",
            "",
            "Error inserting channel member.",
          );
          return { success: false };
        }

        return data;
      } catch (error) {
        if (timeoutId) clearTimeout(timeoutId);
        lastError = error;

        // Check if it's a timeout/abort error
        if (
          error.name === "AbortError" ||
          error.message.includes("timeout") ||
          error.message.includes("aborted")
        ) {
          console.log(
            `Channel member insert timeout (attempt ${attempt + 1}/${maxRetries + 1}):`,
            error.message,
          );

          if (attempt < maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 10000); // Exponential backoff
            console.log(`Retrying after ${delay}ms...`);
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          } else {
            console.log(
              "Channel member insert error: Max retries reached for timeout",
            );
            errorNotifyMailServer.sendEmail(
              `Timeout error after ${maxRetries + 1} attempts: ${error.message}. Batch size: ${Array.isArray(mappingData) ? mappingData.length : "N/A"}`,
              "",
              "",
              "Error inserting channel member - Timeout",
            );
            return { success: false };
          }
        }

        // For other errors, retry if we have attempts left
        if (attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
          console.log(
            `Retrying after ${delay}ms (attempt ${attempt + 1}/${maxRetries + 1})...`,
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        console.log("Channel member insert error:", error);
        errorNotifyMailServer.sendEmail(
          `Error after ${maxRetries + 1} attempts: ${error.message || error}. Batch size: ${Array.isArray(mappingData) ? mappingData.length : "N/A"}`,
          "",
          "",
          "Error inserting channel member.",
        );
        return { success: false };
      }
    }

    // If we exhausted all retries
    console.log("Channel member insert error: All retries exhausted");
    errorNotifyMailServer.sendEmail(
      `All retries exhausted. Last error: ${lastError?.message || "Unknown error"}. Batch size: ${Array.isArray(mappingData) ? mappingData.length : "N/A"}`,
      "",
      "",
      "Error inserting channel member.",
    );
    return { success: false };
  },
  async  deleteMissingChannels(teamId, slackChannelIds) {
  try {
    const response = await fetch(this.apiUrl + "/company/deleteMissingChannels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teamId: teamId,
        channelIds: slackChannelIds,
      }),
    });
    const result = await response.json();
     return result.success; // <-- access success
  } catch (err) {
    console.log("❌ deleteMissingChannels error:", err);
    return false;
  }
},
async  deleteMissingChannelUsers(memberMapForDeleteCheck) {
  console.log(memberMapForDeleteCheck)
  try {
    const response = await fetch(this.apiUrl + "/company/deleteMissingChannelUsers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(memberMapForDeleteCheck), // dictionary { teamChannelId: [userIds] }
    });
const result = await response.json();
     return result.success; // <-- access success
  } catch (err) {
    console.log("❌ deleteMissingChannelUsers error:", err);
    return false;
  }
},async getTeamChannelUsers(teamId, selectedChannelIds = []) {
  try {
    const response = await fetch(
      `${this.apiUrl}/company/getTeamChannelUsers`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: teamId,
          channelIds: selectedChannelIds,
        }),
      }
    );

      if (!response.ok) {
        console.error("❌ Failed to fetch team channel users");
        return null;
      }

      const data = await response.json();
      return data;
    } catch (err) {
      console.error("❌ getTeamChannelUsers error:", err);
      return null;
    }
  },

  async getDataForReminders(teamId, fromResend = false) {
    try {
      var data = {};
      var requestOptions = {
        method: "POST",
        redirect: "follow",
      };
      var req = await fetch(
        this.apiUrl +
          "/getDataForReminders?teamId=" +
          teamId +
          "&fromResend=" +
          fromResend,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          data = result == "" ? {} : JSON.parse(result);
        })
        .catch((error) => {
          console.log("Get Company Details error:" + { error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
          data = {};
        });
    } catch (error) {
      console.log("Get Company Details error:" + { error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return data;
  },
  async updateMessagesForTeam(messagesObj) {
    let res = "false";
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      var raw = JSON.stringify(messagesObj);

      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };
      await fetch(this.apiUrl + "/UpdateMessagesForTeam", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          console.log(result);
          res = result;
        })
        .catch((error) => {
          console.log("error in updating messages for team ", error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred while updating messages for team.`,
          );
        });
      return res;
    } catch (err) {
      console.log("error in updating messages for team ", err);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while updating messages for team.`,
      );
    }
    return res;
  },
  async getMessagesForTeam(teamId) {
    const requestOptions = {
      method: "GET",
      redirect: "follow",
    };
    const url = this.apiUrl + "/GetMessagesForTeam?teamId=" + teamId;
    const maxRetries = 3;
    const retryableStatuses = [502, 503, 504];
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    try {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const response = await fetch(url, requestOptions);
          const text = await response.text();

          if (!response.ok) {
            const preview = (text || "").substring(0, 200);
            console.log(
              "getMessagesForTeam error: HTTP",
              response.status,
              preview,
            );
            if (
              retryableStatuses.includes(response.status) &&
              attempt < maxRetries
            ) {
              await sleep(attempt * 1000);
              continue;
            }
            errorNotifyMailServer.sendEmail(
              `HTTP ${response.status}: ${preview}`,
              teamId || "",
              "",
              `An error occurred while getting messages for team. teamId=${teamId || ""}, HTTP=${response.status}`,
            );
            return {};
          }

          const trimmed = (text || "").trim();
          if (!trimmed) {
            return {};
          }

          // Non-JSON bodies (e.g. Azure "The service is unavailable.")
          if (
            trimmed.startsWith("<") ||
            (trimmed[0] !== "{" && trimmed[0] !== "[" && trimmed !== "null")
          ) {
            const preview = text.substring(0, 200);
            console.log(
              "getMessagesForTeam error: non-JSON response",
              preview,
            );
            if (attempt < maxRetries) {
              await sleep(attempt * 1000);
              continue;
            }
            errorNotifyMailServer.sendEmail(
              `Non-JSON response: ${preview}`,
              teamId || "",
              "",
              `An error occurred while getting messages for team. teamId=${teamId || ""}`,
            );
            return {};
          }

          try {
            return JSON.parse(text) || {};
          } catch (parseError) {
            console.log(
              "getMessagesForTeam error: JSON parse failed",
              parseError,
            );
            console.log("Response was:", text.substring(0, 500));
            errorNotifyMailServer.sendEmail(
              `JSON parse error: ${parseError.message}. Response: ${text.substring(0, 500)}`,
              teamId || "",
              "",
              `An error occurred while getting messages for team. teamId=${teamId || ""}`,
            );
            return {};
          }
        } catch (fetchError) {
          console.log("getMessagesForTeam error:", fetchError);
          if (attempt < maxRetries) {
            await sleep(attempt * 1000);
            continue;
          }
          errorNotifyMailServer.sendEmail(
            fetchError,
            teamId || "",
            "",
            `An error occurred while getting messages for team. teamId=${teamId || ""}`,
          );
          return {};
        }
      }
    } catch (error) {
      console.log("getMessagesForTeam error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        teamId || "",
        "",
        `An error occurred while getting messages for team. teamId=${teamId || ""}`,
      );
    }
    return {};
  },
 async getAuditTrailForTeam(teamId) {
  try {
    let data = {};

    const requestOptions = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        teamId: teamId,
      }),
    };

    await fetch(this.apiUrl + "/GetAuditTrailForTeam", requestOptions)
      .then((response) => response.json())
      .then((result) => {
        data = result || [];
      })
      .catch((error) => {
        console.log("Get AuditTrail error:", error);
        data = [];
      });

    return data;
  } catch (error) {
    console.log("Get AuditTrail error:", error);
    return [];
  }
},
  async saveTeamMembers(teamMembers) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    var teams = [];
    var teamMem = teamMembers.teamMembers;
    if (teamMem == undefined) teamMem = teamMembers[0].teamMembers;
    for (var i = 0; i < teamMem.length; i++) {
      var team = teamMem[i];
      team.userName = team.userName ? team.userName : "";
      teams.push(team);
    }
    var raw;
    if (teamMembers.teamMembers != undefined) {
      teamMembers.teamMembers = teamMem;
      var a = [];
      a.push(teamMembers);
      raw = JSON.stringify(a);
    } else {
      teamMembers[0].teamMembers = teamMem;
      raw = JSON.stringify(teamMembers);
    }
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow",
    };

    var req = await fetch(this.apiUrl + "/user", requestOptions)
      .then((response) => response.text())
      .then((result) => {})
      .catch((error) => {
        console.log("save team members error:");
        console.log(error);
      });
  },
  async updateTeamMembers(teamMembers) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: JSON.stringify(teamMembers),
      redirect: "follow",
    };

    try {
      const response = await fetch(this.apiUrl + "/updateuser", requestOptions);
      const result = await response.json();

      if (response.ok) {
        console.log(
          `Update successful: ${result.addedCount} added, ${result.updatedCount} updated.`,
        );
      } else if (response.status === 207) {
        console.warn(
          `Partial failure: ${result.addedCount} added, ${result.updatedCount} updated, ${result.failures.length} failed.`,
        );
        for (const failure of result.failures) {
          console.warn(
            `  [${failure.operation}] userId=${failure.userId}: ${failure.errorMessage}`,
          );
        }
      } else {
        console.error(`Unexpected status ${response.status}:`, result);
      }

      return result;
    } catch (error) {
      console.error("save team members error:", error);
      return null;
    }
  },
  async getFilteredTeamMembers(filterStr) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var data = [];
      var req = await fetch(
        this.apiUrl + "/filteredTeamMembers?" + filterStr,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("get team members error:" + error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("get team members error:" + error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return data;
  },
  async getTeamMembers(teamId) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var data = [];
      var req = await fetch(
        this.apiUrl + "/user?teamId=" + teamId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("get team members error:" + error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("get team members error:" + error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return data;
  },
  async getTeamMembersForCronSync(teamId) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var data = [];
      await fetch(
        this.apiUrl + "/userListFroCron?teamId=" + teamId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("get team members error:" + error);
          throw new Error(`Failed to fetch DB team members: ${error.message || error}`);
        });
      return data;
    } catch (error) {
      console.log("get team members error:" + error);
      throw error;
    }
  },
  async getTeamMemberNames(userIds) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      var raw = JSON.stringify(userIds);
      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };
      var data = [];
      var req = await fetch(this.apiUrl + "/user/names", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("get team members error:" + error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("get team members error:" + error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return data;
  },
  async getEventData(eventId, teamId = "") {
    const requestOptions = {
      method: "GET",
      redirect: "follow",
    };
    const url = this.apiUrl + "/event?incId=" + eventId;
    const maxRetries = 3;
    const retryableStatuses = [502, 503, 504];
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const normalizeEventData = (incObj) => {
      if (incObj == null || incObj.id == null || incObj.id == 0) return {};
      if (
        incObj.eventType == "onetime" &&
        typeof incObj.dashboardMetadataOneTime == "string" &&
        incObj.dashboardMetadataOneTime != undefined &&
        incObj.dashboardMetadataOneTime != "undefined" &&
        incObj.dashboardMetadataOneTime != ""
      ) {
        while (typeof incObj.dashboardMetadataOneTime == "string") {
          incObj.dashboardMetadata = JSON.parse(
            incObj.dashboardMetadataOneTime,
          );
          incObj.dashboardMetadataOneTime = JSON.parse(
            incObj.dashboardMetadataOneTime,
          );
        }
      } else {
        incObj.dashboardMetadata = [];
      }
      if (incObj.eventType == "onetime") {
        incObj.dashboardMetadata = incObj.dashboardMetadataOneTime
          ? incObj.dashboardMetadataOneTime
          : [];
      } else {
        incObj.dashboardMetadata = incObj.dashboardMetadataRecurring;
      }
      if (incObj.occursEvery == "") incObj.occursEvery = [];
      while (typeof incObj.occursEvery == "string") {
        incObj.occursEvery = JSON.parse(incObj.occursEvery);
      }
      if (incObj.filterMembersByChannnel == "")
        incObj.filterMembersByChannnel = [];
      else {
        while (typeof incObj.filterMembersByChannnel == "string") {
          incObj.filterMembersByChannnel = JSON.parse(
            incObj.filterMembersByChannnel,
          );
        }
      }
      if (incObj.eventMembers == "") incObj.eventMembers = [];
      else {
        while (typeof incObj.eventMembers == "string") {
          incObj.eventMembers = JSON.parse(incObj.eventMembers);
        }
      }
      if (incObj.members && incObj.members.length > 0) {
        for (let j = 0; j < incObj.members.length; j++) {
          var member = incObj.members[j];
          if (member.responseMetadata == "") member.responseMetadata = [];
          else {
            while (typeof incObj.responseMetadata == "string") {
              member.responseMetadata = JSON.parse(member.responseMetadata);
            }
          }
        }
      }
      return incObj;
    };

    try {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const response = await fetch(url, requestOptions);
          const text = await response.text();

          if (!response.ok) {
            const preview = text.substring(0, 200);
            console.log(
              "getEventData error: HTTP",
              response.status,
              preview,
            );
            if (
              retryableStatuses.includes(response.status) &&
              attempt < maxRetries
            ) {
              await sleep(attempt * 1000);
              continue;
            }
            errorNotifyMailServer.sendEmail(
              `HTTP ${response.status}: ${preview}`,
              teamId,
              "",
              `An error occurred while fetching event data via api. incId=${eventId}, HTTP=${response.status}`,
            );
            return {};
          }

          const trimmed = text.trim();
          if (
            !trimmed ||
            trimmed.startsWith("<") ||
            (trimmed[0] !== "{" &&
              trimmed[0] !== "[" &&
              trimmed !== "null")
          ) {
            const preview = text.substring(0, 200);
            console.log("getEventData error: non-JSON response", preview);
            errorNotifyMailServer.sendEmail(
              `Non-JSON response: ${preview}`,
              teamId,
              "",
              `An error occurred while fetching event data via api. incId=${eventId}`,
            );
            return {};
          }

          let parsed;
          try {
            parsed = JSON.parse(text);
          } catch (parseError) {
            console.log("getEventData error: JSON parse failed", parseError);
            console.log("Response was:", text.substring(0, 500));
            errorNotifyMailServer.sendEmail(
              `JSON parse error: ${parseError.message}. Response: ${text.substring(0, 500)}`,
              teamId,
              "",
              `An error occurred while fetching event data via api. incId=${eventId}`,
            );
            return {};
          }

          return normalizeEventData(parsed);
        } catch (fetchError) {
          console.log("getEventData error:", fetchError);
          if (attempt < maxRetries) {
            await sleep(attempt * 1000);
            continue;
          }
          errorNotifyMailServer.sendEmail(
            fetchError,
            teamId,
            "",
            `An error occurred while fetching event data via api. incId=${eventId}`,
          );
          return {};
        }
      }
    } catch (error) {
      console.log("getEventData error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        teamId,
        "",
        `An error occurred in get event data function. incId=${eventId}`,
      );
    }
    return {};
  },
  async getEventDataForExport(eventId) {
    try {
      var requestOptions = {
        method: "POST",
        redirect: "follow",
      };
      var data = {};
      var req = await fetch(
        this.apiUrl + "/getDataForIncidentExport?incId=" + eventId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          if (typeof result == "string") data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("getSubEventData error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get IncidentExport data.`,
          );
        });
    } catch (error) {
      console.log("getDataForIncidentExport error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get IncidentExport data.`,
      );
    }
    // console.log("getSubEventData return:" + new Date());
    return data;
  },
  async getEventDataByStatus(eventId, type) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var data = {};
      var req = await fetch(
        this.apiUrl + "/event/type?incId=" + eventId + "&type=" + type,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          if (typeof result == "string")
            data = result == "" ? result : JSON.parse(result);
        })
        .catch((error) => {
          console.log("getSubEventData error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getSubEventData error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    // console.log("getSubEventData return:" + new Date());
    return data;
  },
  async getSubEventData(subEventId) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      // console.log("getSubEventData param:" + new Date());
      var data = {};
      var req = await fetch(
        this.apiUrl + "/subevent?incId=" + subEventId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          // console.log("getSubEventData result:" + new Date());
          if (typeof result == "string") data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("getSubEventData error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getSubEventData error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    // console.log("getSubEventData return:" + new Date());
    return data;
  },
  async getAllSubEventData() {
    try {
      // console.log("getSubEventData request:" + new Date());
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var data = {};
      var req = await fetch(this.apiUrl + "/subevent/all", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          // console.log("getSubEventData result:" + new Date());
          if (typeof result == "string") data = JSON.parse(result);
        })
        .catch((error) => {
          console.log("getSubEventData error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getSubEventData error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    // console.log("getSubEventData return:" + new Date());
    return data;
  },
  async getEventDataByName(eventName) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var data = {};
      // console.log("getEventDataByName param:" + new Date());
      var req = await fetch(
        this.apiUrl + "/event/byname?incName=" + eventName,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          // console.log("getEventDataByName result:" + new Date());
          incObj = JSON.parse(result);
          data = incObj;
        })
        .catch((error) => {
          console.log("getEventDataByName error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getEventDataByName error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    // console.log("getEventDataByName return:" + new Date());
    return data;
  },
  async isDuplicateTemplate(templateName) {
    let duplicateTemplate = false;
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      // console.log("getTemplateDataByName param:" + new Date());
      var req = await fetch(
        this.apiUrl + "/template/byname?templateName=" + templateName,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          // console.log("getTemplateDataByName result:" + new Date());
          let tempCount = JSON.parse(result);
          duplicateTemplate =
            tempCount == undefined || tempCount == 0 ? false : true;
        })
        .catch((error) => {
          console.log("getEventDataByName error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getEventDataByName error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    return duplicateTemplate;
  },
  /**
   * Template dropdown options ("None" + the team's templates).
   * With { nullOnError: true } a failed load returns null instead of just [None], so callers can keep
   * the list they already have. The API answers "[]" for "no templates" and "" when its query failed.
   */
  async getTemplates(teamId, { nullOnError = false } = {}) {
    let failed = false;
    var templates = [
      {
        text: {
          type: "plain_text",
          text: "None",
          emoji: true,
        },
        value: "none",
      },
    ];
    var requestOptions = {
      method: "GET",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl + "/event/template?teamId=" + teamId,
      requestOptions,
    )
      .then((response) => {
        if (!response.ok) failed = true;
        return response.text();
      })
      .then((result) => {
        // console.log("getTemplates result:" + new Date());
        // console.log({ result });
        if (!result?.length) failed = true; // API returns "" when its query failed
        if (result?.length) {
          let eventDataObj = JSON.parse(result);
          if (eventDataObj) {
            // console.log("Going inside eventDataObj", { eventDataObj });
            eventDataObj.map((obj) => {
              //console.log({ obj });
              if (obj.templateName) {
                let option = {
                  text: {
                    type: "plain_text",
                    text:
                      obj.templateName.length > 35
                        ? obj.templateName.slice(0, 35) + "..."
                        : obj.templateName,
                    emoji: true,
                  },
                  value: obj.value,
                };
                const incidentTypeValue =
                  obj.incidentType ??
                  obj.INCIDENT_TYPE ??
                  obj.templateIncidentType ??
                  null;
                // Always include incidentType property (even if null) for consistency
                option.incidentType = incidentTypeValue;
                templates.push(option);
              }
            });
          }
        }
        return templates;
      })
      .catch((error) => {
        failed = true;
        console.log("getTemplates error:");
        console.log({ error });
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while loading templates for team ${teamId}.`,
        );
      });
    if (failed && nullOnError) return null;
    return templates;
  },
  async getCountryCity(teamId) {
    let cityCountryList = {
      country: [],
      city: [],
    };

    var requestOptions = {
      method: "GET",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl + "/event/CountryAndCityList?teamId=" + teamId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        if (result?.length) {
          let list = JSON.parse(result);
          if (list) {
            let countrySet = new Set();
            let cityMap = {}; // This will store country -> list of cities

            list.forEach((item) => {
              let country = item.COUNTRY?.trim();
              let city = item.CITY?.trim();

              if (country) {
                countrySet.add(country);
              }
              if (city) {
                if (!cityMap[country]) {
                  cityMap[country] = new Set();
                }

                cityMap[country].add(city);
              }
            });

            // Build the dropdown structure
            let countrylist = Array.from(countrySet)
              .sort()
              .map((country) => ({
                text: { type: "plain_text", text: country },
                value: country,
              }));

            let cityObject = {};
            for (let country in cityMap) {
              cityObject[country] = Array.from(cityMap[country])
                .sort()
                .map((city) => ({
                  text: { type: "plain_text", text: city },
                  value: city,
                }));
            }

            // Final object
            cityCountryList.country = countrylist;
            cityCountryList.city = cityObject;
          }
        }
      })
      .catch((error) => {
        console.log("getEventDataByName error:");
        console.log({ error });
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred get company data.`,
        );
      });
    return cityCountryList;
  },

  async deleteEventData(eventId) {
    var requestOptions = {
      method: "DELETE",
      redirect: "follow",
    };
    // console.log("deleteEventData param:");
    var rresult = false;
    var req = await fetch(
      this.apiUrl + "/event?incId=" + eventId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        // console.log("deleteEventData result:");
        rresult = result;
      })
      .catch((error) => {
        console.log("deleteEventData error:");
        console.log({ error });
        rresult = false;
      });
    return rresult;
  },
  async updateIncidentStatus(eventId, isIncidentClosed,userid="") {
    var status = isIncidentClosed ? 102 : 101;
    var requestOptions = {
      method: "PATCH",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl + "/incidentStatus?incId=" + eventId + "&isClosed=" + status+"&userId="+userid,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {})
      .catch((error) => {
        console.log("updateIncidentStatus error:");
        console.log({ error });
      });
  },
  async saveEventAsDraft(eventId, isDraft, userId, teamObj = null) {
    var requestOptions = {
      method: "POST",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl +
        "/incidentDraft?incId=" +
        eventId +
        "&isDraft=" +
        isDraft +
        "&userId=" +
        userId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        if (isDraft == 0 && teamObj && teamObj?.details?.incidents) {
          var newIncList = teamObj?.details?.incidents.filter(
            (i) => !(i.value == eventId && i.isDraft),
          );
          teamObj.details.incidents = newIncList;
        }
      })
      .catch((error) => {
        console.log("save incident as draft error:");
        console.log({ error });
      });
  },
  async SaveSmsLog(userid, status, SMS_TEXT, RAW_DATA, phoneno) {
    var requestOptions = {
      method: "POST",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl +
        `/SmsLog?userid=${userid}&status=${status}&smstext=${SMS_TEXT}&rawdata=${RAW_DATA}&phoneno=${phoneno}`,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        console.log({ result: result });
      })
      .catch((error) => {
        console.log("save SaveSmsLog  error:");
        console.log({ error });
      });
  },
async ResponseTime(userid, eventid) {
  try {
    const response = await fetch(
      `${this.apiUrl}/ResponseTime?userid=${userid}&eventid=${eventid}`,
      {
        method: "GET",
        redirect: "follow",
      }
    );

    const result = await response.text();

    console.log({ result });

    return result;

  } catch (error) {
    console.log("ResponseTime error:", error);
    return null;
  }
},
  async saveAllTypeQuerylogs(
    USER_ID,
    IS_FROM,
    PHONE_NUMBER,
    INCIDENT_ID,
    DELIVERY_STATUS,
    MESSAGE_TYPE,
    ACTION_TYPE,
    MESSAGE_CONTENT,
    INTERACTION_VALUE,
    ERROR_MESSAGE,
    NOTIFICATION_CHARGES=null
  ) {
    try {
      var AllLogs = {
        USER_ID,
        IS_FROM,
        PHONE_NUMBER,
        INCIDENT_ID,
        DELIVERY_STATUS,
        MESSAGE_TYPE,
        ACTION_TYPE,
        MESSAGE_CONTENT,
        INTERACTION_VALUE,
        ERROR_MESSAGE,
        EventDateTime: new Date().toISOString().slice(0, -1),
        NOTIFICATION_CHARGES
      };

      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      // console.log("addFeedbackData param:");
      var raw = JSON.stringify(AllLogs);

      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };

      var req = await fetch(this.apiUrl + "/AllTypeLog", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          // console.log("addFeedbackData result:");
        })
        .catch((error) => {
          console.log("addFeedbackData result:");
          console.log({ error });
        });
      // console.log("Executing batch insert:", batchQuery);
      UserSendLogQuery = [];
      // Uncomment when ready to execute against DB
      // const pool = await poolPromise;
      // await pool
      //   .request()
      //   .query(batchQuery)
      //   .then((res) => {
      //     UserSendLogQuery = [];
      //   });

      // Clear buffer after insert
      // }
    } catch (err) {
      console.error("Error in saveAllTypeQuerylogs:", err);
    }
  },
  async updateIncidentIncResponses(data) {
    var raw = JSON.stringify({
      id: data.id,
      userResp: data.userResponseIds,
      channelResp: data.channelResponseIds,
    });
    var requestOptions = {
      method: "POST",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl +
        `/incidentIncResponses?id=${data.id}&
      userResp=${data.userResponseIds}&
      channelResp=${data.channelResponseIds}`,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        console.log(result);
      })
      .catch((error) => {
        console.log("updateIncidentIncResponses error:");
        console.log({ error });
      });
  },
  async updateMemberResponseStatus(
    eventId,
    userId,
    response,
    runAt,
    resp_via = "Slack",
  ) {
    var requestOptions = {
      method: "POST",
      redirect: "follow",
    };
    console.log("starting the update orocess", {
      eventId,
      userId,
      response,
      runAt,
    });
    var req = await fetch(
      this.apiUrl +
        "/updateMemberResponseStatus?incId=" +
        eventId +
        "&userId=" +
        userId +
        "&response=" +
        response +
        "&runAt=" +
        runAt +
        "&resp_via=" +
        resp_via,
      requestOptions,
    ).catch((error) => {
      console.log("updateIncidentStatus error:");
      console.log({ error });
    });
    //console.log("Saving Done in updateMemberResponseStatus - ", req);
  },
  async updateMemberResponseReminder(memberResponseId) {
    var requestOptions = {
      method: "POST",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl +
        "/updateMemberResponseReminder?memberResponseId=" +
        memberResponseId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        console.log(result);
      })
      .catch((error) => {
        console.log("updateIncidentStatus error:");
        console.log({ error });
      });
  },
  async updateMessageDeliveredStatus(incId, userId) {
    var requestOptions = {
      method: "POST",
      redirect: "follow",
    };
    var req = await fetch(
      this.apiUrl +
        "/updateMsgDeliveredStatus?incId=" +
        incId +
        "&userId=" +
        userId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        //console.log(result);
      })
      .catch((error) => {
        console.log(
          "updateMsgDeliveredStatus error for userId:" +
            userId +
            ", eventId :" +
            incId,
        );
        console.log({ error });
      });
  },
  async getAllEventData(teamId) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      // console.log("getAllEventData request:" + new Date());
      var incData = [];
      var req = await fetch(
        this.apiUrl + "/event/all?teamId=" + teamId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          // console.log("getAllEventData result:" + new Date());
          var data = JSON.parse(result);
          data.map((incObj) => {
            if (incObj.id == null || incObj.id == 0) incObj = {};
            else {
              if (
                incObj.eventType == "onetime" &&
                typeof incObj.dashboardMetadataOneTime == "string" &&
                incObj.dashboardMetadataOneTime != undefined &&
                incObj.dashboardMetadataOneTime != "undefined" &&
                incObj.dashboardMetadataOneTime != ""
              ) {
                while (typeof incObj.dashboardMetadataOneTime == "string") {
                  incObj.dashboardMetadata = JSON.parse(
                    incObj.dashboardMetadataOneTime,
                  );
                  incObj.dashboardMetadataOneTime = JSON.parse(
                    incObj.dashboardMetadataOneTime,
                  );
                }
              } else {
                incObj.dashboardMetadata = [];
              }
              if (incObj.eventType == "onetime") {
                incObj.dashboardMetadata = incObj.dashboardMetadataOneTime
                  ? incObj.dashboardMetadataOneTime
                  : [];
              } else {
                incObj.dashboardMetadata = incObj.dashboardMetadataRecurring
                  ? incObj.dashboardMetadataRecurring
                  : [];
              }
              if (incObj.occursEvery == "") incObj.occursEvery = [];
              while (typeof incObj.occursEvery == "string") {
                incObj.occursEvery = JSON.parse(incObj.occursEvery);
              }
              // if (incObj.selectedUsersIncResponse == "")
              //   incObj.selectedUsersIncResponse = [];
              // else {
              //   while (typeof incObj.selectedUsersIncResponse == "string") {
              //     incObj.selectedUsersIncResponse = JSON.parse(
              //       incObj.selectedUsersIncResponse
              //     );
              //   }
              // }
              // if (incObj.selectedChannelsIncResponse == "")
              //   incObj.selectedChannelsIncResponse = [];
              // else {
              //   while (typeof incObj.selectedChannelsIncResponse == "string") {
              //     incObj.selectedChannelsIncResponse = JSON.parse(
              //       incObj.selectedChannelsIncResponse
              //     );
              //   }
              // }
              if (incObj.filterMembersByChannnel == "")
                incObj.filterMembersByChannnel = [];
              else {
                while (typeof incObj.filterMembersByChannnel == "string") {
                  incObj.filterMembersByChannnel = JSON.parse(
                    incObj.filterMembersByChannnel,
                  );
                }
              }
              if (incObj.eventMembers == "") incObj.eventMembers = [];
              else {
                while (typeof incObj.eventMembers == "string") {
                  incObj.eventMembers = JSON.parse(incObj.eventMembers);
                }
              }
              if (incObj.members && incObj.members.length > 0) {
                for (let j = 0; j < incObj.members.length; j++) {
                  var member = incObj.members[j];
                  if (member.responseMetadata == "")
                    member.responseMetadata = [];
                  else {
                    while (typeof incObj.responseMetadata == "string") {
                      member.responseMetadata = JSON.parse(
                        member.responseMetadata,
                      );
                    }
                  }
                }
              }
            }
            incData.push(incObj);
          });
        })
        .catch((error) => {
          console.log("getAllEventData error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getAllEventData error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    console.log("getAllEventData return:" + new Date());
    return incData;
  },
  async getUserDataByUserId(userId) {
    let myResult = "";
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      // console.log("getAllEventData request:" + new Date());
      var userData = {
        userId: "UFE0V04LA",
        teamId: "T43S9NGG6",
        eventId: "388",
      };
      var req = await fetch(
        this.apiUrl + "/getUserDataByUserId?userId=" + userId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          if (result == "") {
            return null;
          }
          myResult = result;
          var data = JSON.parse(result);
          if (data && data.Table && data.Table.length > 0) {
            userData = data.Table[0];
          }
        })
        .catch((error) => {
          console.log("getUserDataForSMS error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            userId ? userId : "",
            myResult,
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getUserDataForSMS error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        userId ? userId : "",
        myResult,
        `An error occurred get company data.`,
      );
    }
    console.log("getUserDataByUserId return:" + new Date());
    return userData;
  },
  async getUserDataForSMS(fromumber) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      // console.log("getAllEventData request:" + new Date());
      var userData = {
        userId: "UFE0V04LA",
        teamId: "T43S9NGG6",
        eventId: "388",
      };
      var req = await fetch(
        this.apiUrl + "/getUserDataForSMS?fromNumber=" + fromumber,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          if (result?.length) {
            var data = JSON.parse(result);
            if (data && data.Table && data.Table.length > 0) {
              userData = data.Table[0];
            }
          } else {
            userData = null;
          }
        })
        .catch((error) => {
          console.log("getUserDataForSMS error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getUserDataForSMS error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    console.log("getUserDataForSMS return:" + new Date());
    return userData;
  },
  async getAllEventByIndexId(teamId, eventIndex = null) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var incData = [];
      // console.log("getAllEventByIndexId param:" + new Date());
      const eventIndexData = eventIndex ? `&eventIndex=${eventIndex}` : "";
      var req = await fetch(
        this.apiUrl + "/event/byindex?teamId=" + teamId + eventIndexData,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          // console.log("getAllEventByIndexId result:" + new Date());
          // console.log({ result });
          var data = JSON.parse(result);
          data.map((incObj) => {
            if (incObj.id == null || incObj.id == 0) incObj = {};
            else {
              if (
                incObj.eventType == "onetime" &&
                typeof incObj.dashboardMetadataOneTime == "string" &&
                incObj.dashboardMetadataOneTime != undefined &&
                incObj.dashboardMetadataOneTime != "undefined" &&
                incObj.dashboardMetadataOneTime != ""
              ) {
                while (typeof incObj.dashboardMetadataOneTime == "string") {
                  incObj.dashboardMetadata = JSON.parse(
                    incObj.dashboardMetadataOneTime,
                  );
                  incObj.dashboardMetadataOneTime = JSON.parse(
                    incObj.dashboardMetadataOneTime,
                  );
                }
              } else {
                incObj.dashboardMetadata = [];
              }
              if (incObj.eventType == "onetime") {
                incObj.dashboardMetadata = incObj.dashboardMetadataOneTime
                  ? incObj.dashboardMetadataOneTime
                  : [];
              } else {
                incObj.dashboardMetadata = incObj.dashboardMetadataRecurring;
              }
              if (incObj.occursEvery == "") incObj.occursEvery = [];
              while (typeof incObj.occursEvery == "string") {
                incObj.occursEvery = JSON.parse(incObj.occursEvery);
              }
              // if (incObj.selectedUsersIncResponse == "")
              //   incObj.selectedUsersIncResponse = [];
              // else {
              //   while (typeof incObj.selectedUsersIncResponse == "string") {
              //     incObj.selectedUsersIncResponse = JSON.parse(
              //       incObj.selectedUsersIncResponse
              //     );
              //   }
              // }
              // if (incObj.selectedChannelsIncResponse == "")
              //   incObj.selectedChannelsIncResponse = [];
              // else {
              //   while (typeof incObj.selectedChannelsIncResponse == "string") {
              //     incObj.selectedChannelsIncResponse = JSON.parse(
              //       incObj.selectedChannelsIncResponse
              //     );
              //   }
              // }
              if (incObj.filterMembersByChannnel == "")
                incObj.filterMembersByChannnel = [];
              else {
                while (typeof incObj.filterMembersByChannnel == "string") {
                  incObj.filterMembersByChannnel = JSON.parse(
                    incObj.filterMembersByChannnel,
                  );
                }
              }
              if (incObj.eventMembers == "") incObj.eventMembers = [];
              else {
                while (typeof incObj.eventMembers == "string") {
                  incObj.eventMembers = JSON.parse(incObj.eventMembers);
                }
              }
              if (incObj.members && incObj.members.length > 0) {
                for (let j = 0; j < incObj.members.length; j++) {
                  var member = incObj.members[j];
                  if (member.responseMetadata == "")
                    member.responseMetadata = [];
                  else {
                    while (typeof incObj.responseMetadata == "string") {
                      member.responseMetadata = JSON.parse(
                        member.responseMetadata,
                      );
                    }
                  }
                }
              }
            }
            incData.push(incObj);
          });
        })
        .catch((error) => {
          console.log("getAllEventByIndexId error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getAllEventByIndexId error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    // console.log("getAllEventByIndexId return: " + new Date());
    return incData;
  },

  async getEventCount(teamId) {
    // console.log("getEventCount: " + new Date());
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var incData = 0;
      var req = await fetch(
        this.apiUrl + "/event/count?teamId=" + teamId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          incData = Number(result);
          // console.log("getEventCount result: " + new Date());
        })
        .catch((error) => {
          console.log("getEventCount error:");
          console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getEventCount error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    // console.log("getEventCount return: " + new Date());
    return incData;
  },

  async getDeleteEventData(teamId) {
    try {
      var requestOptions = {
        method: "GET",
        redirect: "follow",
      };
      var incData = [];
      //console.log("getDeleteEventData param:" + new Date());
      var req = await fetch(
        this.apiUrl + "/event/list?teamId=" + teamId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          if (result !== "") {
            incData = JSON.parse(result);
          }
          //console.log("getDeleteEventData result:" + new Date(), {
          //   incData,
          //   len: incData.length,
          // });
        })
        .catch((error) => {
          //console.log("getDeleteEventData error:");
          //console.log({ error });
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            `An error occurred get company data.`,
          );
        });
    } catch (error) {
      console.log("getAllEventData error:");
      console.log({ error });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred get company data.`,
      );
    }
    //console.log("getDeleteEventData return:" + new Date());
    return incData;
  },
  async addFeedbackData(feedbackDataObj) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    // console.log("addFeedbackData param:");
    var raw = JSON.stringify(feedbackDataObj);

    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow",
    };

    var req = await fetch(this.apiUrl + "/feedback", requestOptions)
      .then((response) => response.text())
      .then((result) => {
        // console.log("addFeedbackData result:");
      })
      .catch((error) => {
        console.log("addFeedbackData result:");
        console.log({ error });
      });
  },
  async updateCompanyData(companyData, adminUserId, teamId, bot_access_token) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      console.log({ companyData, adminUserId, teamId, bot_access_token });
      var raw = JSON.stringify({
        team_id: teamId,
        team_name: companyData.team_name,
        user_id: companyData.user_id,
        user_name: companyData.user_name,
        access_token: companyData.access_token,
        bot_user_id: companyData.bot_user_id,
        bot_access_token: bot_access_token,
        superUsers: JSON.stringify(companyData.superUsers),
        isDisabled: companyData.isDisabled ? companyData.isDisabled : false,
        sendOgMsgVia: companyData.sendOgMsgVia,
        sendFollowupMsgVia: companyData.sendFollowupMsgVia,
        sendReminders:
          companyData.sendReminders != null ? companyData.sendReminders : false,
        reminderCount: companyData.reminderCount,
        reminderPeriod: companyData.reminderPeriod,
        useSingleSmsLinkInSms:
          companyData.useSingleSmsLinkInSms != null
            ? companyData.useSingleSmsLinkInSms
            : false,
        app_id: companyData.app_id,
        InstallationDate: "",
        safe_btn_text: companyData.safe_btn_text,
        assistance_btn_txt: companyData.assistance_btn_txt,
        Nearby_btn_txt: "",
        lastupdatedby:companyData&&companyData?.lastupdatedby ? companyData?.lastupdatedby : adminUserId,
      });
      // console.log("updateCompanyData raw:");
      console.log({ raw });
      var requestOptions = {
        method: "PATCH",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };

      var req = await fetch(this.apiUrl + "/company", requestOptions)
        .then((response) => response.text())
        .then((result) => {
          // console.log("updateCompanyData result:" + result);
          return Promise.resolve();
        })
        .catch((error) => {
          console.log("updateCompanyData error:");
          console.log({ error });
          return Promise.reject();
        });
    } catch (err) {
      console.log("updateCompanyData err:");
      console.log({ err });
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving new registration data.`,
      );
      return Promise.reject();
    }
  },
  /**
   * Save the Settings modal for the whole team (every install row of the team).
   * Resolves with the API result ({ Success, RowsAffected, Message }) only when the save
   * really happened; throws otherwise so the caller can tell the user and email the error.
   */
  async updateTeamSettings(settings) {
    let superUserCount = 0;
    try {
      const parsed = JSON.parse(settings?.superUsers || "[]");
      superUserCount = Array.isArray(parsed) ? parsed.length : -1;
    } catch (e) {
      superUserCount = -1;
    }
    console.log(
      `SETTINGS SAVE API request team=${settings?.team_id} superUsers=${superUserCount}`,
    );
    const response = await fetch(this.apiUrl + "/company/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    console.log(
      `SETTINGS SAVE API response team=${settings?.team_id} superUsers=${superUserCount} HTTP ${response.status}`,
    );
    const text = await response.text();
    let result = null;
    try {
      result = text ? JSON.parse(text) : null;
    } catch (e) {
      result = null;
    }
    const success = result?.success ?? result?.Success;
    if (!response.ok || success !== true) {
      const message = result?.message ?? result?.Message ?? text;
      throw new Error(
        `updateTeamSettings failed for team ${settings?.team_id}: HTTP ${response.status} - ${message}`,
      );
    }
    return result;
  },
  async addRecurrSubEvents(cron, runAt, lastRunAt, incId, completed) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    var obj = JSON.stringify({
      cron: cron,
      runAt: runAt,
      lastRunAt: lastRunAt,
      incId: incId,
      completed: completed,
    });
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      redirect: "follow",
      body: obj,
    };

    var req = await fetch(this.apiUrl + "/subevent", requestOptions)
      .then((response) => response.text())
      .then((result) => console.log(result))
      .catch((error) => console.log("error", error));
  },
  async addOrUpdtEventData(incObj) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    // console.log("addOrUpdtEventData req:" + new Date());
    if (incObj.dashboardMetadata) {
      if (
        incObj.eventType == "onetime" &&
        typeof incObj.dashboardMetadata != "string"
      ) {
        incObj.dashboardMetadataOneTime = JSON.stringify(
          incObj.dashboardMetadata,
        );
        incObj.dashboardMetadataRecurring = [];
      } else if (typeof incObj.dashboardMetadata != "string") {
        incObj.dashboardMetadataRecurring = incObj.dashboardMetadata;
        incObj.dashboardMetadataOneTime = "";
      }
    } else {
      incObj.dashboardMetadataRecurring = [];
      incObj.dashboardMetadataOneTime = "";
    }
    incObj.CreatedByName="";
    if (incObj.eventDesc == undefined) incObj.eventDesc = "";
    if (incObj.guidance == undefined) incObj.guidance = "";
    if (typeof incObj.occursEvery != "string")
      incObj.occursEvery = JSON.stringify(incObj.occursEvery);
    if (typeof incObj.superUsers != "string")
      incObj.superUsers = JSON.stringify(incObj.superUsers);
    if (
      incObj.selectedUsersIncResponse == undefined ||
      incObj.selectedUsersIncResponse == ""
    )
      incObj.selectedUsersIncResponse = [];
    if (
      incObj.selectedChannelsIncResponse == undefined ||
      incObj.selectedChannelsIncResponse == ""
    )
      incObj.selectedChannelsIncResponse = [];
    // if (typeof incObj.selectedUsersIncResponse != "string") {
    //   incObj.selectedUsersIncResponse = JSON.stringify(
    //     incObj.selectedUsersIncResponse
    //   );
    // }
    // if (typeof incObj.selectedChannelsIncResponse != "string") {
    //   incObj.selectedChannelsIncResponse = JSON.stringify(
    //     incObj.selectedChannelsIncResponse
    //   );
    // }
    if (typeof incObj.filterMembersByChannnel != "string")
      incObj.filterMembersByChannnel = JSON.stringify(
        incObj.filterMembersByChannnel,
      );
    if (typeof incObj.eventMembers != "string")
      incObj.eventMembers = JSON.stringify(incObj.eventMembers);
    if (incObj.members && incObj.members.length > 0) {
      for (let j = 0; j < incObj.members.length; j++) {
        var member = incObj.members[j];
        if (member.messagedelivered == undefined)
          member.messagedelivered = false;
        if (member.response == undefined) member.response = false;
        if (member.responsevalue == undefined) member.responsevalue = false;
        if (member.responseMetadata == undefined) member.responseMetadata = "";
        else if (typeof member.responseMetadata != "string")
          member.responseMetadata = JSON.stringify(member.responseMetadata);
        var rresponse = [];
        if (member.recurrResponse == undefined) member.recurrResponse = [];
        else {
          for (let i = 0; i < member.recurrResponse.length; i++) {
            var memberR = member.recurrResponse[i];
            if (memberR.comment == undefined) memberR.comment = "";
            if (memberR.response == undefined) memberR.response = false;
            if (memberR.responsevalue == undefined)
              memberR.responsevalue = false;
            if (memberR.responseMetadata == undefined)
              memberR.responseMetadata = "";
            else if (typeof memberR.responseMetadata != "string")
              memberR.responseMetadata = JSON.stringify(
                memberR.responseMetadata,
              );
            if (memberR.runAt == undefined) memberR.runAt = "";
            if (memberR.msgTimeStamp == undefined) memberR.msgTimeStamp = "";
            rresponse.push(memberR);
          }
        }
        member.recurrResponse = rresponse;
      }
    }
    if (incObj.timeZone == undefined) incObj.timeZone = "";
    if (incObj.occursEvery == undefined) incObj.occursEvery = "";
    if (incObj.eventEndDate == undefined) incObj.eventEndDate = "";
    if (incObj.eventEndTime == undefined) incObj.eventEndTime = "";
    if (incObj.eventStartDate == undefined) incObj.eventStartDate = "";
    if (incObj.eventStartTime == undefined) incObj.eventStartTime = "";
    if (incObj.cron == undefined) incObj.cron = "";
    if (incObj.lastRunAt == undefined) incObj.lastRunAt = "";
    if (incObj.runAt == undefined) incObj.runAt = "";
    if (incObj.completed == undefined) incObj.completed = false;
    if (incObj.subEventType == undefined) incObj.subEventType = "";
    console.log({ incObj });
    var raw = JSON.stringify(incObj);
    // console.log("addOrUpdtEventData raw:" + new Date() + raw);
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow",
    };

    var req = await fetch(this.apiUrl + "/event", requestOptions)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.text();
      })
      .then((result) => {
        // console.log("addOrUpdtEventData result:" + new Date());
        //console.log({ result });
        return { success: true, result };
      })
      .catch((error) => {
        console.log("addOrUpdtEventData error:" + new Date());
        console.log({ error });
        throw error; // Re-throw to propagate error
      });
    return req;
  },
  async updateMemberResponseInEvent(
    eventId,
    userId,
    responseData,
    runAt = null,
    responseMetadata = null,
    eventData = null,
  ) {
    try {
      console.log("started saving for user" + userId);
      console.log("saving for user - eventId - " + eventId);
      if (eventId == null) return;
      if (eventData == null) eventData = await this.getEventData(eventId);

      let mIndex = eventData.members.findIndex((m) => m.userid === userId);
      console.log("saving for user - mIndex - " + mIndex);
      if (mIndex !== -1) {
        let memberData = eventData.members[mIndex];
        memberData = { ...memberData, ...responseData };
        if (
          memberData.responseMetadata &&
          typeof memberData.responseMetadata != "string"
        )
          memberData.responseMetadata = JSON.stringify(
            memberData.responseMetadata,
          );
        if (!memberData.responseMetadata || memberData.responseMetadata == [])
          memberData.responseMetadata = "";
        if (runAt != null) {
          if (
            memberData.recurrResponse != null &&
            memberData.recurrResponse.length > 0
          ) {
            let recurrResponse = memberData.recurrResponse.filter(
              (resp) => resp.runAt === runAt,
            );
            if (recurrResponse != null && recurrResponse.length > 0) {
              if (responseData.response != null) {
                recurrResponse[0]["response"] = responseData.response;
              } else {
                recurrResponse[0]["response"] = false;
              }
              if (responseData.responsevalue != null) {
                recurrResponse[0]["responsevalue"] = responseData.responsevalue;
              } else {
                recurrResponse[0]["responsevalue"] = false;
              }
              if (responseData.msgTimeStamp != null) {
                recurrResponse[0]["msgTimeStamp"] = responseData.msgTimeStamp;
              } else {
                recurrResponse[0]["msgTimeStamp"] = "";
              }
              if (responseData.comment != null) {
                recurrResponse[0]["comment"] = responseData.comment;
              } else {
                recurrResponse[0]["comment"] = "";
              }
              if (responseMetadata && typeof responseMetadata != "string")
                recurrResponse[0]["responseMetadata"] =
                  JSON.stringify(responseMetadata);
              else recurrResponse[0]["responseMetadata"] = responseMetadata;
              if (!responseMetadata || responseMetadata == [])
                recurrResponse[0]["responseMetadata"] = "";
            } else recurrResponse = [];
          }
        } else {
          if (
            responseMetadata &&
            typeof responseMetadata != "string" &&
            responseMetadata != []
          )
            memberData["responseMetadata"] = JSON.stringify(responseMetadata);
          else memberData["responseMetadata"] = "";
        }

        eventData.members[mIndex] = memberData;
        // var ev = await this.addOrUpdtEventData(eventData);
        var memberResp = [];
        memberResp.push(memberData);
        var myHeaders = new Headers();
        myHeaders.append("Content-Type", "application/json");
        console.log({ memberResp, eventId });
        var raw = JSON.stringify(memberResp);
        console.log({ raw });
        var requestOptions = {
          method: "POST",
          headers: myHeaders,
          body: raw,
          redirect: "follow",
        };
        var req = fetch(
          this.apiUrl + "/updateMemberResponseInEvent?incId=" + eventId,
          requestOptions,
        ).catch((error) => {
          console.log("updateMemberResponseInEvent error:");
          console.log(error);
        });
        return eventData;
      }
    } catch (error) {
      {
        console.log("updateMemberResponseInEvent error:");
        console.log({ error });
      }
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while updating members response in event.`,
      );
    }
  },
  updateResposeComment(eventId, userId, commentText, runAt) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");

    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      redirect: "follow",
    };
    if (!(eventId || userId || commentText)) return;
    var req = fetch(
      this.apiUrl +
        "/responsecomment?eventId=" +
        eventId +
        "&userId=" +
        userId +
        "&comment=" +
        commentText +
        "&runAt=" +
        runAt,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        console.log(result);
      })
      .catch((error) => {
        console.log(error);
      });
  },
  updateOneTimeDashboardMetadata(dashboardMetadataOneTime, eventId) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");

    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      redirect: "follow",
    };
    var req = fetch(
      this.apiUrl +
        "/updateOneTimeDashboardMetadata?incId=" +
        eventId +
        "&dashboardMetadata=" +
        dashboardMetadataOneTime,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        console.log(result);
      })
      .catch((error) => {
        console.log(error);
      });
  },
  async updateChannelDashboardMetadata(channelList, incId) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");

      var raw = JSON.stringify(channelList);
      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };

      var req = await fetch(
        this.apiUrl + "/channelDashboardMetadata?incId=" + incId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          return Promise.resolve();
        })
        .catch((error) => {
          return Promise.reject();
        });
    } catch (err) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving new registration data.`,
      );
      return Promise.reject();
    }
  },
  async updateUserDashboardMetadata(channelList, incId) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");

      var raw = JSON.stringify(channelList);
      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };

      var req = await fetch(
        this.apiUrl + "/userDashboardMetadata?incId=" + incId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          return Promise.resolve();
        })
        .catch((error) => {
          return Promise.reject();
        });
    } catch (err) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving new registration data.`,
      );
      return Promise.reject();
    }
  },
  async insertMembersIntoEventData(members, incId) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");

      var raw = JSON.stringify(members);
      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };

      var req = await fetch(
        this.apiUrl + "/insertMembersIntoEventData?incId=" + incId,
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          return Promise.resolve();
        })
        .catch((error) => {
          return Promise.reject();
        });
    } catch (err) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving new registration data.`,
      );
      return Promise.reject();
    }
  },
  async insertMemberRecurResponse(eventId, memberResp) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    var raw = JSON.stringify(memberResp);
    console.log({ raw });
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow",
    };
    var req = fetch(
      this.apiUrl + "/updateMemberResponseInEvent?incId=" + eventId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {})
      .catch((error) => {
        console.log(error);
      });
  },
  async updateRecurringDashboardMetadata(eventId, dashboardMetadata) {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    var raw = JSON.stringify(dashboardMetadata);
    console.log({ raw });
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      redirect: "follow",
      body: raw,
    };
    var req = fetch(
      this.apiUrl + "/updateRecurringDashboardMetadata?incId=" + eventId,
      requestOptions,
    )
      .then((response) => response.text())
      .then((result) => {
        console.log(result);
      })
      .catch((error) => {
        console.log(error);
      });
  },
 async insertuserphoneno(data) {
  var myHeaders = new Headers();
  myHeaders.append("Content-Type", "application/json");
  var requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: data,
    redirect: "follow",
  };

  try {
    const response = await fetch(
      this.apiUrl + "/userPhoneNumber",
      requestOptions
    );

    const result = await response.text();

    console.log(result);

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    console.log("save team phoneNo error:");
    console.log(error);

    return {
      success: false,
      error: error.message,
    };
  }
},
  async insertuserworkdayinfo(data) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: data,
        redirect: "follow",
      };

      const response = await fetch(
        this.apiUrl + "/userWorkDayInfo",
        requestOptions
      );

      const status = response.status;
      const text = await response.text();

      if (!response.ok) {
        // Log detailed info for HTTP 5xx (especially 500)
        console.log(
          "save team workday info error: HTTP",
          status,
          text.substring(0, 500)
        );

        return {
          success: false,
          status,
          error: `HTTP ${status}`,
          body: text,
        };
      }

      // Try to parse response as JSON, fall back to raw text
      let parsed = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch (parseErr) {
        // Not JSON, ignore
        parsed = null;
      }

      // If backend already returns a success flag, trust it
      if (parsed && typeof parsed.success === "boolean") {
        return parsed;
      }

      // Otherwise, treat any 2xx as success
      console.log(
        "save team workday info success. Status:",
        status,
        "Preview:",
        text.substring(0, 200)
      );

      return {
        success: true,
        status,
        body: text,
      };
    } catch (error) {
      console.log("save team workday info error (exception):");
      console.log(error);
      return {
        success: false,
        error: error?.message || String(error),
      };
    }
  },
  async getTrialTeamsForNotifications() {
    try {
      let data = [];
      const response = await fetch(
        this.apiUrl + "/company/trialTeamsForNotifications",
        {
          method: "GET",
          redirect: "follow",
        },
      );
      const text = await response.text();
      if (text) {
        const parsed = JSON.parse(text);
        data = Array.isArray(parsed) ? parsed : parsed?.teams || parsed?.data || [];
      }
      return data;
    } catch (error) {
      console.log("Get trial teams for notifications error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        "Error fetching trial teams for notifications.",
      );
      return [];
    }
  },
  async saveTrialNotificationTracking(payload) {
    try {
      const response = await fetch(
        this.apiUrl + "/company/trialNotificationTracking",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          redirect: "follow",
        },
      );
      const text = await response.text();
      if (!response.ok) {
        const errMsg = text || `saveTrialNotificationTracking failed with status ${response.status}`;
        console.log("Save trial notification tracking error:", errMsg);
        return { success: false, error: errMsg };
      }
      if (text) {
        try {
          return JSON.parse(text);
        } catch (e) {
          return { success: true };
        }
      }
      return { success: true };
    } catch (error) {
      console.log("Save trial notification tracking error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        "Error saving trial notification tracking.",
      );
      return { success: false, error: error?.message || String(error) };
    }
  },
  async updateNotificationTracking(teamId, notificationType, status) {
    try {
      var myHeaders = new Headers();
      myHeaders.append("Content-Type", "application/json");
      var raw = JSON.stringify({
        teamId: teamId,
        notificationType: notificationType,
        status: status,
      });
      var requestOptions = {
        method: "POST",
        headers: myHeaders,
        body: raw,
        redirect: "follow",
      };

      var req = await fetch(
        this.apiUrl + "/company/updateNotificationTracking",
        requestOptions,
      )
        .then((response) => response.text())
        .then((result) => {
          if (result) {
            try {
              return JSON.parse(result);
            } catch (e) {
              return { success: true };
            }
          }
          return { success: true };
        })
        .catch((error) => {
          console.log("Update notification tracking error:", error);
          errorNotifyMailServer.sendEmail(
            error,
            "",
            "",
            "Error updating notification tracking.",
          );
          return { success: false, error: error };
        });
      return req;
    } catch (error) {
      console.log("Update notification tracking error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        "Error updating notification tracking.",
      );
      return { success: false, error: error };
    }
  },
  async deleteTrialTeams() {
    try {
      const res = await fetch(this.apiUrl + "/company/deleteTrialTeams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const text = await res.text();
      let result = { success: res.ok };
      if (text) {
        try {
          result = JSON.parse(text);
        } catch (e) {
          result = { success: res.ok, message: text };
        }
      }

      if (!res.ok) {
        const errMsg =
          result.errorMessage ||
          result.message ||
          `deleteTrialTeams failed with status ${res.status}`;
        console.log("deleteTrialTeams error:", errMsg);
        errorNotifyMailServer.sendEmail(
          new Error(errMsg),
          "",
          "",
          "Error deleting old trial teams.",
        );
        return { success: false, ...result };
      }

      return result;
    } catch (error) {
      console.log("deleteTrialTeams error:", error);
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        "Error deleting old trial teams.",
      );
      return { success: false, error: error?.message || String(error) };
    }
  },
  async consumeTrialSmsQuota(teamId, eventId = null, userId = null) {
    try {
      const res = await fetch(this.apiUrl + "/company/sms/trial/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ TeamId: teamId, EventId: eventId, UserId: userId }),
      });

      const text = await res.text();
      let result = { success: res.ok };
      if (text) {
        try {
          result = JSON.parse(text);
        } catch (e) {
          result = { success: res.ok, message: text };
        }
      }

      if (!res.ok) {
        const errMsg =
          result.errorMessage ||
          result.message ||
          `consumeTrialSmsQuota failed with status ${res.status}`;
        console.log("consumeTrialSmsQuota error:", errMsg);
        return { success: false, message: errMsg };
      }

      return result;
    } catch (error) {
      console.log("consumeTrialSmsQuota error:", error);
      return { success: false, message: error?.message || String(error) };
    }
  },
  async consumeTrialSmsQuotaBatch(teamId, count, eventId = null, userId = null) {
    try {
      const res = await fetch(this.apiUrl + "/company/sms/trial/consumeBatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          TeamId: teamId,
          Count: count,
          EventId: eventId,
          UserId: userId,
        }),
      });

      const text = await res.text();
      let result = { success: res.ok };
      if (text) {
        try {
          result = JSON.parse(text);
        } catch (e) {
          result = { success: res.ok, message: text };
        }
      }

      if (!res.ok) {
        const errMsg =
          result.errorMessage ||
          result.message ||
          `consumeTrialSmsQuotaBatch failed with status ${res.status}`;
        console.log("consumeTrialSmsQuotaBatch error:", errMsg);
        return { success: false, message: errMsg };
      }

      return result;
    } catch (error) {
      console.log("consumeTrialSmsQuotaBatch error:", error);
      return { success: false, message: error?.message || String(error) };
    }
  },
  async billingusage(eventId, BillingUsageDetailsJson =null) {
  try {
    const res = await fetch(this.apiUrl + "/company/billing/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ EventId: eventId, BillingUsageDetailsJson }),
    });

    const text = await res.text(); // read raw first
    console.log("billingusage status:", res.status);
    console.log("billingusage raw response:", text);

    // try parse JSON only if it looks like JSON
    try {
      return text ? JSON.parse(text) : null;
    } catch (e) {
      throw new Error("Response is not JSON: " + e.message);
    }
  } catch (error) {
    console.log("Get billing usage error:", error);
    return null;
  }
}
};
module.exports = apiObj;
