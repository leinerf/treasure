import { describe, test, expect, vi, beforeEach } from "vitest";
import type { Request, Response } from "express";

vi.mock("../../../../domain/models/user.js", () => ({
    default: { updateEmail: vi.fn() }
}));
vi.mock("../../../../domain/services/emailService.js", () => ({
    default: { sendEmailChangeNotification: vi.fn() }
}));
vi.mock("../../../../domain/services/loggingService.js", () => ({
    default: { error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

import UserController from "./controller.js";
import User from "../../../../domain/models/user.js";
import EmailService from "../../../../domain/services/emailService.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { Role } from "../../../../domain/models/entity/User.js";

describe("UserController", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    function mockRequest(newEmail: string, emailVerificationCode: string, password: string, jwt: string): Request {
        return { 
            body: { 
                newEmail, 
                emailVerificationCode, 
                password 
            }, 
            cookies: { jwt }
        } as unknown as Request;
    }

    function mockResponse(): Response {
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis()
        };
        return res as Response;
    }

    const updateEmail = vi.mocked(User.updateEmail);
    const sendEmailChangeNotification = vi.mocked(EmailService.sendEmailChangeNotification);
    const logInfo = vi.mocked(LoggingService.info);
    const logError = vi.mocked(LoggingService.error);
    test("should update email and send notification", async () => {
        const req = mockRequest("new@example.com", "123456", "password!123", "jwt-token");
        const res = mockResponse();
        updateEmail.mockResolvedValueOnce({ 
            user: { 
                id: "userId123", 
                username: "testuser", 
                email: "new@example.com", 
                password: "password!123", 
                role: Role.User 
            },
            oldEmail: "old@example.com"
        }  as never); 
        
        await UserController.updateEmail(req, res);

        expect(updateEmail).toHaveBeenCalledWith("new@example.com", "123456", "password!123", "jwt-token");
        expect(sendEmailChangeNotification).toHaveBeenCalledWith("old@example.com", "new@example.com");
        expect(logInfo).toHaveBeenCalledWith("Email updated successfully for user with id: userId123");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ user: { id: "userId123", username: "testuser", email: "new@example.com", role: Role.User }, message: "Email updated successfully" });
    });

    test("should handle email change notification failure gracefully", async () => {
        const req = mockRequest("new@example.com", "123456", "password!123", "jwt-token");
        const res = mockResponse();
        updateEmail.mockResolvedValueOnce({ 
            user: { 
                id: "userId123", 
                username: "testuser", 
                email: "new@example.com", 
                password: "password!123", 
                role: Role.User 
            },
            oldEmail: "old@example.com"
        }  as never); 
        sendEmailChangeNotification.mockRejectedValueOnce(new Error("Failed to send email"));

        await UserController.updateEmail(req, res);

        expect(updateEmail).toHaveBeenCalledWith("new@example.com", "123456", "password!123", "jwt-token");
        expect(sendEmailChangeNotification).toHaveBeenCalledWith("old@example.com", "new@example.com");
        expect(logInfo).toHaveBeenCalledWith("Email updated successfully for user with id: userId123");
        expect(logError).toHaveBeenCalledWith("Failed to send email change notification: Failed to send email");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ user: { id: "userId123", username: "testuser", email: "new@example.com", role: Role.User }, message: "Email updated successfully" });
    })
});