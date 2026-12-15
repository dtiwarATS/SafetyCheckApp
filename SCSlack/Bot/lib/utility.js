const moment = require("moment");

const convertFrom24To12Format = (time24) => {
  const [sHours, minutes] = time24.match(/([0-9]{1,2}):([0-9]{2})/).slice(1);
  const period = +sHours < 12 ? "AM" : "PM";
  const hours = +sHours % 12 || 12;

  return `${hours}:${minutes} ${period}`;
};

const convertTime12to24 = (time12h) => {
  const [time, modifier] = time12h.split(' ');

  let [hours, minutes] = time.split(':');

  if (hours === '12') {
    hours = '00';
  }

  if (modifier === 'PM') {
    hours = parseInt(hours, 10) + 12;
  }

  if(hours.length == 1){
    hours = "0" + hours;
  }

  return `${hours}:${minutes}`;
}

const addMinutes = (time12hrStr, minsToAdd) => {
  return moment(time12hrStr, "h:mm A").add(minsToAdd, "minutes").format("LT");
};

const getCron = (time12hrStr, weekDaysArr) => {
  const [time, modifier] = time12hrStr.split(" ");

  let [hours, minutes] = time.split(":");

  if (hours === "12") {
    hours = "00";
  }

  if (modifier === "PM") {
    hours = parseInt(hours, 10) + 12;
  }

  const weekDayCron = weekDaysArr.join(",");

  return `${minutes} ${hours} * * ${weekDayCron}`;
};

const formatDate = (date, format) => {
  let d = new Date(date),
      month = '' + (d.getMonth() + 1),
      day = '' + d.getDate(),
      year = d.getFullYear();

  if (month.length < 2){ 
    month = '0' + month;   
  }  
  if (day.length < 2){
    day = '0' + day;
  }

  let newDate = format.replace("MM",month).replace("dd",day).replace("yyyy",year);
  return newDate;
}

function sanitizeSmsText(text) {
  if (text == null || text === "") return text ?? "";
  return String(text)
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2015]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0F\u200D]/g, "")
    .trim();
}

module.exports = {
  convertFrom24To12Format,
  convertTime12to24,
  getCron,
  addMinutes,
  formatDate,
  sanitizeSmsText,
};
