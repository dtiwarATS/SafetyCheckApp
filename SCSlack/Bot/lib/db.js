const { writeFileSync, readFileSync } = require("fs");
const path = require("path");
const parser = require("cron-parser");
const { v1: uuid } = require("uuid");
const dataDirPath = path.join(__dirname, "//Data");
const { getCron, addMinutes } = require("../lib/utility");
const { stringify, parse } = JSON;

const MailServer = require("../lib/MailServer.js");
const errorNotifyMailServer = new MailServer("html", true);

const getCompaniesData = async (teamId, userID) => {
  try {
    // console.log("teamId-" + teamId + "- userID-" + userID);
    const filePath = `${dataDirPath}/companydata.json`;
    let data = readFileSync(filePath, "utf-8");
    let CompaniesData = parse(data);
    let companies = CompaniesData.Companies;
    let filterCompany = [];
    for (let k = 0; k < companies.length; k++) {
      let company = companies[k].company;
      if (company[0].team_id == teamId) {
        filterCompany.push(company[0]);
      }
    }
    var finalCompany = [];
    if (filterCompany.length > 1) {
      for (let j = 0; j < filterCompany.length; j++) {
        var foundSuperUser = filterCompany[j].superUsers.filter(
          (user) => user.userid == userID
        );
        if (
          filterCompany[j].team_id == teamId &&
          filterCompany[j].user_id == userID
        ) {
          finalCompany = filterCompany[j];
          return finalCompany;
        } else if (
          filterCompany[j].team_id == teamId &&
          foundSuperUser.length
        ) {
          finalCompany = filterCompany[j];
          return finalCompany;
        }
      }
    } else if (filterCompany[0].team_id == teamId) {
      return filterCompany[0];
    }
    return filterCompany[0];
  } catch (error) {
    console.log(error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred get company data.`
    );
  }
};

const getCompaniesDataByFileName = async (filename) => {
  try {
    // console.log("teamId-" + teamId + "- userID-" + userID);
    const filePath = `${dataDirPath}/companydata.json`;
    let data = readFileSync(filePath, "utf-8");
    let CompaniesData = parse(data);
    let companies = CompaniesData.Companies;
    let filterCompany = [];
    for (let k = 0; k < companies.length; k++) {
      let company = companies[k].company;
      if (company[0].DataFile == filename) {
        filterCompany.push(company[0]);
      }
    }
    if (filterCompany.length > 0) {
      return filterCompany[0];
    }
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred get company data by file name.`
    );
  }
};

const updateCompanyData = async (
  newCompanyData,
  adminUserId,
  teamId,
  botAccessToken
) => {
  try {
    const filePath = `${dataDirPath}/companydata.json`;

    let CompaniesData = parse(readFileSync(filePath, "utf-8"));
    let allCompaniesArr = CompaniesData.Companies;
    let filterCompany = [];
    let filterCompanyIndex = -1;

    for (let i = 0; i < allCompaniesArr.length; i++) {
      let company = allCompaniesArr[i].company;
      if (
        company[0].user_id === adminUserId &&
        company[0].team_id === teamId &&
        company[0].bot_access_token === botAccessToken
      ) {
        filterCompany = company;
        filterCompany[0] = { ...filterCompany[0], ...newCompanyData };
        filterCompanyIndex = i;
      }
    }

    if (filterCompanyIndex != -1) {
      CompaniesData.Companies[filterCompanyIndex].company = filterCompany;
      writeFileSync(filePath, stringify(CompaniesData));
      return Promise.resolve();
    } else {
      return Promise.reject();
    }
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while updating company data.`
    );
    return Promise.reject();
  }
};

const getEventDataByName = async (eventName, filename) => {
  try {
    let eventDataObj;
    const filePath = `${dataDirPath}/${filename}`;
    let eventData = parse(readFileSync(filePath, "utf8"));
    eventDataObj = eventData.events.find((e) => e.eventname === eventName && !e.isTemplate);
    return eventDataObj;
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while geting event data by name.`
    );
  }
};
const getTemplateDataByName = async (templateName, filename) => {
  try {
    let eventDataObj;
    const filePath = `${dataDirPath}/${filename}`;
    let eventData = parse(readFileSync(filePath, "utf8"));
    eventDataObj = eventData.events.find((e) => e.templateName === templateName);
    return eventDataObj;
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while geting template data by name.`
    );
  }
};
const getTemplates = async (filename) => {
  try {
    let eventDataObj;
    const filePath = `${dataDirPath}/${filename}`;
    let eventData = parse(readFileSync(filePath, "utf8"));
    eventDataObj = eventData.events.filter((e) => e.isTemplate === true);
    var templates = [{
      "text": {
        "type": "plain_text",
        "text": 'None',
        "emoji": true
      },
      "value": 'none'
    }];
    if (eventDataObj) {
      eventDataObj.map(obj => {
        if (obj.templateName) {
          let option = {
            "text": {
              "type": "plain_text",
              "text": obj.templateName.length > 35 ? obj.templateName.slice(0, 35) + '...' : obj.templateName,
              "emoji": true
            },
            "value": obj.id
          };
          templates.push(option);
        }
      });
    }
    return templates;
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while geting event data by name.`
    );
  }
};

