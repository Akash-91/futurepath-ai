const { chromium } = require("../../frontend/node_modules/playwright");

async function main() {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));

  const suffix = String(Date.now());
  const username = `ci_ui_${suffix}`;
  const email = `ci-ui-${suffix}@example.com`;
  const password = "Browser-Smoke-Password-2026";

  try {
    await page.goto("http://localhost:3000/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: /Create account/ }).click();
    await page.waitForURL("**/welcome");
    await page.getByRole("heading", { name: new RegExp(`Welcome, ${username}`) }).waitFor();

    // Upload the first resume before editing the resume-scoped career profile.
    const pdf = Buffer.from(
      "%PDF-1.4\\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\\n" +
      "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\\n" +
      "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\\n" +
      "trailer<</Root 1 0 R>>\\n%%EOF"
    );
    const uploadResponsePromise = page.waitForResponse(response =>
      response.url().includes("/resumes") && response.request().method() === "POST"
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: "browser-smoke-resume.pdf",
      mimeType: "application/pdf",
      buffer: pdf
    });
    const uploadResponse = await uploadResponsePromise;
    if (uploadResponse.status() !== 202) {
      throw new Error(`Resume upload failed (HTTP ${uploadResponse.status()}): ${await uploadResponse.text()}`);
    }

    // Exercise the same R1 editor route that owns the save-success status.
    await page.goto("http://localhost:3000/r1/edit", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Edit your professional record" }).waitFor();
    await page.getByLabel("Professional headline").fill("Browser smoke-test profile");
    const saveResponsePromise = page.waitForResponse(response =>
      response.url().includes("/r1/career-profile") &&
      response.request().method() === "PUT"
    );
    await page.getByRole("button", { name: "Save career profile" }).click();
    const saveResponse = await saveResponsePromise;
    if (!saveResponse.ok()) {
      throw new Error(`Career profile save failed (HTTP ${saveResponse.status()}): ${await saveResponse.text()}`);
    }
    await page.getByRole("status").filter({ hasText: "Career profile saved." }).waitFor();
    // Confirmation is performed from the read-only Career Profile page,
    // not from the editor. Keep the browser flow aligned with the product UI.
    await page.goto("http://localhost:3000/r1", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Confirm career profile" }).waitFor();
    const confirmationResponsePromise = page.waitForResponse(response =>
      response.url().includes("/r1/career-profile/confirm") &&
      response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Confirm career profile" }).click();
    const confirmationResponse = await confirmationResponsePromise;
    if (!confirmationResponse.ok()) {
      const responseBody = await confirmationResponse.text();
      throw new Error(
        `Profile confirmation API failed (HTTP ${confirmationResponse.status()}): ${responseBody}`
      );
    }
    await page.getByText(/Career profile confirmed\./).waitFor();

    await page.getByRole("link", { name: "Target roles", exact: true }).click();
    await page.waitForURL("**/target-roles");
    await page.getByRole("heading", { name: "Understand your role gap." }).waitFor();

    await page.getByLabel("New target role title").fill("QA Automation Engineer");
    await page.getByRole("button", { name: /Create target role/ }).click();
    await page.getByLabel("Source label (optional)").fill("Browser smoke job");
    await page.getByLabel("Paste job description").fill(
      "Requirements\n- Python experience required\n- Familiarity with internal platform Zeta"
    );
    await page.getByRole("button", { name: /Extract requirements/ }).click();
    await page.getByLabel("Requirement").first().waitFor();
    await page.getByRole("button", { name: /Confirm reviewed requirements/ }).click();
    await page.getByRole("button", { name: /Compare with my confirmed profile/ }).click();
    await page.getByRole("heading", { name: "Your evidence-backed match" }).waitFor();
    await page.getByText("missing", { exact: true }).waitFor();
    await page.getByText("unknown", { exact: true }).first().waitFor();
    await page.getByRole("heading", { name: "Your next practical steps" }).waitFor();
    await page.getByRole("heading", { name: "Previous comparisons" }).waitFor();

    // Add a newer posting, then deliberately reopen the older posting. The
    // assessment must be tied to the source shown in the review workspace.
    await page.getByLabel("Source label (optional)").fill("Newer Browser posting");
    await page.getByLabel("Paste job description").fill("Requirements\n- Go and Kubernetes experience required");
    await page.getByRole("button", { name: /Extract requirements/ }).click();
    await page.getByLabel("Requirement").first().waitFor();
    await page.getByRole("button", { name: "Review", exact: true }).click();
    await page.getByText(/Reviewing: Browser smoke job/).waitFor();
    await page.getByRole("button", { name: /Compare with my confirmed profile/ }).click();
    await page.getByText("Assessed job description: Browser smoke job.").waitFor();

    if (failures.length) throw new Error(`Browser page errors: ${failures.join("; ")}`);
    process.stdout.write("BROWSER UI PASS: registration, profile confirmation, multi-source R2 review, explicit source assessment and action plan.\\n");
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
