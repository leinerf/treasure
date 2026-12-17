import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { Session } from "./Session.js"
import { TokenService } from "../services/TokenService.js";
import { SessionRepository } from "../../infra/db/repository/SessionRepository.js"
import { UserRepository } from "../../infra/db/repository/UserRepository.js"
import { Role, type User as UserEntity } from "./entity/User.js"

describe("Session.createSession", () => {
    let user: UserEntity;
    beforeEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
        const created_user = await UserRepository.save({ 
            username: "testuser", 
            email: "test@example.com", 
            password: "password",
            role: Role.User
        });
        if (!created_user) {
            throw new Error("Failed to create test user");
        }
        user = created_user;
    });
    afterEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
    });
    it("should create a session and return a refresh token", async () => {
        const userId = user.id;
        const result = await Session.createSession(userId);
        expect(result).toHaveProperty("refreshToken");
        expect(result).toHaveProperty("sessionId");
        expect(result.sessionId).toBeDefined();
        expect(typeof result.sessionId).toBe("string");
        const { sessionId, sessionVersion, exp } = TokenService.refreshTokenDecrypt(result.refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        expect(sessionId).toBeDefined();
        expect(typeof sessionId).toBe("string");
        expect(sessionVersion).toBe(1);
        expect(typeof sessionVersion).toBe("number");
        expect(exp).toBeDefined();
        expect(typeof exp).toBe("number");
        expect(result.sessionId).toBe(sessionId);
        const session = await SessionRepository.findById(sessionId);
        expect(session).toBeDefined();
        expect(session?.id).toBe(sessionId);
        expect(session?.userId).toBe(userId);
        expect(session?.sessionVersion).toBe(1);
        expect(session?.expiresAt).toBeDefined();
        expect(session?.expiresAt.getTime()).toBe(exp * 1000);
        expect(session?.revoked).toBe(false);
    });
    it("should throw an error if the user does not exist", async () => {
        await UserRepository.deleteAll();
        await expect(Session.createSession("non-existent-user-id")).rejects.toThrow();
    });
    it("should throw an error if the user ID is invalid", async () => {
        await expect(Session.createSession("")).rejects.toThrow();
    });
    it("should create a session with a 7 day expiration", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { exp } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const expiresAt = new Date(exp * 1000);
        const now = new Date();
        const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        expect(Math.abs(expiresAt.getTime() - sevenDaysFromNow.getTime())).toBeLessThan(1000); // Allow 1 second difference
    });
})
describe("Session.getSession", () => {
    let user: UserEntity;

    beforeEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
        const created_user = await UserRepository.save({ 
            username: "testuser", 
            email: "test@example.com", 
            password: "password",
            role: Role.User
        });
        if (!created_user) {
            throw new Error("Failed to create test user");
        }
        user = created_user;
    });
    afterEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
    });
    it("should retrieve a session by its ID", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion, exp } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const session = await Session.getSession(sessionId);
        const expiresAt = new Date(exp * 1000);
        expect(session).not.toBeNull();
        expect(session).toHaveProperty("id", sessionId);
        expect(session).toHaveProperty("sessionVersion", sessionVersion);
        expect(session).toHaveProperty("expiresAt", expiresAt);
    });
});

