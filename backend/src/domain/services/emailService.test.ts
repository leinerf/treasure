import { describe, test, expect, vi, beforeEach } from "vitest";
vi.mock("../../infra/emailSMTP.js", () => ({
    default: { sendMail: vi.fn() }
}));

import transporter from "../../infra/emailSMTP.js";
import EmailService from "./emailService.js";
import { config } from "../../config.js";

describe("EmailService.sendPasswordResetEmail", () => {
    const sendMailMock = vi.mocked(transporter.sendMail);
    test("should send a password reset email with the correct link", async () => {
        const to = "test@example.com";
        const code = "123456";
        await EmailService.sendPasswordResetEmail(to, code);
        expect(sendMailMock).toHaveBeenCalledWith({
            from: '"Your App" <no-reply@yourapp.com>',
            to,
            subject: "Password Reset Code",
            text: `You can reset your password using the following link: ${config.reset_password_url}/${code}`
        });
    });
});