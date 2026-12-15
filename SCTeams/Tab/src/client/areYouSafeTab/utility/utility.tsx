export const formatedDate = (format, date = null, is12HoursFormat = false) => {
  if (date == null) {
    date = new Date();
  }

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  let d = new Date(date),
    month = "" + (d.getMonth() + 1),
    day = "" + d.getDate(),
    year = d.getFullYear().toString(),
    hours = d.getHours().toString(),
    minutes = d.getMinutes().toString(),
    ampm = "",
    mmm = monthNames[Number(month) - 1],
    seconds = d.getSeconds().toString();
  if (month.length < 2) {
    month = "0" + month;
  }
  if (day.length < 2) {
    day = "0" + day;
  }

  if (is12HoursFormat) {
    ampm = Number(hours) >= 12 ? "PM" : "AM";
    hours = (((Number(hours) + 11) % 12) + 1).toString();
  }

  if (hours.length < 2) {
    hours = "0" + hours;
  }
  if (minutes.length < 2) {
    minutes = "0" + minutes;
  }
  if (seconds.length < 2) {
    seconds = "0" + seconds;
  }

  let newDate = format
    .replace("mmm", mmm)
    .replace("MM", month)
    .replace("dd", day)
    .replace("yyyy", year)
    .replace("hh", hours)
    .replace("mm", minutes)
    .replace("tt", ampm)
    .replace("ss", seconds);
  return newDate;
};
