import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { CompanyLogo } from "./CompanyLogo";

it("confere os dois nomes antes de associar a marca à edição", () => {
  const identity = {
    trade_name: "Aero Topografia",
    legal_name: "Aero Serviços de Topografia Ltda.",
  };
  const view = render(<CompanyLogo identity={identity} year={2027} />);
  expect(view.container.querySelector("img")).toHaveAttribute("src", "/expositores/2027/aero.webp");
  view.rerender(
    <CompanyLogo identity={{ ...identity, legal_name: "Outra empresa Ltda" }} year={2027} />,
  );
  expect(view.container.querySelector("img")).toBeNull();
  view.rerender(<CompanyLogo identity={identity} year={2025} />);
  expect(view.container.querySelector("img")).toBeNull();
});
