import { describe, test, expect } from "vitest";
import type { Request } from "express";
import { checkCsrfHeader } from "./csrfHeader.js";

describe("checkCsrfHeader", () => {
    test("should return the token if csrf header is valid", () => {
        const req = {
            headers: { "x-csrf-token": "valid-token" }
        } as unknown as Request;

        const result = checkCsrfHeader(req);
        expect(result).toBe('valid-token');
    });

    test("should return null if csrf header is missing", () => {
        const req = {
            headers: {}
        } as unknown as Request;

        const result = checkCsrfHeader(req);
        expect(result).toBe(null);
    });

    test("should return null if csrf header is invalid", () => {
        const req = {
            headers: {
                "x-csrf-token": ""
            }
        } as unknown as Request;

        const result = checkCsrfHeader(req);
        expect(result).toBe(null);
    });
});