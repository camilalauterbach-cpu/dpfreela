import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { CertificatePreview } from "../CertificatePreview";

vi.mock("@/hooks/usePrivateFilePreview", () => ({
  usePrivateFilePreview: () => ({
    previewUrl: null,
    open: vi.fn().mockResolvedValue(true),
    clear: vi.fn(),
    showError: vi.fn(),
  }),
}));

afterEach(cleanup);

function Fixture({ onRowClick }: { onRowClick: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <>
      <div onClick={() => { onRowClick(); navigate("/workers/worker?tab=sst"); }}>
        <CertificatePreview path="worker/NR06.pdf" name="NR06" />
      </div>
      <output aria-label="Página atual">{location.pathname}</output>
    </>
  );
}

describe("CertificatePreview inside a clickable worker row", () => {
  it("keeps overlay clicks out of the row navigation", () => {
    const onRowClick = vi.fn();
    render(<MemoryRouter initialEntries={["/sst?pessoas=with"]}><Fixture onRowClick={onRowClick} /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Visualizar NR06" }));
    const dialog = screen.getByRole("dialog", { name: "Certificado — NR06" });
    const overlay = dialog.previousSibling;
    expect(overlay).not.toBeNull();
    fireEvent.click(overlay!);

    expect(onRowClick).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Página atual")).toHaveTextContent("/sst");
  });

  it("preserves ordinary row navigation", () => {
    const onRowClick = vi.fn();
    const { container } = render(<MemoryRouter initialEntries={["/sst"]}><Fixture onRowClick={onRowClick} /></MemoryRouter>);

    fireEvent.click(container.firstChild!);
    expect(onRowClick).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Página atual")).toHaveTextContent("/workers/worker");
  });
});
