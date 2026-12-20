import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import type { CookieOptions, Request, Response } from "express";

vi.mock("../../../../domain/models/Session.js", () => ({
    Session: { createSession: vi.fn(), rotateSession: vi.fn(), getSession: vi.fn(), revokeSession: vi.fn() }
}));
vi.mock("../../../../domain/models/User.js", () => ({
    default: { 
        createPasswordResetCode: vi.fn(), 
        createNewUser: vi.fn(), 
        createEmailVerificationCode: vi.fn(),
        resetPassword: vi.fn(),
        getUserWithUsernamePassword: vi.fn()
    }
}));
vi.mock("../../../../domain/services/emailService.js", () => ({
    default: { sendPasswordResetEmail: vi.fn(), sendVerificationEmail: vi.fn() }
}));
vi.mock("../../../../domain/services/loggingService.js", () => ({
    default: { error: vi.fn(), info: vi.fn(), debug: vi.fn(), warn: vi.fn() }
}));
vi.mock("../../../../config.js", () => ({
    config: { env: "test", access_token_secret: "test_secret", refresh_token_secret: "test_refresh_secret", csrf_token_secret: "test_csrf_secret" }
}));

import AuthController from "./controller.js";
import User from "../../../../domain/models/User.js";
import EmailService from "../../../../domain/services/emailService.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { TokenService } from "../../../../domain/services/TokenService.js";
import { UserNotFoundError } from "../../../../domain/errors/UserNotFoundError.js";
import { InvalidEmailError } from "../../../../domain/errors/InvalidEmailError.js";
import { PasswordResetCodeNotFoundError } from "../../../../domain/errors/PasswordResetCodeNotFound.js";
import { SessionRotateError } from "../../../../domain/errors/SessionRotateError.js";
import { Role } from "../../../../domain/models/entity/User.js";
import { config } from "../../../../config.js";
import { Session } from "../../../../domain/models/Session.js";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

const createPasswordResetCode = vi.mocked(User.createPasswordResetCode);
const sendPasswordResetEmail = vi.mocked(EmailService.sendPasswordResetEmail);

const logError = vi.mocked(LoggingService.error);

const UNIFORM_BODY = { message: "If email exists, a password reset email has been sent" };

function mockRequest(email: unknown): Request {
    return { body: { email } } as Request;
}

function mockResponse() {
    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis()
    };
    return res as typeof res & Response;
}

