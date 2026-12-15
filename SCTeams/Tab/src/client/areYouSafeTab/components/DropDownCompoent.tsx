import React from "react";
import { Form } from "react-bootstrap";
import { drpType } from "../type";

const DropdownComponent: React.FC<drpType> = (props) => {
  const { data, dataTextField, dataValueField, value } = props;
  const hasExplicitValue =
    value !== undefined && value !== null && value !== "";

  const drpOnChange = (e) => {
    let selectedItem = null;
    if (
      e.target.selectedOptions != null &&
      e.target.selectedOptions.length > 0
    ) {
      const item = e.target.selectedOptions[0];
      selectedItem = {
        selectedValue: item.value,
        selectedText: item.text,
      };
    }

    if (props.onChange != null && typeof props.onChange === "function") {
      props.onChange(selectedItem);
    }
  };

  return (
    <Form.Select
      placeholder="Select Team"
      id={props.drpId}
      {...(hasExplicitValue ? { value } : {})}
      onChange={drpOnChange}
    >
      {data && data.length > 0 ? (
        data.map((item, index) => {
          return (
            <option key={index} value={item[dataValueField]}>
              {item[dataTextField]}
            </option>
          );
        })
      ) : (
        <option>" "</option>
      )}
    </Form.Select>
  );
};

export default DropdownComponent;
