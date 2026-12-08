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
    test("should return 401 if no JWT is provided", async () => {
        const req: Partial<Request> = {
            cookies: {}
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
    test("should return 401 if JWT is expired", async () => {
        
        const userId = randomUUID();
        const jwt = TokenService.jwtEncrypt({ userId: userId });
        const req: Partial<Request> = {
            cookies: {
                jwt: jwt
            }
        };
        const res: Partial<Response> = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn(),
            locals: { }
        };
        const next = vi.fn();
        const clock = vi.useFakeTimers();
        clock.setSystemTime(Date.now() + (2 * 60 * 60 * 1000)); // Set the system time to 2 hours in the future
        
        auth(req as Request, res as Response, next as NextFunction);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized Expired Token" });
        vi.useRealTimers(); // Reset the system time after the test
    });
    test("should call next if JWT is provided", async () => {
        const userId = randomUUID()
        const jwt = TokenService.jwtEncrypt({userId: userId});
        const req: Partial<Request> = {
            cookies: {
                jwt: jwt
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
    test("should return 401 if JWT is valid but userId is missing", async () => {
        const jwt = TokenService.jwtEncrypt({ });
        const req: Partial<Request> = {
            cookies: {
                jwt: jwt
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
    test("should return 401 if JWT is garbage", async () => {
        const jwt = "garbage-jwt-token"
        const req: Partial<Request> = {
            cookies: {
                jwt: jwt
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
    test("invalid jwt signature fails with 401", async () => {
        const payload = { userId: randomUUID() };
        const jwtInvalidSignature = jwt.sign(payload, "wrong-secret");
        const req: Partial<Request> = {
            cookies: {
                jwt: jwtInvalidSignature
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
        
});