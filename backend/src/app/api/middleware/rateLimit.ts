import { rateLimit } from 'express-rate-limit';
import type { Request, Response } from 'express';

// Run the rate limiter after the user has been authenticated and the session has been created. This way, we can use the session ID to identify the user and apply rate limiting based on that instead of the IP address.
export class RateLimiter {
    public static async loginLimiter() {
        return rateLimit({
            windowMs: 5 * 60 * 1000, // 15 minutes
            limit: 5, // Limit each IP to 5 requests per `window` (here, per 15 minutes)
            message: 'Too many login attempts from this IP, please try again after 15 minutes',
            standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
            legacyHeaders: false, // Disable the `X-RateLimit-*` headers
            keyGenerator: (req: Request, res: Response): string => {
                // Use the session ID as the key for rate limiting
                return `${req.body.username}:${req.ip}`;
            }
        });
    }
}