function expectedRefreshCookieOptions() {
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

function knownEmail(code = TokenService.generateRandomToken()) {
    const hashedCode = TokenService.hashToken(code);
    createPasswordResetCode.mockResolvedValueOnce({ passwordResetCode: { hashedCode }, code: code} as never);
}

async function callCreatePasswordReset(email: unknown) {
    const res = mockResponse();
    await AuthController.createPasswordReset(mockRequest(email), res);
    return res;
}

describe("AuthController.createPasswordReset", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    describe("Responds the same whether or not the email is registered", () => {
        test("Known email gets 200 with the uniform message", async () => {
            knownEmail();

            const res = await callCreatePasswordReset("known@example.com");

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Unknown email gets 200 with the uniform message", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new UserNotFoundError("User not found with given email."));

            const res = await callCreatePasswordReset("unknown@example.com");

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Malformed email gets 200 with the uniform message", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new InvalidEmailError("Invalid email"));

            const res = await callCreatePasswordReset("not-an-email");

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Known, unknown and malformed emails produce identical responses", async () => {
            knownEmail();
            const known = await callCreatePasswordReset("known@example.com");

            createPasswordResetCode.mockRejectedValueOnce(new UserNotFoundError("User not found with given email."));
            const unknown = await callCreatePasswordReset("unknown@example.com");

            createPasswordResetCode.mockRejectedValueOnce(new InvalidEmailError("Invalid email"));
            const malformed = await callCreatePasswordReset("not-an-email");

            for (const res of [unknown, malformed]) {
                expect(res.status.mock.calls).toEqual(known.status.mock.calls);
                expect(res.json.mock.calls).toEqual(known.json.mock.calls);
            }
        });
    });

    describe("Sends the reset email only to registered emails", () => {
        test("Known email is sent the reset code", async () => {
            knownEmail("654321");

            await callCreatePasswordReset("known@example.com");

            expect(sendPasswordResetEmail).toHaveBeenCalledOnce();
            expect(sendPasswordResetEmail).toHaveBeenCalledWith("known@example.com", "654321");
        });

        test("Unknown email is not sent anything", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new UserNotFoundError("User not found with given email."));

            await callCreatePasswordReset("unknown@example.com");

            expect(sendPasswordResetEmail).not.toHaveBeenCalled();
        });

        test("Malformed email is not sent anything", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new InvalidEmailError("Invalid email"));

            await callCreatePasswordReset("not-an-email");

            expect(sendPasswordResetEmail).not.toHaveBeenCalled();
        });
    });

    describe("Logs internal errors only", () => {
        test("Successful request logs nothing", async () => {
            knownEmail();

            await callCreatePasswordReset("known@example.com");

            expect(logError).not.toHaveBeenCalled();
        });

        test("Unknown email is not logged", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new UserNotFoundError("User not found with given email."));

            await callCreatePasswordReset("unknown@example.com");

            expect(logError).not.toHaveBeenCalled();
        });

        test("Malformed email is not logged", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new InvalidEmailError("Invalid email"));

            await callCreatePasswordReset("not-an-email");

            expect(logError).not.toHaveBeenCalled();
        });

        test("Database failure is logged and still returns the uniform response", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new Error("connection refused"));

            const res = await callCreatePasswordReset("known@example.com");

            expect(logError).toHaveBeenCalledOnce();
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Failing to save the reset code is logged and still returns the uniform response", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new PasswordResetCodeNotFoundError("Failed to save password reset code"));

            const res = await callCreatePasswordReset("known@example.com");

            expect(logError).toHaveBeenCalledOnce();
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Email send failure is logged and still returns the uniform response", async () => {
            knownEmail();
            sendPasswordResetEmail.mockRejectedValueOnce(new Error("SMTP unavailable"));

            const res = await callCreatePasswordReset("known@example.com");

            expect(logError).toHaveBeenCalledOnce();
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Non-Error throw is logged and still returns the uniform response", async () => {
            createPasswordResetCode.mockRejectedValueOnce("unexpected");

            const res = await callCreatePasswordReset("known@example.com");

            expect(logError).toHaveBeenCalledOnce();
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(UNIFORM_BODY);
        });

        test("Never responds with 500", async () => {
            createPasswordResetCode.mockRejectedValueOnce(new Error("connection refused"));

            const res = await callCreatePasswordReset("known@example.com");

            expect(res.status).not.toHaveBeenCalledWith(500);
        });
    });
});

describe("AuthController.register", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });
    function mockRegisterRequest(username: string, email: string, emailVerificationCode: string, password: string) {
        return { body: { username, email, emailVerificationCode, password } } as Request;
    }

    function mockRegisterResponse() {
        const res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis()
        };
        return res as typeof res & Response;
    }
    const createNewUser = vi.mocked(User.createNewUser);

    test("Successful registration returns the new user", async () => {
        async function validRegisterRequest() {
            const req = mockRegisterRequest(
                "testuser",
                "test@example.com",
                "verificationCode123",
                "password123"
            );
            const res = mockRegisterResponse();
            createNewUser.mockResolvedValueOnce({ user: { id: "userId123", username: "testuser", email: "test@example.com", password: "password123", role: Role.User } }  as never); 
            await AuthController.register(req, res);
            return { req, res };
        }
        const { res } = await validRegisterRequest();
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "User registered successfully" }); 
    });
});

describe("AuthController.createVerificationEmail", () => {
    const createEmailVerificationCode = vi.mocked(User.createEmailVerificationCode);
    const sendVerificationEmail = vi.mocked(EmailService.sendVerificationEmail);
    function mockVerificationRequest(email: string) {
        return { body: { email } } as Request;
    }

    function mockVerificationResponse() {
        const res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis()
        };
        return res as typeof res & Response;
    }

    beforeEach(() => {
        vi.resetAllMocks();
    });
    test("Returns 200 if email verification succeeds", async () => {
        const req = mockVerificationRequest("test@example.com");
        const res = mockVerificationResponse();
        createEmailVerificationCode.mockResolvedValueOnce({ code: "verificationCode123" } as never);
        sendVerificationEmail.mockResolvedValueOnce(undefined);
        await AuthController.createVerificationEmail(req, res);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Verification email sent" });
    });
    test("Email verification code is created and email is sent", async () => {
        const req = mockVerificationRequest("test@example.com");
        const res = mockVerificationResponse();
        createEmailVerificationCode.mockResolvedValueOnce({ code: "verificationCode123" } as never);
        sendVerificationEmail.mockResolvedValueOnce(undefined);
        await AuthController.createVerificationEmail(req, res);
        expect(createEmailVerificationCode).toHaveBeenCalledWith("test@example.com");
        expect(sendVerificationEmail).toHaveBeenCalledWith("test@example.com", "verificationCode123");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Verification email sent" });
    });
});

