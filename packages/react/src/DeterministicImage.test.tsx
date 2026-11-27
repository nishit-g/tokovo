import React from "react";
import { Img } from "remotion";
import { expect, it } from "vitest";
import { DeterministicImage } from "./DeterministicImage.js";

it("keeps inline SVGs behind Remotion's image-loading barrier", () => {
  const src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
  const image = DeterministicImage({ src, alt: "", delayRenderTimeoutInMilliseconds: 5000 });
  if (!React.isValidElement(image)) throw new Error("Expected an image element");
  expect(image.type).toBe(Img);
  expect(image.props).toMatchObject({ src, delayRenderTimeoutInMilliseconds: 5000 });
});