const getEventData = async (eventId, filename) => {
  try {
    let eventDataObj;
    const filePath = `${dataDirPath}/${filename}`;
    let allEventData = parse(readFileSync(filePath, "utf8"));
    eventDataObj = allEventData.events.find((e) => e.id === eventId);
    return eventDataObj;
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred get company data.`
    );
  }
};

const getAllEventData = async (filename, isTemplate) => {
  try {
    let eventDataArr;
    const filePath = `${dataDirPath}/${filename}`;
    let eventData = parse(readFileSync(filePath, "utf8"));
    eventDataArr = eventData.events;
    return eventDataArr;
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while geting all event data.`
    );
  }
};

const getSubEventData = async (subEventId) => {
  try {
    let subEventDataObj;
    const filePath = `${dataDirPath}/subEventsQueue.json`;
    let allSubEventData = parse(readFileSync(filePath, "utf8"));
    subEventDataObj = allSubEventData.subEvents.find(
      (e) => e.id === subEventId
    );
    return subEventDataObj;
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while geting sub event data.`
    );
  }
};

const addOrUpdtEventData = async (eventObj, filename) => {
  try {
    if (eventObj == null) return;
    const filePath = `${dataDirPath}/${filename}`;

    let eventData = parse(readFileSync(filePath, "utf8"));

    // check if event database has any event with eventObj.id
    let index = eventData.events.findIndex((e) => e.id === eventObj.id);

    if (index !== -1) {
      eventData.events[index] = eventObj;
    } else {
      eventData.events.push(eventObj);
    }

    writeFileSync(filePath, stringify(eventData));
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while add or updating event data.`
    );
  }
};

const addFeedbackData = async (feedbackDataObj) => {
  try {
    const filePath = `${dataDirPath}/feedbackData.json`;

    let allFeedbackJSON = parse(readFileSync(filePath, "utf8"));

    if (allFeedbackJSON.feedbackData) {
      allFeedbackJSON.feedbackData.push(feedbackDataObj);
    }

    writeFileSync(filePath, stringify(allFeedbackJSON));
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while saving feedback data.`
    );
  }
};

const updateMemberResponseInEvent = async (
  eventId,
  userId,
  responseData,
  filename,
  runAt = null,
  responseMetadata = null
) => {
  try {
    if (eventId == null) return;
    const filePath = `${dataDirPath}/${filename}`;

    let eventData = parse(readFileSync(filePath, "utf8"));

    // check if event database has any event with eventId
    let index = eventData.events.findIndex((e) => e.id === eventId);

    if (index !== -1) {
      let mIndex = eventData.events[index].members.findIndex(
        (m) => m.userid === userId
      );

      if (mIndex !== -1) {
        let memberData = eventData.events[index].members[mIndex];
        memberData = { ...memberData, ...responseData };

        if (runAt != null) {
          if (
            memberData.recurrResponse != null &&
            memberData.recurrResponse.length > 0
          ) {
            const recurrResponse = memberData.recurrResponse.filter(
              (resp) => resp.runAt === runAt
            );
            if (recurrResponse != null && recurrResponse.length > 0) {
              if (responseData.response != null) {
                recurrResponse[0]["response"] = responseData.response;
              }
              if (responseData.responsevalue != null) {
                recurrResponse[0]["responsevalue"] = responseData.responsevalue;
              }
              if (responseData.comment != null) {
                recurrResponse[0]["comment"] = responseData.comment;
              }
              if (responseMetadata != null) {
                recurrResponse[0]["responseMetadata"] = responseMetadata;
              }
            }
          }
        } else {
          memberData["responseMetadata"] = responseMetadata;
        }

        eventData.events[index].members[mIndex] = memberData;

        writeFileSync(filePath, stringify(eventData));
        return eventData.events[index];
      }
    } else {
      console.log(
        `From updateMemberResponseInEvent: no event found with with id ${eventId} `
      );
    }
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while updating members response in event.`
    );
  }
};

