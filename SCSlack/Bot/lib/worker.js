// const { workerData, parentPort } = require("worker_threads");
// const axios = require("axios");
// var fs = require("fs");
// var path = require("path");
// const { response } = require("express");

// var data = fs.readFileSync(
//   path.join(__dirname, "//Data//companydata.json"),
//   "utf-8"
// );
// var CompaniesData = JSON.parse(data);
// var companies = CompaniesData.Companies;

// You can do any heavy stuff here, in a synchronous way
// without blocking the "main thread"

// function getUserPresenceData(allMembers, bottoken) {
//   allMembers.forEach(async ({ id, deleted, is_bot, name }) => {
//     if (is_bot === false && deleted === false && id !== "USLACKBOT") {
//       try {
//         const response = await axios.get(
//           `https://slack.com/api/users.getPresence?token=${bottoken}&user=${id}`
//         );

//         if (response.data.ok) {
//           console.log(`${name} => ${response.data.presence}`);
//         } else if (!response.data.ok && response.data.error) {
//           console.log(`${response.data.error}`);
//         }
//       } catch (error) {
//         console.log(
//           `Error from Worker.js while fetching UserPresence Data:-${error} with bottoken:${bottoken} and userid=${id}`
//         );
//       }
//     }
//   });
// }

// function getUserPresenceData(allMembers, bottoken) {
//   for (let i = 0; i < allMembers.length; i++) {
//     setTimeout(() => {
//       let { id, deleted, is_bot, name } = allMembers[i];
//       if (is_bot === false && deleted === false && id !== "USLACKBOT") {
//         axios
//           .get(
//             `https://slack.com/api/users.getPresence?token=${bottoken}&user=${id}`
//           )
//           .then((response) => {
//             if (response.data.ok) {
//               console.log(`${name} => ${response.data.presence}`);
//             } else if (!response.data.ok && response.data.error) {
//               console.log(`${response.data.error}`);
//             }
//           })
//           .catch((error) => {
//             console.log(
//               `Error from Worker.js while fetching UserPresence Data:-${error} with bottoken:${bottoken} and userid=${id}`
//             );
//           });
//       }
//     }, 30 * 1000);
//   }
// }

// function updateUserPresenceData(allCompaniesData) {
//   allCompaniesData.forEach(async (eachCompanyData) => {
//     try {
//       let bottoken = eachCompanyData.company[0].bot_access_token;
//       const response = await axios.get(
//         `https://slack.com/api/users.list?token=${bottoken}`
//       );

//       if (response.data.ok) {
//         const memberData = await response.data.members;
//         setTimeout(async () => {
//           await getUserPresenceData(memberData, bottoken);
//         }, 10000);
//       } else if (!response.data.ok && response.data.error) {
//         console.log(`${response.data.error}`);
//       }
//     } catch (error) {
//       console.log(
//         `Error from Worker.js while fetching UserList Data:-${error}`
//       );
//     }
//   });
// }

// function updateUserPresenceData(allCompaniesData) {
//   for (let i = 0; i < allCompaniesData.length; i++) {
//     let bottoken = allCompaniesData[i].company[0].bot_access_token;
//     axios
//       .get(`https://slack.com/api/users.list?token=${bottoken}`)
//       .then((response) => {
//         if (response.data.ok) {
//           const memberData = response.data.members;
//           getUserPresenceData(memberData, bottoken);
//         } else if (!response.data.ok && response.data.error) {
//           console.log(`${response.data.error}`);
//         }
//       })
//       .catch((error) => {
//         console.log(
//           `Error from Worker.js while fetching UserList Data:-${error}`
//         );
//       });
//   }
// }

//'setInterval(() => {
// parentPort.postMessage(updateUserPresenceData(companies));
//}, 10 * 1000);
