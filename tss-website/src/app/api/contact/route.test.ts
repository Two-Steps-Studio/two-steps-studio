import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { CONTACT_EMAIL } from "@/lib/links";

const sendEmail = vi.fn();
vi.mock("@/lib/resend", () => ({ isResendConfigured: true, sendEmail }));

const post = async () => {
  const { POST } = await import("./route");
  return POST(new NextRequest("http://localhost/api/contact", {
    method: "POST",
    body: JSON.stringify({ email: "ola@example.com", subject: "Hej", message: "Test" }),
  }));
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// A server setting could name another mailbox, such as support@, which does not
// exist:
// people read "sent" and nobody got the message.
it("writes to the address shown on the page, whatever the server's settings say", async () => {
  vi.stubEnv("CONTACT_EMAIL", "support@twostepsstudio.gg");
  sendEmail.mockResolvedValue({ id: "msg_1" });
  expect((await post()).status).toBe(200);
  expect(sendEmail.mock.calls[0][0]).toBe(CONTACT_EMAIL);
  expect(sendEmail.mock.calls[0][4]).toBe("ola@example.com");
});

it("does not say it was sent when the mail service refuses", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  sendEmail.mockRejectedValue(new Error("Resend: validation_error"));
  expect((await post()).status).toBe(500);
});