describe("AuthController.resetPassword", () => {
    function mockResetPasswordRequest(newPassword: string, code: string) {
        return { body: { newPassword, code } } as Request;
    }

    function mockResetPasswordResponse() {
        const res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
            clearCookie: vi.fn().mockReturnThis()
        };
        return res as typeof res & Response;
    }

    const resetPasswordMock = vi.mocked(User.resetPassword);
    const logInfoMock = vi.mocked(LoggingService.info);

    beforeEach(() => {
        vi.resetAllMocks();
    });

    test("Returns 200 if password reset succeeds", async () => {
        const req = mockResetPasswordRequest("newPassword123", "resetCode123");
        const res = mockResetPasswordResponse();
        resetPasswordMock.mockResolvedValueOnce({ user: { id: "userId123" } } as never);
        await AuthController.resetPassword(req, res);
        expect(resetPasswordMock).toHaveBeenCalledWith("newPassword123", "resetCode123")
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Password reset successfully" });
        expect(res.clearCookie).toHaveBeenCalledWith("refreshToken", expectedRefreshCookieOptions());
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
        expect(logInfoMock).toHaveBeenCalledWith(`Password reset successfully for user with id: userId123`);
    });
});

describe("AuthController.login", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        config.env = "test";
    });
    function mockLoginRequest(username: string, password: string) {
        return { body: { username, password } } as Request;
    }

    function mockLoginResponse() {
        const res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
            cookie: vi.fn().mockReturnThis()
        };
        return res as typeof res & Response;
    }

    const getUserWithUsernamePasswordMock = vi.mocked(User.getUserWithUsernamePassword);
    const createSessionMock = vi.mocked(Session.createSession);

    test("Returns 200 and sets refreshToken cookie and sets secure to true if login succeeds production", async () => {
        const req = mockLoginRequest("testUser", "testPassword");
        const res = mockLoginResponse();
        config.env = "production";
        getUserWithUsernamePasswordMock.mockResolvedValueOnce({ userId: "userId123" } as never);
        createSessionMock.mockResolvedValueOnce({ refreshToken: "refreshToken123" } as never);
        await AuthController.login(req, res);
        expect(getUserWithUsernamePasswordMock).toHaveBeenCalledWith("testUser", "testPassword");
        expect(createSessionMock).toHaveBeenCalledWith("userId123");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ accessToken: expect.any(String), message: "Authentication successful" });
        expect(res.cookie).toHaveBeenCalledWith("refreshToken", expect.any(String), expectedRefreshCookieOptions());
        expect(res.cookie).toHaveBeenCalledWith("csrfToken", expect.any(String), expectedCSRFOptions());
        
    });
    test("Returns 200 and sets refreshToken cookie and sets secure to false if login succeeds test", async () => {
        const req = mockLoginRequest("testUser", "testPassword");
        const res = mockLoginResponse();
        config.env = "test";
        getUserWithUsernamePasswordMock.mockResolvedValueOnce({ userId: "userId123" } as never);
        createSessionMock.mockResolvedValueOnce({ refreshToken: "refreshToken123" } as never);
        await AuthController.login(req, res);
        expect(getUserWithUsernamePasswordMock).toHaveBeenCalledWith("testUser", "testPassword");
        expect(createSessionMock).toHaveBeenCalledWith("userId123");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ accessToken: expect.any(String), message: "Authentication successful" });
        expect(res.cookie).toHaveBeenCalledWith("refreshToken", expect.any(String), expectedRefreshCookieOptions());
        expect(res.cookie).toHaveBeenCalledWith("csrfToken", expect.any(String), expectedCSRFOptions());
    });
});

