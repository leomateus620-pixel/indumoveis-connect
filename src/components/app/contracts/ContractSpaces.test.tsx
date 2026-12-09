import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ContractSpaces } from "./ContractSpaces";

it("resume os módulos da primeira área, preserva lacunas e conta os espaços restantes", () => {
  const spaces = ["P13-66", "P13-63", "P13-64", "P8-01"].map((code) => ({
    space_id: code,
    spaces: { code },
  }));
  const view = render(<ContractSpaces spaces={spaces} />);
  expect(screen.getByText("Pavilhão 8 · +1 área")).toBeVisible();
  expect(screen.getByLabelText("Mais 3 módulos")).toBeVisible();
  view.rerender(<ContractSpaces spaces={spaces.slice(0, 3)} />);
  expect(screen.getByText("63–64 / 66")).toBeVisible();
});
