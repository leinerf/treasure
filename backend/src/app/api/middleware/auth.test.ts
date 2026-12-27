import { auth } from "./auth.js";
import { describe, test, expect, vi, afterEach } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { TokenService } from "../../../domain/services/TokenService.js";
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

describe("Auth Middleware", () => {
    afterEach(() => {
        vi.useRealTimers();
    });
        test("should call next if accessToken is provided", async () => {
        const userId = randomUUID()
        const accessToken = TokenService.accessTokenEncrypt({userId: userId});
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${accessToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(next).toHaveBeenCalled();
        expect(res.locals).toBeDefined();
        if(res.locals) {
            expect(res.locals.userId).toBe(userId);
        }
    });
    test("should return 401 if no AccessToken is provided", async () => {
        const req: Partial<Request> = {
            headers: {
                authorization: undefined
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("should return 401 if accessToken is at expired boundary", async () => {
        
        const userId = randomUUID();
        const accessToken = TokenService.accessTokenEncrypt({ userId: userId });
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${accessToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        const clock = vi.useFakeTimers();
        clock.setSystemTime(Date.now() + (16 * 60 * 1000)); // Set the system time to 16 minutes in the future
        
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized Expired Token" });
        vi.useRealTimers(); // Reset the system time after the test
    });
    test("should call next if accessToken is before expired boundary", async () => {
        const userId = randomUUID();
        const accessToken = TokenService.accessTokenEncrypt({ userId: userId });
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${accessToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        const clock = vi.useFakeTimers();
        clock.setSystemTime(Date.now() + (14 * 60 * 1000)); // Set the system time to 14 minutes in the future
        auth(req as Request, res as Response, next as NextFunction);
        expect(next).toHaveBeenCalled();
        vi.useRealTimers(); // Reset the system time after the test
    });
    test("should return 401 if accessToken is valid but userId is missing", async () => {
        const accessToken = TokenService.accessTokenEncrypt({ });
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${accessToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("should return 401 if accessToken is garbage", async () => {
        const accessToken = "garbage-access-token"
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${accessToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("invalid accessToken signature fails with 401", async () => {
        const payload = { userId: randomUUID() };
        const accessTokenInvalidSignature = jwt.sign(payload, "wrong-secret");
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${accessTokenInvalidSignature}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("should return 401 if authorization header is missing", async () => {
        const req: Partial<Request> = {
            headers: {}
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("should return 401 if authorization header is malformed", async () => {
        const userId = randomUUID() 
        const accessToken = TokenService.accessTokenEncrypt({userId: userId});
        const req: Partial<Request> = {
            headers: {
                authorization: "Basic " + accessToken
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("should return 401 if accessToken is missing Bearer prefix", async () => {
        const userId = randomUUID();
        const accessToken = TokenService.accessTokenEncrypt({ userId: userId });
        const req: Partial<Request> = {
            headers: {
                authorization: `${accessToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("should return 401 if refreshToken is used instead of accessToken", async () => {
        const userId = randomUUID();
        const refreshToken = TokenService.refreshTokenEncrypt({ userId: userId });
        const req: Partial<Request> = {
            headers: {
                authorization: `Bearer ${refreshToken}`
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    });
    test("this sucks", async () => {
        throw new Error("This test is not implemented yet");
    });
});