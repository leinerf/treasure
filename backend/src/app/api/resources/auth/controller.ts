import { type Request, type Response } from "express";
import User from "../../../../domain/models/User.js";
import EmailService from "../../../../domain/services/emailService.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { TokenService } from "../../../../domain/services/TokenService.js";
import { InvalidEntryError } from "../../../../domain/errors/InvalidEntryError.js";
import { UserNotFoundError } from "../../../../domain/errors/UserNotFoundError.js";
import { Session } from "../../../../domain/models/Session.js";
import jwt from "jsonwebtoken";
import { SessionRotateError } from "../../../../domain/errors/SessionRotateError.js";
import { httpOnlyCookieOptions, csrfCookieOptions } from "../util/cookieSettings.js";
import { checkCsrfHeader } from "../../helpers/csrfHeader.js";
import { RequestEntryNotFoundError } from "../../errors/RequestEntryNotFound.js";

class AuthController {
    public static async createVerificationEmail(req: Request, res: Response): Promise<Response> {
        AuthController.checkRequestBodyFields(req, ["email"]);
        const { email } = req.body;
        const { code } = await User.createEmailVerificationCode(email);
        await EmailService.sendVerificationEmail(email, code);  
        
        return res.status(200).json({ message: "Verification email sent" });
    }

    public static async register(req: Request, res: Response): Promise<Response> {
        AuthController.checkRequestBodyFields(req, ["username", "email", "emailVerificationCode", "password"]);
        const { username, email, emailVerificationCode, password } = req.body;
        const { user } = await User.createNewUser(username, email, emailVerificationCode, password);
        
        LoggingService.info(`New user registered id: ${user.id}`);
        return res.status(200).json({ message: "User registered successfully" });
    }

    public static async login(req: Request, res: Response): Promise<Response> {
        AuthController.checkRequestBodyFields(req, ["username", "password"]);
        const { username, password } = req.body;
        const { userId } = await User.getUserWithUsernamePassword(username, password);
        const accessToken = TokenService.accessTokenEncrypt({ userId });
        const { refreshToken, sessionId } = await Session.createSession(userId);
        const options = httpOnlyCookieOptions();
        res.cookie("refreshToken", refreshToken, options);
        const csrfToken = TokenService.csrfTokenEncrypt({ sessionId });
        res.cookie("csrfToken", csrfToken, csrfCookieOptions());
        return res.status(200).json({ accessToken, message: "Authentication successful" });
    }

    public static async logout(req: Request, res: Response): Promise<Response> {
        try {
            const refreshToken = req.cookies.refreshToken;
            if (refreshToken) {
                const { sessionId } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, exp: number };
                await Session.revokeSession(sessionId)
            }
        } catch (error) {
            if(error instanceof jwt.JsonWebTokenError) {
                LoggingService.warn(`Invalid refresh token during logout: ${error}`);
            } else {
                LoggingService.error(`error during logout: ${error}`);
            }
        }
        res.clearCookie("csrfToken", csrfCookieOptions());
        res.clearCookie("refreshToken", httpOnlyCookieOptions());
        return res.status(200).json({ message: "Logout successful" });
    }

    public static async rotateSession(req: Request, res: Response): Promise<Response> {
        const csrfToken = checkCsrfHeader(req);
        if(!csrfToken) {
            return res.status(403).json({ message: "CSRF token missing or invalid" });
        }
        const refreshToken = req.cookies.refreshToken;
        if (!refreshToken) {
            return res.status(401).json({ message: "Authentication required" });
        }
        let csrfSessionId: string;
        try {
            const { sessionId } = TokenService.csrfTokenDecrypt(csrfToken) as { sessionId: string };
            csrfSessionId = sessionId;
        } catch (error) {
            if(error instanceof jwt.JsonWebTokenError) {
                LoggingService.warn(`Invalid CSRF token: ${error}`);
                return res.status(403).json({ message: "Invalid CSRF token" });
            } else {
                LoggingService.error(`Error during CSRF token validation: ${error}`);
            }
            throw error;
        }
        let sessionId: string, sessionVersion: number, userId: string;
        try {
            ({ sessionId, sessionVersion, userId } = TokenService.refreshTokenDecrypt(refreshToken) as { sessionId: string, sessionVersion: number, userId: string, exp: number });
        } catch (error) {
            if(error instanceof jwt.JsonWebTokenError) {
                LoggingService.warn(`Invalid refresh token: ${error}`);
                throw new SessionRotateError("Invalid refresh token");
            } else {
                LoggingService.error(`Error during refresh token validation: ${error}`);
            }
            throw error;
        }
        if(csrfSessionId !== sessionId) {
            return res.status(403).json({ message: "CSRF token does not match session" });
        }
        const { refreshToken: newRefreshToken, gracePeriod } = await Session.rotateSession(sessionId, sessionVersion);
        if(gracePeriod) {
            LoggingService.info(`Session rotated within grace period: ${gracePeriod}`);
            return res.status(409).json({ message: "Session rotated within grace period" });
        }
        const accessToken = TokenService.accessTokenEncrypt({ userId });
        const options = httpOnlyCookieOptions();
        res.cookie("refreshToken", newRefreshToken, options);
        res.cookie("csrfToken", TokenService.csrfTokenEncrypt({ sessionId }), csrfCookieOptions());
        return res.status(200).json({ accessToken, message: "Session rotated successfully" });
    }

    public static async createPasswordReset(req: Request, res: Response): Promise<Response> {
        AuthController.checkRequestBodyFields(req, ["email"]);
        const { email } = req.body;
        try {
            const { code } = await User.createPasswordResetCode(email);
            await EmailService.sendPasswordResetEmail(email, code);
        } catch (error) {
            if(!(error instanceof UserNotFoundError) && !(error instanceof InvalidEntryError)){
                if(error instanceof Error){
                    LoggingService.error(`Failed to create password reset code. Error: ${error.message}`);
                } else {
                    LoggingService.error(`Failed to create password reset code. Error: ${error}`);
                }
            }
        }
                
        return res.status(200).json({ message: "If email exists, a password reset email has been sent" });
    }

    public static async resetPassword(req: Request, res: Response): Promise<Response> {
        AuthController.checkRequestBodyFields(req, ["newPassword", "code"]);
        const { newPassword, code } = req.body;
        if (typeof code !== "string") {
            return res.status(400).json({ message: "Invalid password reset code" });
        }

        const { user } = await User.resetPassword(newPassword, code);
        res.clearCookie("refreshToken", httpOnlyCookieOptions());
        res.clearCookie("csrfToken", csrfCookieOptions());
        LoggingService.info(`Password reset successfully for user with id: ${user.id}`);
        
        return res.status(200).json({ message: "Password reset successfully" });
    }

    private static checkRequestBodyFields(req: Request, requiredFields: string[]): void {
        if(!req.body || typeof req.body !== 'object') {
            throw new RequestEntryNotFoundError("Request body is required and must be an object");
        }
        for (const field of requiredFields) {
            if (!req.body[field]) {
                throw new RequestEntryNotFoundError(`${field} is required`);
            }
        }
    }
}
export default AuthController;