import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePrivateFilePreview } from "../usePrivateFilePreview";

const { download, from } = vi.hoisted(() => {
  const download = vi.fn();
  return { download, from: vi.fn(() => ({ download })) };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from } } }));

describe("preview privado autenticado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:private-file") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  });
  it("busca o arquivo autenticado e libera a URL ao fechar", async () => {
    download.mockResolvedValue({ data: new Blob(["fictício"]), error: null });
    const { result } = renderHook(() => usePrivateFilePreview());
    await act(async () => { await result.current.open("link-documents", "fictitious/file.pdf"); });
    expect(from).toHaveBeenCalledWith("link-documents");
    expect(download).toHaveBeenCalledWith("fictitious/file.pdf");
    expect(result.current.previewUrl).toBe("blob:private-file");
    act(() => result.current.clear());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:private-file");
    expect(result.current.previewUrl).toBeNull();
  });
  it("não cria URL quando o acesso é recusado", async () => {
    download.mockResolvedValue({ data: null, error: { status: 403 } });
    const { result } = renderHook(() => usePrivateFilePreview());
    await act(async () => { await expect(result.current.open("payment-receipts", "private.pdf")).rejects.toThrow(); });
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(result.current.previewUrl).toBeNull();
  });
  it("não reabre arquivo quando download termina após fechar", async () => {
    let resolve: (value: unknown) => void = () => {};
    download.mockReturnValue(new Promise(r => { resolve = r; }));
    const { result } = renderHook(() => usePrivateFilePreview());
    let loading: Promise<boolean> = Promise.resolve(false);
    act(() => { loading = result.current.open("worker-documents", "fictitious.pdf"); });
    act(() => result.current.clear());
    await act(async () => { resolve({ data: new Blob(["fictício"]), error: null }); await loading; });
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(result.current.previewUrl).toBeNull();
  });
  it("libera arquivo ao desmontar", async () => {
    download.mockResolvedValue({ data: new Blob(["fictício"]), error: null });
    const { result, unmount } = renderHook(() => usePrivateFilePreview());
    await act(async () => { await result.current.open("link-documents", "fictitious.pdf"); });
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:private-file");
  });
});