describe("Session.rotateSession", () => {
    let user: UserEntity;

    beforeEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
        const created_user = await UserRepository.save({ 
            username: "testuser", 
            email: "test@example.com", 
            password: "password",
            role: Role.User
        });
        if (!created_user) {
            throw new Error("Failed to create test user");
        }
        user = created_user;
        vi.useRealTimers();
    });
    afterEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
        
        vi.useRealTimers();
    });
    it("should rotate a session and return a new refresh token", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const result = await Session.rotateSession(sessionId, sessionVersion);
        expect(result).toHaveProperty("refreshToken");
        const { sessionId: newSessionId, sessionVersion: newSessionVersion } = TokenService.refreshTokenDecrypt(result.refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        expect(newSessionId).toBe(sessionId);
        expect(newSessionVersion).toBe(sessionVersion + 1);        
    });
    it("should throw an error if session does not exist", async () => {
        await expect(Session.rotateSession("nonexistent", 1)).rejects.toThrow();
    });
    it("should update expiresAt when rotating a session to another 7 days", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion, exp } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const oldExpiresAt = new Date(exp * 1000);
        
        const newTime = new Date(Date.now() + 1000 * 60 * 15);
        vi.setSystemTime(newTime); // advance system time by 15 minutes
        
        // pretend to rotate the session after some time has passed
        // log the current time after advancing the timers to simulate passage of time
        const result = await Session.rotateSession(sessionId, sessionVersion);
        const { sessionId: newSessionId, sessionVersion: newSessionVersion, exp: newExp } = TokenService.refreshTokenDecrypt(result.refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const newExpiresAt = new Date(newExp * 1000);
        expect(newSessionId).toBe(sessionId);
        expect(newSessionVersion).toBe(sessionVersion + 1);
        expect(newExpiresAt.getTime()).toBeGreaterThan(oldExpiresAt.getTime());
    });
    it("should update the session version last rotated time", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const sessionBefore = await SessionRepository.findById(sessionId);
        if (!sessionBefore) throw new Error("Session not found");
        const oldUpdatedAt = sessionBefore.sessionVersionUpdatedAt;
        vi.setSystemTime(new Date(Date.now() + 1000 * 60 * 15)); // advance system time by 15 minutes
        await Session.rotateSession(sessionId, sessionVersion);
        const sessionAfter = await SessionRepository.findById(sessionId);
        if (!sessionAfter) throw new Error("Session not found");
        expect(sessionAfter.sessionVersionUpdatedAt.getTime()).toBeGreaterThan(oldUpdatedAt.getTime());
    });
    it("it should revoke session if rotating with an invalid version", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        vi.setSystemTime(new Date(Date.now() + 1000 * 60 * 15)); // advance system time by 15 minutes
        // to not trigger grace period logic, we advance the system time by 15 minutes
        await expect(Session.rotateSession(sessionId, sessionVersion + 1)).rejects.toThrow();
        const session = await SessionRepository.findById(sessionId);
        expect(session).toHaveProperty("revoked", true);
    });
    it("it should not revoke session if rotating with the correct version within grace period", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        // This should rotate as expected
        await Session.rotateSession(sessionId, sessionVersion);
        // Rotate again within the grace period to test that it doesn't revoke the session immediately
        const { gracePeriod } = await Session.rotateSession(sessionId, sessionVersion);
        const sessionAfter = await SessionRepository.findById(sessionId);
        expect(gracePeriod).toBe(true);
        expect(sessionAfter).toHaveProperty("revoked", false);
    });
    it("it should not revoke other user's sessions when revoking a specific user's sessions", async () => {
        const { refreshToken: otherSessionRefreshToken } = await Session.createSession(user.id);
        const { refreshToken: sessionForUserRefreshToken } = await Session.createSession(user.id);
        const { sessionId, sessionVersion } = TokenService.refreshTokenDecrypt(sessionForUserRefreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        vi.setSystemTime(new Date(Date.now() + 1000 * 60 * 15));
        await expect(Session.rotateSession(sessionId, sessionVersion + 1)).rejects.toThrow();
        const { sessionId: otherSessionId } = TokenService.refreshTokenDecrypt(otherSessionRefreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        const otherSession = await SessionRepository.findById(otherSessionId);
        expect(otherSession).toHaveProperty("revoked", false);
    });
});

describe("Session.revokeSession", () => {
    let user: UserEntity;

    beforeEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
        const created_user = await UserRepository.save({ 
            username: "testuser", 
            email: "test@example.com", 
            password: "password",
            role: Role.User
        });
        if (!created_user) {
            throw new Error("Failed to create test user");
        }
        user = created_user;
    });
    afterEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
    });
    it("should revoke a specific session", async () => {
        const { refreshToken } = await Session.createSession(user.id);
        const { sessionId } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
        await Session.revokeSession(sessionId);
        const session = await SessionRepository.findById(sessionId);
        expect(session).toHaveProperty("revoked", true);
    });
});

describe("Session.revokeUserSessions", () => {
    let user: UserEntity;

    beforeEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
        const created_user = await UserRepository.save({ 
            username: "testuser", 
            email: "test@example.com", 
            password: "password",
            role: Role.User
        });
        if (!created_user) {
            throw new Error("Failed to create test user");
        }
        user = created_user;
    });
    afterEach(async () => {
        await SessionRepository.deleteAll();
        await UserRepository.deleteAll();
    });
    it("should revoke all sessions for a user", async () => {
        for (let i = 0; i < 3; i++) {
            await Session.createSession(user.id);
        }
        await Session.revokeUserSessions(user.id);
        const sessions = await SessionRepository.findByUserId(user.id);
        expect(sessions).toHaveLength(3);
        for(const session of sessions) {
            expect(session).toHaveProperty("userId", user.id);
            expect(session).toHaveProperty("revoked", true);
        }
    });
    it("should not revoke sessions for other users", async () => {
        const otherUser = await UserRepository.save({ 
            username: "otheruser", 
            email: "other@example.com", 
            password: "password",
            role: Role.User
        });
        if (!otherUser) {
            throw new Error("Failed to create other test user");
        }
        for (let i = 0; i < 3; i++) {
            await Session.createSession(otherUser.id);
        }
        await Session.createSession(user.id);
        await Session.revokeUserSessions(user.id);
        const userSessions = await SessionRepository.findByUserId(user.id);
        expect(userSessions).toHaveLength(1);
        expect(userSessions[0]).toHaveProperty("revoked", true);
        const sessions = await SessionRepository.findByUserId(otherUser.id);
        expect(sessions).toHaveLength(3);
        for(const session of sessions) {
            expect(session).toHaveProperty("userId", otherUser.id);
            expect(session).toHaveProperty("revoked", false);
        }
    });
});