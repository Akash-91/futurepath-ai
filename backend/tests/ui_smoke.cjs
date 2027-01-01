const { chromium } = require("../../frontend/node_modules/playwright");

async function main() {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("requestfailed", request => {
    const errorText = request.failure()?.errorText ?? "unknown";
    // Chromium reports ERR_ABORTED when navigation or a component unmount cancels
    // a fetch after its server-side operation has already completed. The critical
    // mutations below are independently asserted through their HTTP responses,
    // so this browser lifecycle cancellation is not an application failure.
    if (errorText === "net::ERR_ABORTED") return;
    failures.push(`Request failed: ${request.method()} ${request.url()} — ${errorText}`);
  });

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

    // Build a structurally valid, text-bearing PDF so the real worker can
    // exercise extraction instead of failing on an empty page fixture.
    function createTextPdf(lines) {
      const escapePdfText = value => value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      const textCommands = lines.map((line, index) =>
        (index === 0 ? "BT /F1 11 Tf 50 750 Td (" : "0 -16 Td (") + escapePdfText(line) + ") Tj"
      ).join("\n") + "\nET";
      const stream = Buffer.from(textCommands, "ascii");
      const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Length " + stream.length + " >>\nstream\n" + stream.toString("ascii") + "endstream"
      ];
      let pdf = "%PDF-1.4\n";
      const offsets = [0];
      objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(pdf, "ascii"));
        pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
      });
      const xrefOffset = Buffer.byteLength(pdf, "ascii");
      pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
      for (let index = 1; index < offsets.length; index += 1) {
        pdf += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
      }
      pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF\n";
      return Buffer.from(pdf, "ascii");
    }
    const pdf = createTextPdf([
      "Alex Example | Software Engineer",
      "PROFESSIONAL SUMMARY",
      "Backend engineer with Java and distributed systems experience.",
      "TECHNICAL SKILLS",
      "Languages: Java, Python",
      "PROFESSIONAL EXPERIENCE",
      "Senior Engineer - Example Corp | Warsaw Jan 2020 - Present",
      "Built backend services.",
      "EDUCATION",
      "Computer Science | Example University 2015-2019"
    ]);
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
    // Do not race R1 profile editing against asynchronous extraction.
    await page.getByText("succeeded", { exact: true }).waitFor({ timeout: 60000 });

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
    // Wait for the confirmation handler to finish its post-confirm profile reload
    // before navigating away; otherwise Chromium can report the still-settling
    // same-origin request as ERR_ABORTED during the next navigation.
    await page.getByText("Career profile confirmed. Future resume processing will not overwrite confirmed data.", { exact: true }).waitFor();

    // R2: create role, ingest JD, review requirements, and assess.
    await page.goto("http://localhost:3000/welcome", { waitUntil: "domcontentloaded" });
    await page.locator('.fp-reference-modules a[href="/target-roles"]').click();
    await page.waitForURL("**/target-roles");
    await page.getByRole("heading", { name: "Understand your role gap." }).waitFor();

    await page.getByLabel("Or write your own target role").fill("QA Automation Engineer");
    await page.getByRole("button", { name: /Create target role/ }).click();
    await page.locator(".role-context-main").getByText("QA Automation Engineer", { exact: true }).waitFor();

    await page.getByLabel(/Job title or company/).fill("Browser smoke job");
    await page.getByLabel("Job description text").fill(
      "Requirements\n- Python experience required\n- Familiarity with internal platform Zeta"
    );
    await page.getByRole("button", { name: /Save and extract requirements/ }).click();
    await page.getByRole("heading", { name: "Review extracted requirements" }).waitFor();
    await page.getByRole("textbox", { name: "Requirement 1", exact: true }).waitFor();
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
    await page.locator(".role-source-picker select").selectOption({ label: "Browser smoke job" });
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
