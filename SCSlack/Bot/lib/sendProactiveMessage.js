// const { WebClient } = require("@slack/web-api");
// //const CompaniesData = require("./Data/companydata_prod.json");
// const proactiveMsgAttchmnt = require("../attachments/FollowUpMessage.json");

// const sendProactiveMessage = async () => {
//     var errorobj=[];
//   try {
//     let proactiveMsgAttachment = JSON.parse(
//       JSON.stringify(proactiveMsgAttchmnt)
//     );
//     try {
//       var data = {};
//       var requestOptions = {
//         method: "GET",
//         redirect: "follow",
//       };
//       var req = await fetch(
//         "http://localhost:5131/GetTeamForMessage",
//         requestOptions
//       )
//         .then((response) => response.text())
//         .then(async (result) => {
//           console.log({ result: result });
//           let Cdata=JSON.parse(result)
//           for (let i = 0; i < Cdata.length; i++) {
//             let eachCompany = Cdata[i];
//             const { user_id, bot_access_token } = eachCompany;
//              console.log({ user_id, bot_access_token });

//             const client = new WebClient(bot_access_token);
//             const msgText = ``;
//             const msgAttachment = [proactiveMsgAttachment];

//             try {
//               const result = await client.users.info({
//                 user: user_id,
//               });

//               if (result && result.ok) {
//                 let user_name = result.user.profile.real_name;
//                 console.log("user_name >> ", user_name);

//                 if (user_name) {
//                   const response = await client.conversations.open({
//                     users: user_id,
//                   });

//                   await client.chat.postMessage({
//                     channel: response.channel.id,
//                     text: msgText,
//                     attachments: msgAttachment ? msgAttachment : [],
//                   });
//                 }
//               }
//             } catch (error) {
//                 errorobj.push(Cdata[i])
//               console.log(`API ERROR: ${error}`);
//             }
//           }
//         })
//         .catch((error) => {
//           console.log("Get GetTeamForMessage Details error:" + { error });
          
//           data = {};
//         });
//     } catch (error) {
//       console.log("Get Company Details error:" + { error });
      
//     }
//     //let allCompaniesData = CompaniesData.Companies;

//     console.log("total companies installed >> ");
//     console.log("who not send Message",errorobj);

//     // for (let i = 0; i < allCompaniesData.length; i++) {
//     //   let eachCompany = allCompaniesData[i].company[0];
//     //   const { user_id, bot_access_token } = eachCompany;
//     //   // console.log({ user_id, bot_access_token });

//     //   const client = new WebClient(bot_access_token);
//     //   const msgText = ``;
//     //   const msgAttachment = [proactiveMsgAttachment];

//     //   try {
//     //     const result = await client.users.info({
//     //       user: user_id,
//     //     });

//     //     if (result && result.ok) {
//     //       let user_name = result.user.profile.real_name;
//     //       console.log("user_name >> ", user_name);

//     //       if (user_name) {
//     //         const response = await client.conversations.open({
//     //           users: user_id,
//     //         });

//     //         await client.chat.postMessage({
//     //           channel: response.channel.id,
//     //           text: msgText,
//     //           attachments: msgAttachment ? msgAttachment : [],
//     //         });
//     //       }
//     //     }
//     //   } catch (error) {
//     //     console.log(`API ERROR: ${error}`);
//     //   }
//     // }
//   } catch (err) {
//     console.log(`ERROR: ${err}`);
//   }
// };

// // kicks off the script
// module.exports = sendProactiveMessage


