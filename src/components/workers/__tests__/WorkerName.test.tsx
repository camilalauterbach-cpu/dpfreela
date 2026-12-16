import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { WorkerName } from "../WorkerName";

afterEach(cleanup);

const name = "Trabalhador de Teste com Nome Completo";
const groupPath = "/links/group";
const allocationPath = `${groupPath}/workers/worker`;

function Fixture({ onRowClick }: { onRowClick: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <>
      <table><tbody>
        <tr onClick={() => { onRowClick(); navigate(allocationPath); }}>
          <td><WorkerName name={name} workerId="worker" /></td>
          <td>Área da linha</td>
        </tr>
      </tbody></table>
      <output aria-label="Página atual">{location.pathname}</output>
    </>
  );
}

function setup() {
  const onRowClick = vi.fn();
  render(<MemoryRouter initialEntries={[groupPath]}><Fixture onRowClick={onRowClick} /></MemoryRouter>);
  return onRowClick;
}

describe("WorkerName inside a clickable allocation row", () => {
  it("keeps trigger and popup text clicks out of the row handler", () => {
    const onRowClick = setup();
    fireEvent.click(screen.getByRole("button", { name: `Ver nome completo: ${name}` }));
    const popup = screen.getByRole("dialog", { name: "Nome completo" });
    fireEvent.click(within(popup).getByText(name));
    expect(onRowClick).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Página atual")).toHaveTextContent(groupPath);
    expect(popup).toBeVisible();
  });

  it("opens the worker profile without navigating to the allocation afterward", () => {
    const onRowClick = setup();
    fireEvent.click(screen.getByRole("button", { name: `Ver nome completo: ${name}` }));
    fireEvent.click(screen.getByRole("link", { name: "Abrir ficha do trabalhador" }));
    expect(screen.getByLabelText("Página atual")).toHaveTextContent("/workers/worker");
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("preserves normal row navigation to the allocation", () => {
    const onRowClick = setup();
    fireEvent.click(screen.getByText("Área da linha"));
    expect(screen.getByLabelText("Página atual")).toHaveTextContent(allocationPath);
    expect(onRowClick).toHaveBeenCalledOnce();
  });
});