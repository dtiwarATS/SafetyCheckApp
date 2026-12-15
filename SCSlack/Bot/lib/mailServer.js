var nodemailer = require("nodemailer");

class MailServer {
  constructor(emailBodyType, isErrorNotification = false) {
    this.emailBodyType = emailBodyType;
    this.isErrorNotification = isErrorNotification;

    const port = process.env.PORTS ? parseInt(process.env.PORTS, 10) : undefined;
    const secure =
      typeof process.env.SSL === "string"
        ? process.env.SSL.toLowerCase() === "true"
        : Boolean(process.env.SSL);

    this.transporter = nodemailer.createTransport({
      host: process.env.HOST_NAME,
      port,
      secure,
      auth: {
        user: process.env.AUTH_USER,
        pass: process.env.AUTH_PASS,
      },
    });

   
  }

  getErrorEmailBody(err, workspaceName, userId, additionalMsg) {
    let errMessage = err.message == null ? err : err.message;
    return (
      "Hi,<br/> <br />" +
      "Error occured for <b>" +
      workspaceName +
      "</b>." +
      "<br /> <br /> <b>Message</b>: " +
      additionalMsg +
      "<br /> <br /> <b>UserId</b>: " +
      userId +
      "<br /> <br /> <b>Error message</b>: " +
      errMessage +
      "<br /> <br /> <b>Error stack</b>:<pre>" +
      err.stack +
      "</pre>" +
      "<br /> <br /> Thank You," +
      "<br /> Safety Check slack bot."
    );
  }

  getStatusEmailBody(workspaceName, subject) {
    return (
      "Hi,<br/> <br />" +
      "Started sending safety check messsages <b>" +
      workspaceName +
      "<br /> <br /> <b>Event Name</b>: " +
      subject +
      "</b>." +
      "<br /> <br /> Thank You," +
      "<br /> Safety Check slack bot."
    );
  }

  async sendEmail(
    emailBody,
    workspaceName = "",
    userId = "",
    additionalMsg = "",
    subject = "",
    to = "dtiwari@ats360.com,npingale@ats360.com",
    excelBuffer
  ) {
    let errMessage = emailBody.message == null ? emailBody : emailBody.message;
    try {
      const mailOptions = {
        from: process.env.ADMIN_EMAIL,
        to: process.env.ADMIN_EMAIL,
        subject: subject,
        priority: process.env.APP_NAME=="Spotify"?"high":"low"
      };

      if (this.isErrorNotification) {
        const errorDate = new Date();
        const appName = process.env.APP_NAME || "AreYouSafe";
        mailOptions.subject = `${appName} | Slack App | Error Notification | ${errorDate.toDateString()} ${errorDate.toLocaleTimeString()}`;
        mailOptions.to = process.env.ERROR_NOTIFIATION_EMAIL;
        emailBody = this.getErrorEmailBody(
          emailBody,
          workspaceName,
          userId,
          additionalMsg
        );
      } else {
        mailOptions.to = to;
        emailBody = emailBody + " <br />" + additionalMsg;
      }

      mailOptions[this.emailBodyType] =
        this.emailBodyType == "text" ? emailBody.toString() : emailBody; //emailBodyType "text" or "html"

      if (excelBuffer) {
        mailOptions.attachments = [
          {
            filename: "WorkDay_Report.xlsx",
            content: excelBuffer,
          },
        ];
      }

      // Promise-style: don't pass a callback when using await.
      const info = await this.transporter.sendMail(mailOptions);
      console.log("Email sent:");
    } catch (err) {
      console.log("Email send failed:");
    }
  }
  sendStatusEmail(workspaceName = "", subject = "", index = 0) {
    let emailBody = "";
    try {
      const mailOptions = {
        from: process.env.ADMIN_EMAIL,
        to: process.env.ADMIN_EMAIL,
        subject: subject,
      };

      const errorDate = new Date();
      const appName = process.env.APP_NAME || "AreYouSafe";
      mailOptions.subject = `${appName} | Slack App | Safety Check Notification| Counter ${index} | ${errorDate.toDateString()} ${errorDate.toLocaleTimeString()}`;
      mailOptions.to = process.env.ERROR_NOTIFIATION_EMAIL;
      emailBody = this.getStatusEmailBody(workspaceName, subject);

      mailOptions[this.emailBodyType] =
        this.emailBodyType == "text" ? emailBody.toString() : emailBody; //emailBodyType "text" or "html"

      this.transporter.sendMail(mailOptions, function (error, info) {
        if (error) {
          console.log(error);
        } else {
          console.log("Email sent: " + info.response);
        }
      });
    } catch (err) {
      console.log(err);
    }
  }
}

module.exports = MailServer;
