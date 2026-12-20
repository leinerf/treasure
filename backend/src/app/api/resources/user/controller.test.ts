import { describe, test, expect, vi, beforeEach } from "vitest";
import type { Request, Response } from "express";

vi.mock("../../../../domain/models/User.js", () => ({
    default: { updateEmail: vi.fn(), getUser: vi.fn(), updatePassword: vi.fn() }
}));
vi.mock("../../../../domain/services/emailService.js", () => ({
    default: { sendEmailChangeNotification: vi.fn() }
}));
vi.mock("../../../../domain/services/loggingService.js", () => ({
    default: { error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

import UserController from "./controller.js";
import User from "../../../../domain/models/User.js";
import type { User as UserEntity } from "../../../../domain/models/entity/User.js";
import EmailService from "../../../../domain/services/emailService.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { Role } from "../../../../domain/models/entity/User.js";
import { randomUUID } from "crypto";
import { config } from "../../../../config.js";
import type { CookieOptions } from "express";

function expectedCookieOptions() {
    return {
        httpOnly: true,
        path: "/api/auth/",
        secure: config.env === "production",
        sameSite: "strict" as CookieOptions["sameSite"],
        maxAge: 7 * 24 * 60 * 60 * 1000
    };
}

function expectedCSRFOptions() {
    return {
        httpOnly: false,
        secure: config.env === "production",
        sameSite: "strict" as CookieOptions["sameSite"],
        maxAge: 7 * 24 * 60 * 60 * 1000
    };
}

describe("UserController", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    function mockRequest(newEmail: string, emailVerificationCode: string, password: string): Request {
        return { 
            body: { 
                newEmail, 
                emailVerificationCode, 
                password 
            }, 
        } as unknown as Request;
    }

    function mockResponse(): Response {
        const userId = randomUUID();
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
            locals: {
                userId: userId
            },
            clearCookie: vi.fn().mockReturnThis()
        };
        return res as Response;
    }

    const updateEmail = vi.mocked(User.updateEmail);
    const sendEmailChangeNotification = vi.mocked(EmailService.sendEmailChangeNotification);
    const logInfo = vi.mocked(LoggingService.info);
    const logError = vi.mocked(LoggingService.error);
    test("should update email and send notification", async () => {
        const req = mockRequest("new@example.com", "123456", "password!123");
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
        expect(updateEmail).toHaveBeenCalledWith("new@example.com", "123456", "password!123", res.locals.userId);
        expect(sendEmailChangeNotification).toHaveBeenCalledWith("old@example.com", "new@example.com");
        expect(logInfo).toHaveBeenCalledWith("Email updated successfully for user with id: userId123");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ user: { id: "userId123", username: "testuser", email: "new@example.com", role: Role.User }, message: "Email updated successfully" });
        expect(res.clearCookie).toHaveBeenCalledWith("refreshToken", expectedCookieOptions());
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
    });

    test("should handle email change notification failure gracefully", async () => {
        const req = mockRequest("new@example.com", "123456", "password!123");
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

        expect(updateEmail).toHaveBeenCalledWith("new@example.com", "123456", "password!123", res.locals.userId);
        expect(sendEmailChangeNotification).toHaveBeenCalledWith("old@example.com", "new@example.com");
        expect(logInfo).toHaveBeenCalledWith("Email updated successfully for user with id: userId123");
        expect(logError).toHaveBeenCalledWith("Failed to send email change notification: Failed to send email");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ user: { id: "userId123", username: "testuser", email: "new@example.com", role: Role.User }, message: "Email updated successfully" });
        expect(res.clearCookie).toHaveBeenCalledWith("refreshToken", expectedCookieOptions());
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
    })

    test("should throw an error if user ID is not found in response locals", async () => {
        function mockRequest(): Request { return {} as unknown as Request;}
        function mockResponse(): Response {
            const res: Partial<Response> = {
                status: vi.fn().mockReturnThis(),
                json: vi.fn().mockReturnThis(),
                locals: {}
            };
            return res as Response;
        }
        const req = mockRequest();
        const res = mockResponse();
        await expect(UserController.getUser(req, res)).rejects.toThrow("User ID not found in response locals");
    });

    test("should return 200 status code with user data", async () => {
        const userId = randomUUID();
        const getUser = vi.mocked(User.getUser);
        function mockRequest(): Request { return {} as unknown as Request;}
        function mockResponse(): Response {
            const res: Partial<Response> = {
                status: vi.fn().mockReturnThis(),
                json: vi.fn().mockReturnThis(),
                locals: {
                    userId: userId
                }
            };
            return res as Response;
        }
        const req = mockRequest();
        const res = mockResponse();
        const user = { id: userId, username: "testuser", email: "test@example.com", password: "password!123", role: Role.User };
        getUser.mockResolvedValueOnce({ user });
        await UserController.getUser(req, res);

        expect(getUser).toHaveBeenCalledWith(userId);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ 
            user: {
                id: userId,
                username: "testuser",
                email: "test@example.com",
                role: Role.User
            },
            message: "User retrieved successfully"
        });
    });
});

describe("UserController.updatePassword", () => {
    function mockRequest(): Request { return {
        body: {
            oldPassword: "oldPassword!123",
            newPassword: "newPassword!123",
        }
    } as unknown as Request;}

    function mockResponse(): Response {
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
            locals: {
                userId: randomUUID()
            },
            clearCookie: vi.fn().mockReturnThis()
        };
        return res as Response;
    }

    beforeEach(() => {
        vi.clearAllMocks();
    });

    test("should clear cookies after password update", async () => {
        const req = mockRequest();
        const res = mockResponse();
        const updatePassword = vi.mocked(User.updatePassword);
        const user: UserEntity = { id: res.locals.userId!, username: "testuser", email: "test@example.com", password: "hashedPassword", role: Role.User };
        updatePassword.mockResolvedValueOnce({ user });
        await UserController.updatePassword(req, res);
        expect(updatePassword).toHaveBeenCalledWith(req.body.oldPassword, req.body.newPassword, res.locals.userId);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ user: { id: user.id, username: user.username, email: user.email, role: user.role }, message: "Password updated successfully" });
        expect(res.clearCookie).toHaveBeenCalledWith("refreshToken", expectedCookieOptions());
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
    });
})