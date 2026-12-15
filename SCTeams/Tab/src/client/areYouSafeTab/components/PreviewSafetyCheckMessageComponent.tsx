import React from "react";
import { Card, Button, Row, Col } from "react-bootstrap";
import { useTranslation } from "../utils/translations";

type previewType = {
  safetyCheckMessageText?: any;
  incPreviewGuidanceText?: any;
  incPreviewAdditionalInfoText?: string;
  incPreviewTravelUpdateText?: any;
  incPreviewContactInfoText?: any;
  incPreviewSituationText?: any;
  showTypeDescription?: boolean;
  incType?: string;
  showGuidance?: boolean;
  showAdditionalInfo?: boolean;
  showTravelUpdate?: boolean;
  showSituation?: boolean;
};

const PreviewSafetyCheckMessageComponent: React.FC<previewType> = (props) => {
  const { t } = useTranslation();
  let TravelUpdateText: any = "";
  let guidanceText: any = "";
  if (props.incType == "Safety Alert") {
    guidanceText =
      "Shelter in place: Secure all equipment, shut down non-critical operations, and move to a designated safe area until the weather clears. Do not attempt to leave the premises until it is declared safe.";
  } else if (props.incType == "Important Bulletin") {
    guidanceText =
      "If you have been affected by the production line accident at our manufacturing facility, please reach out our human resources (HR) department.";
  } else if (props.incType == "Travel Advisory") {
    guidanceText =
      "If you are currently in Ukraine, we recommend that you leave immediately and make necessary arrangements to ensure your safety. If you must travel to Ukraine, please take extreme caution, be vigilant, and avoid large gatherings and protests.";
  }
  if (props.incPreviewGuidanceText != null) {
    guidanceText = props.incPreviewGuidanceText
      .toString()
      .split("\\n")
      .map((item, index) => {
        return (
          <>
            <span key={index}>{item}</span>
            <br />
          </>
        );
      });
  }
  let additionalInfoText: any = "";
  if (props.incType == "Important Bulletin") {
    additionalInfoText =
      "We are currently working with local authorities and conducting an internal investigation to determine the cause of the incident and identify any opportunities for improvement in our safety protocols. We will keep you updated as more information becomes available.";
  } else if (props.incType == "Stakeholder Notice") {
    additionalInfoText = `Impact on operations: We had to halt production on the affected line. This may result in delays in fulfilling customer orders.Safety and environmental concerns: Equipment malfunction did not cause injuries or environmental damage.\n\nContingency plan: Our engineering team is working to diagnose the issue and repair equipment as quickly as possible. In the meantime, we have implemented alternative production methods to meet promised deliverables.`;
  }
  //let additionalInfoText: any = "";
  if (props.incPreviewAdditionalInfoText != null) {
    additionalInfoText = props.incPreviewAdditionalInfoText
      .toString()
      .split("\\n")
      .map((item, index) => {
        return (
          <>
            <span key={index}>{item}</span>
            <br />
          </>
        );
      });
  }
  if (props.incType == "Travel Advisory") {
    TravelUpdateText =
      "Due to recent political unrest and security concerns in Ukraine, we advise you to avoid non-essential travel to the area until further notice.";
  }
  if (props.incPreviewTravelUpdateText != null) {
    TravelUpdateText = props.incPreviewTravelUpdateText;
  }

  let contactInfoText: any = "";
  if (props.incType == "Travel Advisory") {
    contactInfoText =
      "For help while abroad, contact us at +1-343-555-1212 or email at travelerhelp@example.com.";
  }
  if (props.incPreviewContactInfoText != null) {
    contactInfoText = props.incPreviewContactInfoText
      .toString()
      .split("\\n")
      .map((item, index) => {
        return (
          <>
            <span key={index}>{item}</span>
            <br />
          </>
        );
      });
  }

  let situationText: any = "";
  if (props.incType == "Stakeholder Notice") {
    situationText = `On [date], an equipment malfunction caused a power surge that damaged several pieces of equipment on the production line. Our team is investigating the root cause of the issue to prevent similar incidents from happening in the future.`;
  }
  if (props.incPreviewSituationText != null) {
    situationText = props.incPreviewSituationText
      .toString()
      .split("\\n")
      .map((item, index) => {
        return (
          <>
            <span key={index}>{item}</span>
            <br />
          </>
        );
      });
  }

  const getTypeDescription = () => {
    let incTypeDescription = <></>;

    switch (props.incType) {
      case "Safety Check":
        incTypeDescription = (
          <>Check if your employees are safe or need assistance.</>
        );
        break;
      case "Safety Alert":
        incTypeDescription = (
          <>
            Notify your employees about a potential danger that needs immediate
            attention and offer preventive measures.
          </>
        );
        break;
      case "Important Bulletin":
        incTypeDescription = (
          <>Pass on the official news or post-incident updates to your team.</>
        );
        break;
      case "Travel Advisory":
        incTypeDescription = (
          <>
            Provide caution against traveling to a destination for your folks on
            business trips.
          </>
        );
        break;
      case "Stakeholder Notice":
        incTypeDescription = (
          <>
            Give incident briefings to your crisis management team and key
            stakeholders.
          </>
        );
        break;
    }
    return incTypeDescription;
  };

  const getHeaderText = () => {
    // let headerText = "";
    // switch (props.incType) {
    //   case "Safety Check":
    //     headerText = "Safety check notification preview";
    //     break;
    //   case "Safety Alert":
    //     headerText = "Safety alert notification preview";
    //     break;
    //   case "Important Bulletin":
    //     headerText = "Important bulletin notification preview";
    //     break;
    //   case "Travel Advisory":
    //     headerText = "Travel advisory notification preview";
    //     break;
    //   case "Stakeholder Notice":
    //     headerText = "Stakeholder notice notification preview";
    //     break;
    // }
    //return headerText;
    return "Preview";
  };
  return (
    <>
      {/* {props.showTypeDescription && (
        <Card border="primary">
          <Card.Body>{getTypeDescription()}</Card.Body>
        </Card>
      )} */}
      <Card border="primary">
        <Card.Header>{getHeaderText()}</Card.Header>
        <Card.Body>
          <Row>
            <Col>
              <h4>{t("hello")}</h4>
              {props.incType !== "Not Responded" && <hr />}
            </Col>
          </Row>
          <Row>
            <Col>
              <div
                id="lblSafetyCheckMessageText"
                tabIndex={0}
                role="region"
                aria-label={t("message") || "Message"}
                aria-live="polite"
                aria-atomic="true"
                style={{ display: "block", outline: "none" }}
              >
                {props.safetyCheckMessageText}
              </div>
            </Col>
          </Row>
          {props.incType == "Safety Check" && (
            <Row>
              <Col>
                <br />
                <div>
                  <Row>
                    <Col
                      xl="auto"
                      lg="auto"
                      md="auto"
                      sm="auto"
                      className="inc-preview-action-div"
                    >
                      <Button variant="outline-primary">{t("iAmSafe")}</Button>
                    </Col>
                    <Col
                      xl="auto"
                      lg="auto"
                      md="auto"
                      sm="auto"
                      className="inc-preview-action-div"
                    >
                      <Button variant="outline-primary">
                        {t("iNeedAssistance")}
                      </Button>
                    </Col>
                  </Row>
                </div>
              </Col>
            </Row>
          )}
          {props.showTravelUpdate && (
            <>
              <Row>
                <Col>
                  <br />
                  <div>
                    <b>Travel Update:</b>
                  </div>
                </Col>
              </Row>
              <Row>
                <Col>
                  <div id="lblTravelUpdateText">{TravelUpdateText}</div>
                </Col>
              </Row>
            </>
          )}
          {props.showGuidance && (
            <div
              style={{
                display: props.incType == "Safety Check" ? "none" : "block",
              }}
            >
              <Row>
                <Col>
                  <br />
                  <div>
                    <b>Guidance:</b>
                  </div>
                </Col>
              </Row>
              <Row>
                <Col>
                  <div id="lblGuidanceText">{guidanceText}</div>
                </Col>
              </Row>
            </div>
          )}
          {props.showSituation && (
            <>
              <Row>
                <Col>
                  <br />
                  <div>
                    <b>Situation:</b>
                  </div>
                </Col>
              </Row>
              <Row>
                <Col>
                  <div id="lblSituationText">{situationText}</div>
                </Col>
              </Row>
            </>
          )}
          {props.showAdditionalInfo && (
            <>
              <Row>
                <Col>
                  <br />
                  <div>
                    <b>Additional Information:</b>
                  </div>
                </Col>
              </Row>
              <Row>
                <Col>
                  <div id="lblAdditionalInfoText">{additionalInfoText}</div>
                </Col>
              </Row>
            </>
          )}
          {props.showTravelUpdate && (
            <>
              <Row>
                <Col>
                  <br />
                  <div>
                    <b>Contact Information:</b>
                  </div>
                </Col>
              </Row>
              <Row>
                <Col>
                  <div id="lblContactInfoText">{contactInfoText}</div>
                </Col>
              </Row>
            </>
          )}
        </Card.Body>
      </Card>
    </>
  );
};

export const MessagePreviewComp = React.memo(
  PreviewSafetyCheckMessageComponent
);
