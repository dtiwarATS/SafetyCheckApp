require("dotenv").config();
const sendIntegrationStatusEmail = async (emailBody, to, subject, build) => {
  try {
    var myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    var raw = JSON.stringify({ emailBody, to, subject, build });

    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow",
    };

    await fetch(
      `${process.env.EMAILAPI}/sendWorkDayIntegrationStatusEmail`,
      requestOptions
    )
      .then((response) => response.text())
      .catch((error) => {
        console.log("sending email error:" + { error });
      });
  }
  catch (error) {

  }
};

module.exports = sendIntegrationStatusEmail;
