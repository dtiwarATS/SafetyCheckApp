import React, { useState, useEffect, useRef } from "react";
import Modal from "react-bootstrap/Modal";
import Multiselect from "multiselect-react-dropdown";
import { Form, Row, Col } from "react-bootstrap";

import { tokens, Button, Dropdown, Input, ToggleButton ,Select,Option, FluentProvider, Dialog, DialogTrigger, DialogBody, DialogSurface, DialogTitle, DialogContent, DialogActions, Combobox, Tooltip} from "@fluentui/react-components";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";

import { Add24Regular, Attach24Regular } from "@fluentui/react-icons";
const MultiselectDropDownPopUp = (props) => {
  const userTheme = useTeamsFluentTheme();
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
  const options = ["Cat", "Dog", "Ferret", "Fish", "Hamster", "Snake"];
  const listmember=props.options;
  console.log({listmember})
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

  return (
    <FluentProvider
      theme={userTheme}>
    <div className="div-ms-container">
      <div className="ms-container msContainer">
        <div
          className="ms-search-wrapper msSearchWrapper"
          ref={msSearchWrapperRef}
        >
            
          {/* <Button onClick={onMsContainerClick}>EveryOne</Button> */}
          
          <Dialog>
      <DialogTrigger disableButtonEnhancement>
      <ToggleButton
          style={{ color: tokens.colorBrandForegroundLink }}
            appearance="transparent"
            icon={<Add24Regular />}
            onClick={onMsContainerClick}
          >
          {props.btnText}
          </ToggleButton>
      </DialogTrigger>
      <DialogSurface>
        <DialogBody>
          <DialogTitle> {props.label}</DialogTitle>
          <DialogContent>
          <Combobox
          id="msmultiselectContainerReact"
                 multiselect={true}
                options={props.options}
                closeOnSelect={false}
                displayValue={props.displayValue}
                placeholder={props.placeholder}
                selectedValues={selectedValues}
                onSelect={onSelectionChanged}
                onRemove={onSelectionChanged}  >
                  {listmember.map((option) => (
          <Option key={option.title}>{option.title}</Option>
        ))}
                  
                    
                </Combobox>
                
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
            <Button appearance="primary">OK</Button>
            </DialogTrigger>
            
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
          {displayItems &&
            displayItems.length > 0 &&
            displayItems.map((item) => {
              if (item.displayMoreIcon) {
                return (
                  <Tooltip content={selectedItemsTitle.current} relationship="label">
                    <span
                      key={item[props.dataId]}
                      className="chips"
                    >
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
      
    </div>
    </FluentProvider>
  );
};

export default React.memo(MultiselectDropDownPopUp);
