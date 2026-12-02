import { expect, test } from "@playwright/test";

/**
 * Flujo completo con el sandbox de pagos:
 * registro → explorar → perfil de un animal → donar → aprobar en la pasarela de prueba → confirmación.
 * Requiere el backend en 127.0.0.1:8000 con datos demo (manage.py seed_demo) y PAYMENTS_PROVIDER=simulated.
 */
test("una persona nueva dona a un animalito con el sandbox", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.test`;

  await page.goto("/registro");
  await page.getByLabel("Nombre para mostrar").fill("Prueba E2E");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("croquetas-e2e-2026");
  await page.getByLabel("Confirma tu contraseña").fill("croquetas-e2e-2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/explorar/);

  // Abre el primer animal del explorador.
  const firstCard = page.getByRole("link", { name: /Ver perfil de/ }).first();
  await expect(firstCard).toBeVisible();
  await firstCard.click();
  await expect(page).toHaveURL(/\/animales\//);
  const name = (await page.getByRole("heading", { level: 1 }).textContent())?.trim() ?? "";

  // Donación única de $50.
  await page.getByRole("link", { name: new RegExp(`Ayudar a ${name}`) }).click();
  await expect(page).toHaveURL(/\/ayudar\//);
  await page.getByRole("button", { name: "$50", exact: true }).click();
  await page.getByRole("button", { name: /Donar \$50\.00/ }).click();

  // Pasarela de prueba.
  await expect(page).toHaveURL(/\/checkout\/sandbox\/\d+/);
  await expect(page.getByText("Pasarela de prueba — no se cobra dinero real")).toBeVisible();
  await page.getByRole("button", { name: "Aprobar pago de prueba" }).click();

  // La confirmación viene del servidor (webhook firmado), no del navegador.
  await expect(page).toHaveURL(/\/checkout\/resultado\/\d+/);
  await expect(page.getByRole("heading", { name: "¡Gracias por llenar su plato!" })).toBeVisible({ timeout: 15_000 });

  // Aparece en el historial del panel.
  await page.getByRole("link", { name: "Ir a mi panel" }).click();
  await expect(page.getByText("Primera Huellita")).toBeVisible();
  await expect(page.getByRole("cell", { name: name }).first()).toBeVisible();
});
