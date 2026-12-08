import { test, expect, BASE_URL } from "./fixtures/auth";

test("envia documento exclusivo do evento sem trabalhador e persiste após recarregar", async ({ authedPage: page }) => {
  const suffix = Date.now();
  const eventName = `E2E documento evento ${suffix}`;
  const fileName = `documento-evento-${suffix}.pdf`;

  await page.goto(`${BASE_URL}/events/new`);
  await page.getByLabel("Nome do evento *").fill(eventName);
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByText("Evento cadastrado", { exact: true })).toBeVisible();

  await page.getByPlaceholder("Buscar por nome do evento...").fill(eventName);
  await page.getByText(eventName, { exact: true }).click();
  await expect(page.getByRole("heading", { name: eventName })).toBeVisible();
  const eventId = page.url().split("/events/")[1];
  console.log(`E2E_EVENT_ID=${eventId}`);

  await page.getByRole("tab", { name: "Documentos" }).click();
  const manualRow = page.locator("div.py-2.border-b").filter({ hasText: "Manual de credenciamento" });
  await manualRow.getByRole("button", { name: "Enviar" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: fileName,
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% documento de teste E2E\n"),
  });

  await expect(page.getByText("Documento enviado", { exact: true })).toBeVisible();
  await expect(page.getByText(fileName, { exact: true })).toBeVisible();
  await expect(page.getByText(/violates foreign key|Key is not present in table/)).toHaveCount(0);

  await page.reload();
  await page.getByRole("tab", { name: "Documentos" }).click();
  const documentRow = page.locator("div.ml-6.mt-1 > div").filter({ hasText: fileName });
  await expect(documentRow).toBeVisible();

  await documentRow.getByRole("button").nth(1).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Documento removido", { exact: true })).toBeVisible();
  await expect(page.getByText(fileName, { exact: true })).toHaveCount(0);

  await page.getByRole("tab", { name: "Informações" }).click();
  await page.locator("button.text-destructive").first().click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page).toHaveURL(/\/events$/);
});
