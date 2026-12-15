import React, { useState, useEffect, useRef } from "react";
import Modal from "react-bootstrap/Modal";
import Multiselect from "multiselect-react-dropdown";
import { Form, Button, Row, Col } from "react-bootstrap";
import { Tooltip } from "@fluentui/react-components";

const MultiselectDropDownPopUp = (props) => {
  const [show, setShow] = useState(false);
  const [selectedValues, setSelectedValues] = useState(props.selectedValues);
  const [displayItems, setDisplayItems] = useState(props.selectedValues || []);

  const intervalRef = useRef(null);
  const msSearchWrapperRef = useRef(null);
  const selectedItemsTitle = useRef("");

  useEffect(() => {
    const fnClearInterval = () => {
      if (intervalRef.current != null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
    if (show && props?.options?.length > 0 && intervalRef.current == null) {
      intervalRef.current = setInterval(() => {
        const optionListCtl = document.querySelector(
          "#msmultiselectContainerReact .optionListContainer"
        );

        if (optionListCtl != null && optionListCtl.classList) {
          optionListCtl.classList.remove("displayNone");
          fnClearInterval();
        }
      }, 200);
    }

    return () => {
      fnClearInterval();
    };
  }, [show]);

  useEffect(() => {
    setSelectedValues(props.selectedValues);
    setDisplayItems(props.selectedValues);
  }, [props.selectedValues]);

  const onMsContainerClick = () => {
    setShow(true);
  };

  const handleClose = () => {
    setDisplayItems(selectedValues);
    try {
      setShow(false);
      if (props?.onSelect && typeof props.onSelect === "function") {
        props.onSelect(selectedValues, null);
      }
      if (props?.handleClose && typeof props.handleClose === "function") {
        props.handleClose();
      }
    } catch (err) {
      console.log(err);
    }
  };

  const onSelectionChanged = (selectedList, selectedItem) => {
    setSelectedValues(selectedList);
  };

  useEffect(() => {
    if (msSearchWrapperRef?.current != null && displayItems.length > 0) {
      const chips = msSearchWrapperRef.current.getElementsByClassName("chips");
      const newSelectedItems = [];
      if (chips != null && chips.length > 0) {
        let prevOffset = null,
          index = 0;
        for (let i = 0; i < chips.length; i++) {
          const element = chips[i];
          index = i;
          newSelectedItems.push(displayItems[i]);
          if (prevOffset && prevOffset != element.offsetTop) {
            if (newSelectedItems[i]?.displayMoreIcon) {
              index = i - 1;
              newSelectedItems[index] = {
                ...newSelectedItems[index],
                displayMoreIcon: true,
              };
              newSelectedItems.pop();
            } else {
              newSelectedItems[i] = {
                ...newSelectedItems[i],
                displayMoreIcon: true,
              };
            }
            setDisplayItems(newSelectedItems);
            let allSelectedUsers = "";
            for (let j = index; j < selectedValues.length; j++) {
              allSelectedUsers +=
                allSelectedUsers == ""
                  ? selectedValues[j][props.displayValue]
                  : ", " + selectedValues[j][props.displayValue];
            }
            selectedItemsTitle.current = allSelectedUsers;
            break;
          }
          prevOffset = element.offsetTop;
        }
      }
    }
  }, [displayItems]);

  return (
    <div className="div-ms-container">
      <div className="ms-container msContainer">
        <div
          className="ms-search-wrapper msSearchWrapper"
          ref={msSearchWrapperRef}
        >
          <Button
            variant="light"
            className="ms-open-btn"
            onClick={onMsContainerClick}
          >
            {props.btnText}
          </Button>
          {displayItems &&
            displayItems.length > 0 &&
            displayItems.map((item) => {
              if (item.displayMoreIcon) {
                return (
                  <Tooltip content={selectedItemsTitle.current} relationship="label">
                    <span key={item[props.dataId]} className="chips">
                      ...
                    </span>
                  </Tooltip>
                );
              }
              return (
                <span key={item[props.dataId]} className="chips">
                  {item[props.displayValue]}
                </span>
              );
            })}
          {/* <span className="customPlaceholder">{props.placeholder}</span> */}
        </div>
      </div>
      <Modal
        show={show}
        onHide={handleClose}
        keyboard={false}
        centered
        className="ms-model"
        backdropClassName="ms-backdrop"
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title id="example-custom-modal-styling-title">
            {props.label}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="ms-model-body">
          <Form.Group className="mb-3" controlId="frmGroupRecipient">
            {/* <Row>
              <Col>
                <Form.Label>
                  <b>{props.label}</b>
                </Form.Label>
              </Col>
            </Row> */}
            <Row>
              <Col sm={12}>
                <Multiselect
                  id="msmultiselectContainerReact"
                  options={props.options}
                  closeOnSelect={false}
                  displayValue={props.displayValue}
                  placeholder={props.placeholder}
                  selectedValues={selectedValues}
                  onSelect={onSelectionChanged}
                  onRemove={onSelectionChanged}
                />
              </Col>
            </Row>
          </Form.Group>
        </Modal.Body>
        <Modal.Footer className="msModalFooter">
          <Button onClick={handleClose}>OK</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default React.memo(MultiselectDropDownPopUp);