const getAllCompaniesData = async () => {
  try {
    // console.log("teamId-" + teamId + "- userID-" + userID);
    const filePath = `${dataDirPath}/companydata.json`;
    let data = readFileSync(filePath, "utf-8");
    let CompaniesData = parse(data);
    let companies = CompaniesData.Companies;
    return companies;
  } catch (error) {
    console.log(error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred get company data.`
    );
  }
};

/*const addRecurrSubEvents = async (eventObj) => {
  const {
    id,
    eventname,
    eventDesc,
    eventType,
    occursEvery,
    eventStartTime,
    eventEndTime,
    eventReportTime,
    eventDataFileName,
    timeZone,
  } = eventObj;
  try {
    if (eventObj == null || eventType !== "recurring") return;

    const filePath = `${dataDirPath}/subEventsQueue.json`;

    let allSubEventData = parse(readFileSync(filePath, "utf8"));

    let subEventTypeArr = [
      { subEventType: "checkin", cron: getCron(eventStartTime, occursEvery) },
      {
        subEventType: "checkin-report",
        cron: getCron(addMinutes(eventStartTime, eventReportTime), occursEvery),
      },
      { subEventType: "checkout", cron: getCron(eventEndTime, occursEvery) },
      {
        subEventType: "checkout-report",
        cron: getCron(addMinutes(eventEndTime, eventReportTime), occursEvery),
      },
    ];

    for (let i = 0; i < subEventTypeArr.length; i++) {
      const options = { tz: timeZone };

      let interval = parser.parseExpression(subEventTypeArr[i].cron, options);
      let nextRunAtUTC = interval.next().toISOString();

      // console.log({ interval, nextRunAtUTC });

      let newSubEventEntry = {
        id: uuid(),
        eid: id,
        eventDataFileName,
        eventName: eventname,
        eventDesc: eventDesc,
        subEventType: subEventTypeArr[i].subEventType,
        cron: subEventTypeArr[i].cron,
        runAt: nextRunAtUTC,
        timeZone,
        completed: false,
      };

      allSubEventData.subEvents = [
        ...allSubEventData.subEvents,
        newSubEventEntry,
      ];
    }

    writeFileSync(filePath, stringify(allSubEventData));
  } catch (error) {
    console.log(error);
  }
};*/

const addRecurrSubEvents = async (eventObj) => {
  const {
    id,
    eventname,
    //eventDesc,
    eventType,
    occursEvery,
    eventStartDate,
    eventStartTime,
    eventEndDate,
    eventEndTime,
    eventDataFileName,
    timeZone,
  } = eventObj;
  try {
    if (eventObj == null || eventType !== "recurring") return;

    const filePath = `${dataDirPath}/subEventsQueue.json`;

    let allSubEventData = parse(readFileSync(filePath, "utf8"));

    let subEventTypeArr = {
      subEventType: "recurringIncidentEvent",
      cron: getCron(eventStartTime, occursEvery),
    };

    const options = { tz: timeZone };

    let interval = parser.parseExpression(subEventTypeArr.cron, options);
    let nextRunAtUTC = interval.next().toISOString();

    // console.log({ interval, nextRunAtUTC });

    let newSubEventEntry = {
      id: uuid(),
      eid: id,
      eventDataFileName,
      eventName: eventname,
      //eventDesc: eventDesc,
      eventStartDate: eventStartDate,
      eventStartTime: eventStartTime,
      eventEndDate: eventEndDate,
      eventEndTime: eventEndTime,
      subEventType: subEventTypeArr.subEventType,
      cron: subEventTypeArr.cron,
      runAt: nextRunAtUTC,
      lastRunAt: "",
      timeZone,
      completed: false,
    };

    allSubEventData.subEvents = [
      ...allSubEventData.subEvents,
      newSubEventEntry,
    ];

    writeFileSync(filePath, stringify(allSubEventData));
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while saving sub event data.`
    );
  }
};

