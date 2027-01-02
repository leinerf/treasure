import { RateLimiter } from './rateLimit.js';
import type { Request, Response } from 'express';
import { describe, expect, vi, beforeEach, afterEach, it } from 'vitest';
import request from 'supertest';
import express from 'express';

describe('RateLimiter.loginUsernameIpLimiter', () => {
    let app: express.Express;
    beforeEach(() => {
        vi.useFakeTimers();
        app = express();
        app.set('trust proxy', true); // Trust the first proxy in front of the app, so that req.ip returns the correct IP address when behind a proxy.
        app.use(express.json()); // Parse JSON bodies for this app. This is necessary to access req.body.username in the rate limiter's keyGenerator function.
        const limiter = RateLimiter.loginUsernameIpLimiter();
        app.use(limiter);
        
    })
    afterEach(() => {
        vi.useRealTimers();
    })
    it('should allow requests unlimited time if status is 200', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(200).send('Login successful');
        })
        // Current limit is 5 requests per 15 minutes, but since we are skipping successful requests (status < 400), all 8 requests should be allowed.
        for (let i = 0; i < 8; i++) {
            const response = await request(app)
                .post('/login')
                .send({ username: 'testuser' })
                .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
            expect(response.status).toBe(200);
        }
    });
    it('should limit requests to 5 per 15 minutes if status is 400', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(400).send('Login failed');
        })
        // Current limit is 5 requests per 15 minutes, and since we are counting failed requests (status >= 400), the 6th request should be blocked.
        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .post('/login')
                .send({ username: 'testuser' })
                .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
            expect(response.status).toBe(400);
        }
        const response = await request(app)
            .post('/login')
            .send({ username: 'testuser' })
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response.status).toBe(429); // Expect a 429 Too Many Requests response
    });
    it('should limit requests to 5 per 15 minutes for unique username + IP combinations', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(400).send('Login failed');
        })
        // Current limit is 5 requests per 15 minutes, and since we are counting failed requests (status >= 400), the 6th request should be blocked.
        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .post('/login')
                .send({ username: 'testuser' })
                .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
            expect(response.status).toBe(400);
        }
        const response = await request(app)
            .post('/login')
            .send({ username: 'testuser' })
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response.status).toBe(429); // Expect a 429 Too Many Requests response

        // Now, let's test with a different username but the same IP address. This should be allowed since the key is based on username + IP.
        const response2 = await request(app)
            .post('/login')
            .send({ username: 'testuser2' })
            .set('X-Forwarded-For', '2.3.4.5'); // Set the IP address for the request
        expect(response2.status).toBe(400); // Expect a 400 response since this is the first failed attempt for this username + IP combination

        const response3 = await request(app)
            .post('/login')
            .send({ username: 'testuser2' })
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response3.status).toBe(400); // Expect a 400 response since this is the first failed attempt for this username + IP combination

        const response4 = await request(app)
            .post('/login')
            .send({ username: 'testuser' })
            .set('X-Forwarded-For', '2.3.4.5'); // Set the IP address for the request
        expect(response4.status).toBe(400); // Expect a 400 response since this is the first failed attempt for this username + IP combination
    })
    it('should limit requests to 5 per 15 minutes for unique IP addresses when username is not provided', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(400).send('Login failed');
        })
        // Current limit is 5 requests per 15 minutes, and since we are counting failed requests (status >= 400), the 6th request should be blocked.
        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .post('/login')
                .send({}) // No username provided
                .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
            expect(response.status).toBe(400);
        }
        const response = await request(app)
            .post('/login')
            .send({}) // No username provided
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response.status).toBe(429); // Expect a 429 Too Many Requests response

        // Now, let's test with a different IP address but no username. This should be allowed since the key is based on IP when username is not provided.
        const response2 = await request(app)
            .post('/login')
            .send({}) // No username provided
            .set('X-Forwarded-For', '2.3.4.5'); // Set the IP address for the request
        expect(response2.status).toBe(400); // Expect a 400 response since this is the first failed attempt for this IP address
    })
    it('should reset the limit after 15 minutes', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(400).send('Login failed');
        })
        // Current limit is 5 requests per 15 minutes, and since we are counting failed requests (status >= 400), the 6th request should be blocked.
        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .post('/login')
                .send({ username: 'testuser' })
                .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
            expect(response.status).toBe(400);
        }
        const response = await request(app)
            .post('/login')
            .send({ username: 'testuser' })
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response.status).toBe(429); // Expect a 429 Too Many Requests response

        vi.advanceTimersByTime(14 * 60 * 1000);
        const response2 = await request(app)
            .post('/login')
            .send({ username: 'testuser' })
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response2.status).toBe(429); // Expect a 429 response since this is the first failed attempt after the limit reset

        // Fast-forward time by 15 minutes
        vi.advanceTimersByTime(1 * 60 * 1000);
        
        // Now, the limit should be reset, and we should be able to make requests again.
        const response3 = await request(app)
            .post('/login')
            .send({ username: 'testuser' })
            .set('X-Forwarded-For', '1.2.3.4'); // Set the IP address for the request
        expect(response3.status).toBe(400); // Expect a 400 response since this is the first failed attempt after the limit reset
    })
})

describe('RateLimiter.loginIpLimiter', () => {
    let app: express.Express;
    beforeEach(() => {
        vi.useFakeTimers();
        app = express();
        app.use(express.json()); // Parse JSON bodies for this app. This is necessary to access req.body.username in the rate limiter's keyGenerator function.
        const limiter = RateLimiter.loginIpLimiter();
        app.use(limiter);
        
    })
    afterEach(() => {
        vi.useRealTimers();
    })
    it('should allow requests unlimited time if status is 200', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(200).send('Login successful');
        })
        // Current limit is 15 requests per 15 minutes, but since we are skipping successful requests (status < 400), all 20 requests should be allowed.
        for (let i = 0; i < 20; i++) {
            const response = await request(app)
                .post('/login')
            expect(response.status).toBe(200);
        }
    });
    it('should limit requests to 15 per 15 minutes if status is 400', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(400).send('Login failed');
        })
        // Current limit is 15 requests per 15 minutes, and since we are counting failed requests (status >= 400), the 16th request should be blocked.
        for (let i = 0; i < 15; i++) {
            const response = await request(app)
                .post('/login')
            expect(response.status).toBe(400);
        }
        const response = await request(app)
            .post('/login')
        expect(response.status).toBe(429); // Expect a 429 Too Many Requests response
    });
    it('should reset the limit after 15 minutes', async () => {
        app.post('/login', (req: Request, res: Response) => {
            res.status(400).send('Login failed');
        })
        // Current limit is 15 requests per 15 minutes, and since we are counting failed requests (status >= 400), the 16th request should be blocked.
        for (let i = 0; i < 15; i++) {
            const response = await request(app)
                .post('/login')
            expect(response.status).toBe(400);
        }
        const response = await request(app)
            .post('/login')
        expect(response.status).toBe(429); // Expect a 429 Too Many Requests response

        // Fast-forward time by 14 minutes
        vi.advanceTimersByTime(14 * 60 * 1000);
        const response2 = await request(app)
            .post('/login')
        expect(response2.status).toBe(429); // Expect a 429 Too Many Requests response since the limit has not reset yet    

        // Fast-forward time by 15 minutes
        vi.advanceTimersByTime(1 * 60 * 1000);
        
        // Now, the limit should be reset, and we should be able to make requests again.
        const response3 = await request(app)
            .post('/login')
        expect(response3.status).toBe(400); // Expect a 400 response since this is the first failed attempt after the limit reset
    })
})