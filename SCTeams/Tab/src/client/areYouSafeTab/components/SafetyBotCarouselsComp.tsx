import React from "react";
import { Carousel } from "react-bootstrap";
import Screen1 from "../img/Screen-1.jpg";
import Screen2 from "../img/Screen-2.jpg";
import Screen3 from "../img/Screen-3.jpg";
import Screen4 from "../img/Screen-4.jpg";
import Screen5 from "../img/Screen-5.jpg";

const SafetyBotCarouselsComp = () => {
  return (
    <Carousel variant="dark" style={{ marginTop: "20px" }}>
      <Carousel.Item>
        <img className="" src={Screen1} alt="" />
      </Carousel.Item>
      <Carousel.Item>
        <img className="" src={Screen2} alt="" />
      </Carousel.Item>
      <Carousel.Item>
        <img className="" src={Screen3} alt="" />
      </Carousel.Item>
      <Carousel.Item>
        <img className="" src={Screen4} alt="" />
      </Carousel.Item>
      <Carousel.Item>
        <img className="" src={Screen5} alt="" />
      </Carousel.Item>
    </Carousel>
  );
};

export default SafetyBotCarouselsComp;
