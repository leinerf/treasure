import crypto from 'node:crypto';
import { config } from '../../config.js';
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
}