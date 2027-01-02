import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Request, Response } from 'express';

// Run the rate limiter after the user has been authenticated and the session has been created.
export class RateLimiter {
    public static loginUsernameIpLimiter() {
        return rateLimit({
            limit: 5, // Limit each username+IP to 5 requests per `window` (here, per 15 minutes)
            windowMs: 15 * 60 * 1000, // 15 minutes
            handler: (req: Request, res: Response) => {
                res.status(429).json({ message: 'Too many login attempts for this username from this IP, please try again after 15 minutes' });
            },
            standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
            legacyHeaders: false, // Disable the `X-RateLimit-*` headers
            //requires res for keyGenerator to work, so we need to use the express middleware signature here instead of the async function signature
            /* eslint-disable no-unused-vars */
            keyGenerator: (req: Request, res: Response): string => {
                if(!req.body || !req.body.username) {
                    return ipKeyGenerator(req.ip!, 56)
                }
                return `${req.body.username}:${ipKeyGenerator(req.ip!, 56)}`;
            },
            skipSuccessfulRequests: true, // Skip successful requests (status < 400) from being counted towards the rate limit. Standard practice for login endpoints, as we want to limit failed login attempts, not successful ones.
        });
    }

    public static loginIpLimiter() {
        return rateLimit({
            windowMs: 15 * 60 * 1000, // 15 minutes
            limit: 15, // Limit each IP to 15 requests per `window` (here, per 15 minutes)
            handler: (req: Request, res: Response) => {
                res.status(429).json({ message: 'Too many login attempts from this IP, please try again after 15 minutes' });
            },
            standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
            legacyHeaders: false, // Disable the `X-RateLimit-*` headers
            skipSuccessfulRequests: true, // Skip successful requests (status < 400) from being counted towards the rate limit. Standard practice for login endpoints, as we want to limit failed login attempts, not successful ones.
        });
    }
}