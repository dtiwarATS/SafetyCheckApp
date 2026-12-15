import React, { useState, useEffect } from "react";
import { Button, Modal, ModalBody, Row, Col, Form } from "react-bootstrap";
import {} from "@fluentui/react-teams";
import { CalendarIcon } from "@fluentui/react-northstar";

import {
  tokens,
  FluentProvider,
  makeStyles,
  shorthands,
  Tab,
  Label,
  Input,
  TabList,
  TabListProps,
  Textarea,
  Checkbox,
  Menu,
  MenuTrigger,
  MenuButtonProps,
  SplitButton,
  MenuPopover,
  MenuList,
  MenuItem,
  MenuButton,
  Link,
  ToggleButton,
} from "@fluentui/react-components";
import { Paperclip } from "react-bootstrap-icons";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import MultiselectDropDownPopUp from "./MSDrpPopUpFui";
import { Add24Regular, Attach24Regular } from "@fluentui/react-icons";
type CreateNewIncidentPage = {
  userId: string;
};

const CreateNewIncidentPage: React.FC<CreateNewIncidentPage> = (prop) => {
  const userTheme = useTeamsFluentTheme();
  const [SendRemindersCountvalue, setSendRemindersCountvalue] = useState(3);
  const [SendRemindersTimevalue, setSendRemindersTimevalue] = useState(5);
  const [EnablesendremainderChecked, setEnablesendremainderChecked] =
    useState(false);
  const openfilecontrolref = React.useRef<HTMLInputElement>(null);
  const openfilecontrolonclick = () => {
    openfilecontrolref.current?.click();
  };

  const EnableOnChange = (e) => {
    setEnablesendremainderChecked(e.currentTarget.checked);
    SendRemindersCountvalue.focus();
  };
  const options = ["Cat", "Dog", "Ferret", "Fish", "Hamster", "Snake"];
  return (
    <FluentProvider
      theme={userTheme}
      style={{ backgroundColor: tokens.colorNeutralBackground3 }}
    >
      <TabList
        className="TabBorder"
        defaultSelectedValue="tab1"
        style={{ alignItems: "center" }}
      >
        <CalendarIcon style={{ marginLeft: "15px" }} />
        <Label style={{ fontSize: "18px", marginLeft: "10px" }}>
          <b>New Incident</b>
        </Label>
        <Tab value="tab1" style={{ paddingTop: "16px", paddingBottom: "16px" }}>
          Safety Check
        </Tab>
        <div style={{ marginLeft: "1000px" }}>
          <Menu positioning="below-end">
            <MenuTrigger disableButtonEnhancement>
              {(triggerProps: MenuButtonProps) => (
                <SplitButton menuButton={triggerProps} appearance="primary">
                  Continue
                </SplitButton>
              )}
            </MenuTrigger>

            <MenuPopover>
              <MenuList>
                <MenuItem>Save as draft</MenuItem>
                <MenuItem>Save as Template</MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
        </div>
      </TabList>
      <div
        className="TabBorder"
        style={{ paddingLeft: "32px", paddingRight: "32px" }}
      >
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <MenuButton appearance="transparent">Select Team</MenuButton>
          </MenuTrigger>

          <MenuPopover>
            <MenuList>
              <MenuItem>Item a</MenuItem>
              <MenuItem>Item b</MenuItem>
            </MenuList>
          </MenuPopover>
        </Menu>
      </div>
      <Form
        style={{
          paddingTop: "10px",
          paddingBottom: "10px",
          paddingLeft: "10px",
          paddingRight: "10px",
        }}
      >
        <Form.Group className="mb-3">
          <Row style={{alignItems:"center"}}>
            <Col sm={1}>
              <Label style={{ marginLeft: "65px", color: "rgb(97, 97, 97)" }}>
                <b>Title</b>
              </Label>
            </Col>
            <Col sm={11}>
              <Input
                placeholder="For example - Fire in zone 5 and zone 6 - Bayview Refinery."
                type="text"
                style={{ width: "1000px" }}
              />
            </Col>
          </Row>
        </Form.Group>
        <Form.Group className="mb-3">
          <Row style={{alignItems:"center"}}>
            <Col sm={1}>
              <Label style={{ marginLeft: "34px", color: "rgb(97, 97, 97)" }}>
                <b>Guidance</b>
              </Label>
            </Col>
            <Col sm={11}>
              <Textarea
                style={{ width: "1000px" }}
                placeholder="For example -- Zone 5 personnel need to reach evacuation area 14 (water tower in the guest parking lot). Zone 6 personnel proceed to evacuation area 9 (Open field across from the cafeteria). Do not attempt to enter any restricted areas or use elevators during evacuation."
                rows={3}
                maxLength="4000"
              />
            </Col>
          </Row>
        </Form.Group>
        <Form.Group className="mb-3">
          <Row style={{alignItems:"center"}}>
            <Col sm={1}>
            <Label style={{ color: "rgb(97, 97, 97)",marginLeft: "18px" }}>
                <b>Recipients</b>
              </Label>
            </Col>
            <Col sm={11}>
          <MultiselectDropDownPopUp
option={options}
            key="drpRecipient"
            label="Recipients"
            btnText="Add Recipients"
            displayValue="title"
            dataId="userAadObjId"
            placeholder="Select Users"
          />
          </Col>
          </Row>
        </Form.Group>
        <Form.Group className="mb-3">
          <Row >
            <Col sm={11} style={{ marginLeft: "105px" }}>
              <Checkbox
                checked={EnablesendremainderChecked}
                onChange={(e) => EnableOnChange(e)}
              ></Checkbox>
              <Label style={{ color: "rgb(97, 97, 97)" }}>
                <b>Send a maximum of</b>
              </Label>
              <Input
                type="number"
                style={{ width: "4%", marginLeft: "9px" }}
                value={SendRemindersCountvalue}
                disabled={!EnablesendremainderChecked}
              ></Input>
              <Label
                style={{
                  marginRight: "10px",
                  marginLeft: "10px",
                  color: "rgb(97, 97, 97)",
                }}
              >
                <b>follow-up messages every</b>
              </Label>
              <Input
                type="number"
                style={{ width: "4%", marginLeft: "9px" }}
                value={SendRemindersTimevalue}
                disabled={!EnablesendremainderChecked}
              ></Input>
              <Label
                style={{
                  marginRight: "10px",
                  marginLeft: "10px",
                  color: "rgb(97, 97, 97)",
                }}
              >
                <b>minutes if user does not respond</b>
              </Label>
            </Col>
          </Row>
        </Form.Group>
        <Form.Group className="mb-3">
          <Row style={{alignItems:"center"}}>
            <Col >
            <Label style={{ color: "rgb(97, 97, 97)",marginLeft: "18px" }}>
                <b>Who can see the incident responses?</b>
              </Label>
            </Col>
            </Row>
            <Row>
            <Col sm={11}>
          <MultiselectDropDownPopUp
            key="drpRecipient"
            label="Select users where the incident responses should be sent"
            btnText="Add Users"
            displayValue="title"
            dataId="userAadObjId"
            placeholder="Select Users"
          />
          </Col>
          </Row>
        </Form.Group>
        <Form.Group className="mb-3">
          <Row>
            <input
              type="file"
              style={{ display: "none" }}
              ref={openfilecontrolref}
            />
            <Col sm={3}>
              <ToggleButton
                style={{ marginLeft: "95px" }}
                appearance="transparent"
                icon={<Attach24Regular />}
                onClick={openfilecontrolonclick}
              >
                Add Attachment
              </ToggleButton>
            </Col>
          </Row>
        </Form.Group>
        
      </Form>
    </FluentProvider>
  );
};

export default CreateNewIncidentPage;