describe("AuthController.logout", () => {
    function mockLogoutRequest() {
        return {} as Request;
    }

    function mockLogoutResponse() {
        const res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
            clearCookie: vi.fn().mockReturnThis()
        };
        return res as typeof res & Response;
    }

    beforeEach(() => {
        vi.clearAllMocks();
    });
    afterEach(() => {
        vi.clearAllMocks();
    });
    
    test("should return 200 and clear refreshToken cookie and csrfToken if logout succeeds", async () => {
        const session = { sessionId: randomUUID(), sessionVersion: 1 };
        const refreshToken = TokenService.refreshTokenEncrypt({
            sessionId: session.sessionId, 
            sessionVersion: session.sessionVersion,
            exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60 // 7 days from now
        });
        const revokeSessionMock = vi.mocked(Session.revokeSession);
        const req = mockLogoutRequest();
        const res = mockLogoutResponse();
        req.cookies = { refreshToken };
        await AuthController.logout(req, res);
        expect(revokeSessionMock).toHaveBeenCalledWith(session.sessionId);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Logout successful" });
        expect(res.clearCookie).toHaveBeenCalledWith("refreshToken", expectedRefreshCookieOptions());
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
    });

    test("returns 200 even if jwt error occurs for invalid refresh token", async () => {
        const req = mockLogoutRequest();
        const res = mockLogoutResponse();
        req.cookies = { refreshToken: "refreshToken123" }; // Add this line to mock the presence of the refreshToken cookie
        await AuthController.logout(req, res)
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Logout successful" });
        expect(res.clearCookie).toHaveBeenCalledWith("refreshToken", expectedRefreshCookieOptions());
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
    });
    test("should return 200 status if refresh token is missing", async () => {
        const req = mockLogoutRequest();
        const res = mockLogoutResponse();
        req.cookies = {}; // No refreshToken cookie
        await AuthController.logout(req, res)
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Logout successful" });
        expect(res.clearCookie).toHaveBeenCalledWith("csrfToken", expectedCSRFOptions());
        
    });
});

