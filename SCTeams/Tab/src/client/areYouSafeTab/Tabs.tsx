/* eslint-disable indent */
/* eslint-disable react/prop-types */
import React from "react";
import Container from "react-bootstrap/Container";
import { Navbar, Button, Form, Nav, InputGroup } from "react-bootstrap";
import * as Icon from "react-bootstrap-icons";
export interface Tab {
  onSearch: (text) => any;
  totalIncidents?: number;
  isFilterd?: boolean;
}
export const Tabs: React.FC<Tab> = (props) => {
  return (
    <>
      <Navbar>
        <Container>
          <Form className="d-flex" style={{ width: "80%" }}>
            <InputGroup>
              <InputGroup.Text id="basic-addon1">
                <Icon.Search></Icon.Search>
              </InputGroup.Text>
              <Form.Control
                onChange={props.onSearch}
                type="search"
                placeholder="Search incident by title"
                aria-label="Search"
              />
            </InputGroup>
          </Form>
          <Form className="d-flex">
            <Button style={{ marginRight: "35px" }} variant="light btn-menu">
              <Icon.HddStack></Icon.HddStack>Filter
            </Button>

            <Form.Label>
              <span style={{ fontSize: "12px" }}>
                {" "}
                {props.isFilterd ? "Filtered" : "Showing all"}{" "}
              </span>
              <span style={{ fontSize: "15px" }}>
                <br></br>
                <b>{props.totalIncidents} Incidents</b>
              </span>
            </Form.Label>
          </Form>
        </Container>
      </Navbar>
    </>
  );
};

