/**
 * ASO usa o painel canônico de revisões: uma versão vigente e histórico preservado.
 * Tipos fora do checklist legado também usam esse painel como fallback.
 */
export function shouldOpenWorkerDocumentRevisionPanel(
  category: string | null | undefined,
): boolean {
  return category == null || category === "sst_aso";
}
