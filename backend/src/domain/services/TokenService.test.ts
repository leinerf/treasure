import { describe, it, expect, vi, afterEach } from 'vitest';
import { TokenService } from './TokenService.js';
import crypto, { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

describe('TokenService', () => {
    afterEach(() => {
        vi.useRealTimers();
    });
    it('should create HMAC token and verify timing safe equal', () => {
        const message = 'message';
        const hmac1 = TokenService.createHmacToken(message);
        const hmac2 = TokenService.createHmacToken(message);
        expect(TokenService.timingSafeEqual(hmac1, hmac2)).toBe(true);
    });
    it('should return false for different HMAC tokens', () => {
        const message = 'message';
        const hmac1 = TokenService.createHmacToken(message);
        const hmac2 = TokenService.createHmacToken('different-message');
        expect(TokenService.timingSafeEqual(hmac1, hmac2)).toBe(false);
    });
    it('should not use empty string as secret', () => {
        const message = 'message';
        const hmac1 = TokenService.createHmacToken(message);
        const hmac2 = crypto.createHmac('sha256', '').update(message).digest('hex');
        expect(TokenService.timingSafeEqual(hmac1, hmac2)).toBe(false);
    });
    it('should generate random 32-byte token of specified length', () => {
        const token = TokenService.generateRandomToken();
        expect(token).toHaveLength(64); // 32 bytes in hex is 64 characters
    });
    it('should encrypt and decrypt token correctly', () => {
        const payload = { userId: randomUUID()  };
        const token = TokenService.tokenEncrypt(payload, 'secret', { expiresIn: '1h' });
        expect(token).toBeDefined();
        expect(typeof token).toBe('string');
        if (token) {
            const decoded = TokenService.tokenDecrypt(token, 'secret')
            for (const [key, value] of Object.entries(payload)) {
                expect(decoded).toHaveProperty(key, value);
            }
        }
    });
    it('should encrypt and decrypt access token correctly', () => {
        const payload = { userId: randomUUID() };
        const accessToken = TokenService.accessTokenEncrypt(payload);
        expect(accessToken).toBeDefined();
        expect(typeof accessToken).toBe('string');
        if (accessToken) {
            const decoded = TokenService.accessTokenDecrypt(accessToken);
            for (const [key, value] of Object.entries(payload)) {
                expect(decoded).toHaveProperty(key, value);
            }
        }
    });
    it('should fail to decrypt when access token expires', () => {
        const payload = { userId: randomUUID() };
        const accessToken = TokenService.accessTokenEncrypt(payload);
        expect(accessToken).toBeDefined();
        expect(typeof accessToken).toBe('string');
        if (accessToken) {
            // Simulate token expiration by using a very short-lived token
            vi.useFakeTimers();
            vi.advanceTimersByTime(1 * 60 * 60 * 1000);// Advance time by 1 hour to simulate expiration
            expect(() => TokenService.accessTokenDecrypt(accessToken)).toThrow(jwt.TokenExpiredError);
        }
    });
    it('should encrypt and decrypt refresh token correctly', () => {
        const payload = { userId: randomUUID() };
        const refreshToken = TokenService.refreshTokenEncrypt(payload);
        expect(refreshToken).toBeDefined();
        expect(typeof refreshToken).toBe('string');
        if (refreshToken) {
            const decoded = TokenService.refreshTokenDecrypt(refreshToken);
            for (const [key, value] of Object.entries(payload)) {
                expect(decoded).toHaveProperty(key, value);
            }
        }
    });
    it('should fail to decrypt when refresh token expires', () => {
        const payload = { userId: randomUUID() };
        const refreshToken = TokenService.refreshTokenEncrypt(payload);
        expect(refreshToken).toBeDefined();
        expect(typeof refreshToken).toBe('string');
        if (refreshToken) {
            // Simulate token expiration by using a very short-lived token
            vi.useFakeTimers();
            vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);// Advance time by 8 days to simulate expiration
            expect(() => TokenService.refreshTokenDecrypt(refreshToken)).toThrow(jwt.TokenExpiredError);
        }
    });
});