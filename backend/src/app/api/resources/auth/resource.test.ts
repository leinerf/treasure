import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import router from "./resource.js";

describe("Auth Resource Route /login", () => {
    let app: express.Express;

    beforeEach(() => {
        app = express();
        app.use(express.json());
        app.use('/api', router);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test("should return 400 with empty req body", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .send();
        expect(response.status).toBe(400);

        const response2 = await request(app)
            .post("/api/auth/login")
            .send({});
        expect(response2.status).toBe(400);
    })

    test("rate limit middleware included", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .send();
        expect(response.status).toBe(400);
        expect(response.headers).toHaveProperty("ratelimit-limit");
        expect(response.headers["ratelimit-limit"]).toBe("5");
        console.log(response.headers)
    });
})