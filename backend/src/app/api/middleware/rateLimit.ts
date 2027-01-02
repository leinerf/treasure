import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Request, Response } from 'express';

// Run the rate limiter after the user has been authenticated and the session has been created. This way, we can use the session ID to identify the user and apply rate limiting based on that instead of the IP address.
export class RateLimiter {
    public static async loginUsernameIpLimiter() {
        return rateLimit({
            windowMs: 5 * 60 * 1000, // 15 minutes
            message: 'Too many login attempts from this IP, please try again after 15 minutes',
            standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
            legacyHeaders: false, // Disable the `X-RateLimit-*` headers
            //requires res for keyGenerator to work, so we need to use the express middleware signature here instead of the async function signature
            /* eslint-disable no-unused-vars */
            keyGenerator: (req: Request, res: Response): string => {
                // Use the session ID as the key for rate limiting
                if(!req.body.username) {
                    return ipKeyGenerator(req.ip!, 56)
                }
                return `${req.body.username}:${req.ip}`;
            },
            skipSuccessfulRequests: true, // Skip successful requests (status < 400) from being counted towards the rate limit. Standard practice for login endpoints, as we want to limit failed login attempts, not successful ones.
        });
    }

    public static async loginIpLimiter() {
        return rateLimit({
            windowMs: 5 * 60 * 1000, // 15 minutes
            limit: 15, // Limit each IP to 15 requests per `window` (here, per 15 minutes)
            message: 'Too many login attempts from this IP, please try again after 15 minutes',
            standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
            legacyHeaders: false, // Disable the `X-RateLimit-*` headers
            skipSuccessfulRequests: true, // Skip successful requests (status < 400) from being counted towards the rate limit. Standard practice for login endpoints, as we want to limit failed login attempts, not successful ones.
        });
    }
}