
import { test, expect } from "@playwright/test";

  

test.describe("Login Flow ->", () => {
  // clean state before any tests
//   test.beforeEach(async ({ page }) => {
//     await page.goto("/admin/login");

//     await page.getByLabel("Email").fill("");
//     await page.getByLabel("Password", { exact: true }).fill("");
//   });
  test("User can login with valid credentials", async ({ page }) => {
    await page.goto("/admin/login");

    await page.getByLabel("Email").fill("wanny@nailbook.com");
    await page.getByLabel("Password", { exact: true }).fill("Admin123!");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page).toHaveURL("/admin/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good /);
  });

  test("shows an error with invalid credentials", async ({ page }) => {
    await page.goto("/admin/login");

    await page.getByLabel("Email").fill("user@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Admin123452");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page.getByRole("alert")).toHaveText("Invalid email or password");
    await expect(page).toHaveURL("/admin/login");
  });
});
