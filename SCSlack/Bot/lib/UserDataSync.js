const axios = require("axios");
const { getAllCompaniesData } = require("../lib/db");
const { writeFileSync, readFileSync, existsSync, appendFile } = require("fs");

const path = require("path");
const { stringify, parse } = JSON;
const getUserProfileByUserId = async () => {
  const uninstalledCompanies = [];
  const tooManyRequest = [];
  const abortedError = [];
  const completed = [];
  const allCompanyData = await getAllCompaniesData();
  console.log(`Total Records Found ${allCompanyData.length}`);
  allCompanyData.forEach(async (company, index) => {
    console.log(
      `Started Processing Record ${index + 1} of ${allCompanyData.length}`
    );
    const { bot_access_token, team_id } = company.company[0];
    try {
      const AuthStr = "Bearer ".concat(bot_access_token);
      const responseData = await axios.get(`https://slack.com/api/users.list`, {
        headers: { Authorization: AuthStr },
      });
      const getUserDetailsFromSlack = [];
      if (!responseData.data.ok) {
        uninstalledCompanies.push({ company, error: responseData.data });
        return;
      }
      completed.push({ company });
      let memberData = responseData.data.members;
      memberData.forEach((m) => {
        if (m.is_bot == false && m.deleted == false && m.id != "USLACKBOT") {
          getUserDetailsFromSlack.push({
            userId: m.id,
            userName: m.profile.real_name,
            timeZone: m.tz,
            guestUser: m.is_restricted,
          });
        }
      });
      if (getUserDetailsFromSlack && getUserDetailsFromSlack.length) {
        try {
          const usrInfoDirPath = path.join(__dirname, "//Data");
          const filePath = `${usrInfoDirPath}/userInfo.json`;
          let userInfos = parse(readFileSync(filePath, "utf8"));
          let objUserData = userInfos.userInfo.find(
            (e) => e.teamId === team_id
          );
          if (!objUserData) {
            userInfos.userInfo.push = {
              teamId: team_id,
              teamMembers: getUserDetailsFromSlack,
            };
          } else {
            objUserData.teamMembers = getUserDetailsFromSlack;
          }
          writeFileSync(filePath, stringify(userInfos));
        } catch (err) {
          console.log("trying to save in json", { err });
        }
      }
    } catch (err) {
      if (err.message.indexOf("429") != -1) {
        tooManyRequest.push({ company, error: err.message });
      } else if (err.message.indexOf("aborted") != -1) {
        abortedError.push({ company, error: err.message });
      } else {
        uninstalledCompanies.push({ company, error: err.message });
      }
    }
  });
  console.log({
    uninstalledCompanies,
    tooManyRequest,
    abortedError,
    completed,
  });
};

module.exports = {
  getUserProfileByUserId,
};