// reset member's checkin/checkout details from event data
const resetEventMemberData = async (eventId, filename) => {
  try {
    if (!eventId || !filename) return;

    const filePath = `${dataDirPath}/${filename}`;
    let allEventData = parse(readFileSync(filePath, "utf8"));
    let updatedEventData = {};

    // check if event database has any event with eventId
    let index = allEventData.events.findIndex((e) => e.id === eventId);

    if (index !== -1) {
      let eventObj = allEventData.events[index];

      let memberData = eventObj.members.map((m) => {
        return {
          ...m,
          checkInMsgDelivered: false,
          checkOutMsgDelivered: false,
          checkInAt: "",
          checkOutAt: "",
        };
      });

      eventObj.members = memberData;
      updatedEventData = eventObj;

      return updatedEventData;
    } else {
      console.log(
        `Error: from resetEventMemberData: no event found with with id ${eventId} `
      );
    }

    // reset completed flag in sub Event Data
    const subEventFilePath = `${dataDirPath}/subEventsQueue.json`;
    let allSubEventData = parse(readFileSync(subEventFilePath, "utf8"));

    const updatedSubEventArr = allSubEventData.subEvents.map((e) =>
      e.eid === eventId ? { ...e, completed: false } : e
    );
    allSubEventData.subEvents = updatedSubEventArr;

    writeFileSync(subEventFilePath, stringify(allSubEventData));
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred in resetEventMemberData function.`
    );
  }
};

// delete event data
const deleteEventData = async (eventId, dataFilename) => {
  try {
    const eventFilePath = `${dataDirPath}/${dataFilename}`;
    const subEventsFilePath = `${dataDirPath}/subEventsQueue.json`;

    const allEventData = await getAllEventData(dataFilename);
    const eventData = allEventData.find((e) => e.id === eventId);

    if (eventData) {
      if (eventData.eventType === "recurring" && !eventData.isTemplate) {
        let allSubEventData = parse(readFileSync(subEventsFilePath, "utf8"));

        let newSubEventData = { subEvents: [] };
        newSubEventData.subEvents = allSubEventData.subEvents.filter(
          (e) => e.eid != eventData.id
        );

        writeFileSync(subEventsFilePath, stringify(newSubEventData));
      }

      let newEventData = { events: [] };
      newEventData.events = allEventData.filter((e) => e.id != eventData.id);

      writeFileSync(eventFilePath, stringify(newEventData));
      return Promise.resolve();
    } else {
      return Promise.reject();
    }
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while deleting event data.`
    );
    return Promise.reject();
  }
};

// close or reOpen Incident
const updateIncidentStatus = async (
  eventId,
  dataFilename,
  isIncidentClosed
) => {
  try {
    const eventFilePath = `${dataDirPath}/${dataFilename}`;
    let allEventData = parse(readFileSync(eventFilePath, "utf8"));
    let incType = "";
    for (let e = 0; e < allEventData.events.length; e++) {
      const inc = allEventData.events[e];
      if (inc.id == eventId) {
        inc["isIncidentClosed"] = isIncidentClosed;
        incType = inc.eventType;
        writeFileSync(eventFilePath, stringify(allEventData));
        break;
      }
    }

    if (incType == "recurring") {
      const subEventFilePath = `${dataDirPath}/subEventsQueue.json`;
      let allSubEventData = parse(readFileSync(subEventFilePath, "utf8"));

      for (let se = 0; se < allSubEventData.subEvents.length; se++) {
        const subInc = allSubEventData.subEvents[se];
        if (subInc.eid == eventId) {
          subInc["isIncidentClosed"] = isIncidentClosed;
          writeFileSync(subEventFilePath, stringify(allSubEventData));
          break;
        }
      }
    }
    return Promise.resolve();
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred while updating incident status.`
    );
    return Promise.reject();
  }
};

module.exports = {
  getCompaniesData,
  getCompaniesDataByFileName,
  updateCompanyData,
  getEventData,
  getEventDataByName,
  getTemplateDataByName,
  getTemplates,
  getAllEventData,
  getSubEventData,
  addOrUpdtEventData,
  addRecurrSubEvents,
  addFeedbackData,
  updateMemberResponseInEvent,
  resetEventMemberData,
  deleteEventData,
  updateIncidentStatus,
  getAllCompaniesData
};
