import crypto from 'node:crypto';
import { config } from '../../config.js';
import jwt from 'jsonwebtoken';

export class TokenService {
    public static createHmacToken(message: string): string {
        return crypto.createHmac('sha256', config.verification_code_secret).update(message).digest('hex');
    }

    public static timingSafeEqual(hmac1: string, hmac2: string): boolean {
        const a = Buffer.from(hmac1, 'hex');
        const b = Buffer.from(hmac2, 'hex');
        return crypto.timingSafeEqual(a, b);
    }

    public static generateRandomToken(): string {
        // Generate a random token of 32 bytes (64 hex characters)
        return crypto.randomBytes(32).toString('hex');
    }

    public static hashToken(message: string): string {
        return crypto.createHash('sha256').update(message).digest('hex');
    }

    public static tokenEncrypt(payload: Record<string, unknown>, secret: string, options: jwt.SignOptions ): string {
        return jwt.sign(payload, secret, { ...options, algorithm: "HS256" });
    }

    public static tokenDecrypt(token: string, secret: string ): Record<string, unknown> {
        const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] }) as Record<string, unknown>;
        return decoded;
    }

    public static accessTokenEncrypt(payload: Record<string, unknown>): string {
        return TokenService.tokenEncrypt(payload, config.access_token_secret, { expiresIn: "15m" });
    }

    public static accessTokenDecrypt(token: string): Record<string, unknown> {
        return TokenService.tokenDecrypt(token, config.access_token_secret);
    }

    public static refreshTokenEncrypt(payload: Record<string, unknown>, options?: jwt.SignOptions): string {
        if(payload.exp && !options) {
            return TokenService.tokenEncrypt(payload, config.refresh_token_secret, {});
        }
        return TokenService.tokenEncrypt(payload, config.refresh_token_secret, { expiresIn: "7d", ...options });
    }

    public static refreshTokenDecrypt(token: string): Record<string, unknown> {
        return TokenService.tokenDecrypt(token, config.refresh_token_secret);
    }

    public static csrfTokenEncrypt(payload: Record<string, unknown>, options?: jwt.SignOptions): string {
        return TokenService.tokenEncrypt(payload, config.csrf_token_secret, { expiresIn: "7d", ...options });
    }

    public static csrfTokenDecrypt(token: string): Record<string, unknown> {
        return TokenService.tokenDecrypt(token, config.csrf_token_secret);
    }
}