describe("AuthController.rotateSession", () => {
    function mockRotateSessionRequestWithValidRefreshAndCSRFTokens() {
        const session = { sessionId: randomUUID(), sessionVersion: 1, userId: randomUUID() };
        const refreshToken = TokenService.refreshTokenEncrypt({
            sessionId: session.sessionId, 
            sessionVersion: session.sessionVersion,
            userId: session.userId,
            exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60 // 7 days from now
        });
        const csrfToken = TokenService.csrfTokenEncrypt({ sessionId: session.sessionId });
        return { 
            cookies: { refreshToken },
            headers: { "x-csrf-token": csrfToken }
        } as unknown as Request;
    }

    function mockRotateSessionRequestWithoutRefreshToken() {
        const csrfToken = TokenService.csrfTokenEncrypt({ sessionId: randomUUID() });
        return { 
            cookies: {},
            headers: { "x-csrf-token": csrfToken }
        } as unknown as Request;
    }

    function mockRotateSessionRequestWithoutCSRFToken() {
        const refreshToken = TokenService.refreshTokenEncrypt({
            sessionId: randomUUID(),
            sessionVersion: 1,
            userId: randomUUID(),
            exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60 // 7 days from now
        });
        return {
            cookies: { refreshToken },
            headers: {}
        } as unknown as Request;
    }

    function mockRotateSessionResponse() {
        const res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
            cookie: vi.fn().mockReturnThis()
        };
        return res as typeof res & Response;
    }

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useRealTimers()
    });
    afterEach(() => {
        vi.clearAllMocks();
        vi.useRealTimers();
    });
    test("should return 200 and set new refreshToken cookie if session rotation succeeds", async () => {
        const req = mockRotateSessionRequestWithValidRefreshAndCSRFTokens(); 
        const res = mockRotateSessionResponse();
        const rotateSessionMock = vi.mocked(Session.rotateSession);
        rotateSessionMock.mockResolvedValue({ refreshToken: "newRefreshToken", gracePeriod: false });
        await AuthController.rotateSession(req, res);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.cookie).toHaveBeenCalledWith("refreshToken", "newRefreshToken", expectedRefreshCookieOptions());        
        expect(res.cookie).toHaveBeenCalledWith("csrfToken", expect.any(String), expectedCSRFOptions());
        expect(res.cookie).toHaveBeenCalledTimes(2); // refreshToken and csrfToken
        expect(res.json).toHaveBeenCalledWith({ accessToken: expect.any(String), message: "Session rotated successfully" });
        
    });
    test("should return 409 and indicate session rotated within grace period and not clear refresh session cookie", async () => {
        const req = mockRotateSessionRequestWithValidRefreshAndCSRFTokens(); 
        const res = mockRotateSessionResponse();
        const rotateSessionMock = vi.mocked(Session.rotateSession);
        rotateSessionMock.mockResolvedValue({ refreshToken: "", gracePeriod: true });
        await AuthController.rotateSession(req, res);
        expect(res.status).toHaveBeenCalledWith(409);
        expect(res.json).toHaveBeenCalledWith({ message: "Session rotated within grace period" });
    });
    test("should return 401 if refresh token is missing", async () => {
        const req = mockRotateSessionRequestWithoutRefreshToken();
        const res = mockRotateSessionResponse();
        await AuthController.rotateSession(req, res);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ message: "Authentication required" });
    });
    test("should throw SessionRotateError if refresh token is invalid", async () => {
        const req = mockRotateSessionRequestWithoutRefreshToken();
        req.cookies.refreshToken = "invalidToken";
        const res = mockRotateSessionResponse();
        await expect(AuthController.rotateSession(req, res)).rejects.toThrow(SessionRotateError);
        expect(Session.rotateSession).not.toHaveBeenCalled()
    });
    test("should throw SessionRotateError if token is signed with wrong secret", async () => {
        const req = mockRotateSessionRequestWithoutRefreshToken();
        req.cookies.refreshToken = jwt.sign({ sessionId: "sessionId", sessionVersion: 1, userId: "userId" }, "wrongSecret");
        const res = mockRotateSessionResponse();
        await expect(AuthController.rotateSession(req, res)).rejects.toThrow(SessionRotateError);
        expect(Session.rotateSession).not.toHaveBeenCalled()
    });
    test("should throw SessionRotateError if refresh token is expired", async () => {
        const req = mockRotateSessionRequestWithoutRefreshToken();
        req.cookies.refreshToken = TokenService.refreshTokenEncrypt({ sessionId: "sessionId", sessionVersion: 1, userId: "userId", exp: Math.floor(Date.now() / 1000) - 10 });
        const res = mockRotateSessionResponse();
        await expect(AuthController.rotateSession(req, res)).rejects.toThrow(SessionRotateError);
        expect(Session.rotateSession).not.toHaveBeenCalled()
    });
    test("should return 403 error for expired csrf token", async () => {
        const req = mockRotateSessionRequestWithValidRefreshAndCSRFTokens()
        const res = mockRotateSessionResponse();
        vi.setSystemTime(new Date(Date.now() + 1000 * 60 * 60 * 24 * 8)); // Move time forward beyond the expiration period
        await AuthController.rotateSession(req, res)
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({ message: "Invalid CSRF token" });
    });
    test("should return 403 if CSRF token is missing", async () => {
        const req = mockRotateSessionRequestWithoutCSRFToken();
        const res = mockRotateSessionResponse();
        await AuthController.rotateSession(req, res);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({ message: "CSRF token missing or invalid" });
    });
    test("should return 403 if CSRF token is signed with wrong secret", async () => {
        const req = mockRotateSessionRequestWithoutCSRFToken();
        req.headers["x-csrf-token"] = jwt.sign({ sessionId: "sessionId" }, "wrongSecret");
        const res = mockRotateSessionResponse();
        await AuthController.rotateSession(req, res);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({ message: "Invalid CSRF token" });
    });
    test("should return 403 if CSRF.sessionId is not the same as the session.sessionId", async () => {
        const req = mockRotateSessionRequestWithoutCSRFToken();
        req.headers["x-csrf-token"] = TokenService.csrfTokenEncrypt({ sessionId: randomUUID() });
        const res = mockRotateSessionResponse();
        await AuthController.rotateSession(req, res);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({ message: "CSRF token does not match session" });    
    });
    test("rotate session updates csrf token expiration", async () => {
        const req = mockRotateSessionRequestWithValidRefreshAndCSRFTokens();
        const res = mockRotateSessionResponse();
        const sessionId = TokenService.refreshTokenDecrypt(req.cookies.refreshToken).sessionId;
        let newCsrfToken = "";
        res.cookie = vi.fn().mockImplementation((name: string, value: string) => {
            if (name === "csrfToken") {
                newCsrfToken = value;
            }
            
        });
        const rotateSessionMock = vi.mocked(Session.rotateSession);
        rotateSessionMock.mockResolvedValue({ refreshToken: TokenService.refreshTokenEncrypt({ sessionId, sessionVersion: 1, userId: "userId", exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60 }), gracePeriod: false });
        await AuthController.rotateSession(req, res);
        const { sessionId: csrfSessionId, iat, exp } = TokenService.csrfTokenDecrypt(newCsrfToken) as { sessionId: string, iat: number, exp: number };    
        expect(csrfSessionId).toBe(sessionId);
        expect(iat).toBeDefined();
        expect(exp).toBeDefined();
        expect(exp - iat).toBe(7 * 24 * 60 * 60); // 7 days in seconds
        
        expect(res.cookie).toHaveBeenCalledWith("csrfToken", newCsrfToken, expectedCSRFOptions());
        expect(res.cookie).toHaveBeenCalledTimes(2); // refreshToken and csrfToken
    });
})
