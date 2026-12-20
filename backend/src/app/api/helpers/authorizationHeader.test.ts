import { describe, test, expect } from "vitest";
import type { Request } from "express";

import { checkAuthorizationHeader } from "./authorizationHeader.js";

describe("checkAuthorizationHeader", () => {
    test("should return the token if authorization header is valid", () => {
        const req = {
            headers: {
                authorization: "Bearer valid-token"
            }
        } as Request;

        const result = checkAuthorizationHeader(req);
        expect(result).toBe('valid-token');
    });

    test("should return null if authorization header is missing", () => {
        const req = {
            headers: {}
        } as Request;

        const result = checkAuthorizationHeader(req);
        expect(result).toBe(null);
    });

    test("should return null if authorization header is invalid", () => {
        const req = {
            headers: {
                authorization: "giver invalid-token"
            }
        } as Request;

        const result = checkAuthorizationHeader(req);
        expect(result).toBe(null);
    });
});