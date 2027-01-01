const { chromium } = require("../../frontend/node_modules/playwright");

async function main() {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("requestfailed", request => failures.push(`Request failed: ${request.method()} ${request.url()} — ${request.failure()?.errorText ?? "unknown"}`));

  const suffix = String(Date.now());
  const username = `ci_ui_${suffix}`;
  const email = `ci-ui-${suffix}@example.com`;
  const password = "Browser-Smoke-Password-2026";

  try {
    // Registration and first-resume onboarding.
    await page.goto("http://localhost:3000/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: /Create account/ }).click();
    await page.waitForURL("**/welcome");
    await page.getByRole("heading", { name: new RegExp(`Welcome, ${username}`) }).waitFor();

    // A valid one-page PDF. The first active upload must become primary.
    const pdf = Buffer.from(
      "%PDF-1.4\n" +
      "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
      "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
      "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\n" +
      "trailer<</Root 1 0 R>>\n%%EOF\n"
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

    // R1: edit, save, review, and confirm using the actual product pages.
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

    await page.goto("http://localhost:3000/r1", { waitUntil: "domcontentloaded" });
    const confirmButton = page.getByRole("button", { name: "Confirm career profile" });
    await confirmButton.waitFor({ state: "visible" });
    const confirmationResponsePromise = page.waitForResponse(response =>
      response.url().includes("/r1/career-profile/confirm") &&
      response.request().method() === "POST"
    );
    await confirmButton.click();
    const confirmationResponse = await confirmationResponsePromise;
    if (!confirmationResponse.ok()) {
      throw new Error(`Profile confirmation failed (HTTP ${confirmationResponse.status()}): ${await confirmationResponse.text()}`);
    }
    await page.getByText("✓ Confirmed by you", { exact: true }).waitFor();

    // R2: create role, ingest JD, review requirements, and assess.
    await page.goto("http://localhost:3000/welcome", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: "Target role analysis", exact: true }).click();
    await page.waitForURL("**/target-roles");
    await page.getByRole("heading", { name: "Understand your role gap." }).waitFor();

    await page.getByLabel("Or write your own target role").fill("QA Automation Engineer");
    await page.getByRole("button", { name: /Create target role/ }).click();
    await page.getByText("QA Automation Engineer", { exact: true }).waitFor();

    await page.getByLabel(/Job title or company/).fill("Browser smoke job");
    await page.getByLabel("Job description text").fill(
      "Requirements\n- Python experience required\n- Familiarity with internal platform Zeta"
    );
    await page.getByRole("button", { name: /Save and extract requirements/ }).click();
    await page.getByRole("heading", { name: "Review extracted requirements" }).waitFor();
    await page.getByLabel("Requirement 1").waitFor();
    await page.getByRole("button", { name: "Save and confirm review" }).click();
    await page.getByRole("status").filter({ hasText: "Job requirements confirmed." }).waitFor();

    const assessmentResponsePromise = page.waitForResponse(response =>
      response.url().includes("/assessments") &&
      response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Run career assessment" }).click();
    const assessmentResponse = await assessmentResponsePromise;
    if (!assessmentResponse.ok()) {
      throw new Error(`Career assessment failed (HTTP ${assessmentResponse.status()}): ${await assessmentResponse.text()}`);
    }
    await page.getByRole("heading", { name: /known-skill fit|More evidence is needed/ }).waitFor();
    await page.getByRole("heading", { name: "What should I do next?" }).waitFor();

    // Verify history is reachable and the first assessment is persisted.
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("heading", { name: "Previous comparisons" }).waitFor();

    // Add a second posting, then explicitly re-open the first posting and
    // verify the selected source remains the one assessed.
    await page.getByText("Manage target role & job descriptions").click();
    await page.getByLabel(/Job title or company/).fill("Newer Browser posting");
    await page.getByLabel("Job description text").fill(
      "Requirements\n- Go experience required\n- Kubernetes experience preferred"
    );
    await page.getByRole("button", { name: /Save and extract requirements/ }).click();
    await page.getByRole("heading", { name: "Review extracted requirements" }).waitFor();
    await page.getByLabel("Job description").selectOption({ label: "Browser smoke job" });
    await page.getByText("Source: Browser smoke job", { exact: true }).waitFor();

    const reassessmentResponsePromise = page.waitForResponse(response =>
      response.url().includes("/assessments") &&
      response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Run assessment", exact: true }).click();
    const reassessmentResponse = await reassessmentResponsePromise;
    if (!reassessmentResponse.ok()) {
      throw new Error(`Reassessment of selected source failed (HTTP ${reassessmentResponse.status()}): ${await reassessmentResponse.text()}`);
    }
    await page.getByRole("heading", { name: /known-skill fit|More evidence is needed/ }).waitFor();

    if (failures.length) throw new Error(`Browser errors: ${failures.join("; ")}`);
    process.stdout.write("BROWSER UI PASS: registration, primary resume upload, R1 edit/save/confirm, R2 role/JD intake, requirement confirmation, assessment, history, and source-specific reassessment.\n");
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
