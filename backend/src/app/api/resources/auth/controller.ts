import { type Request, type Response } from "express";  
import User from "../../../../domain/models/user.js";
import EmailService from "../../../../domain/services/emailService.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { TokenService } from "../../../../domain/services/TokenService.js";
import { InvalidEntryError } from "../../../../domain/errors/InvalidEntryError.js";
import { UserNotFoundError } from "../../../../domain/errors/UserNotFoundError.js";
import { config } from "../../../../config.js";
class AuthController {
    public static async createVerificationEmail(req: Request, res: Response): Promise<Response> {
        const { email } = req.body;
        const { code } = await User.createEmailVerificationCode(email);
        await EmailService.sendVerificationEmail(email, code);  
        
        return res.status(200).json({ message: "Verification email sent" });
    }

    public static async register(req: Request, res: Response): Promise<Response> {
        const { username, email, emailVerificationCode, password } = req.body;
        const { user } = await User.createNewUser(username, email, emailVerificationCode, password);
        
        LoggingService.info(`New user registered id: ${user.id}`);
        return res.status(200).json({ message: "User registered successfully" });
    }

    public static async login(req: Request, res: Response): Promise<Response> {
        const { username, password } = req.body;
        const { userId } = await User.getUserWithUsernamePassword(username, password);
        const accessToken = TokenService.accessTokenEncrypt({ userId });
        const refreshToken = TokenService.refreshTokenEncrypt({ userId }); 
        return res.status(200).cookie("refreshToken", refreshToken, { 
            httpOnly: true, 
            secure: config.env === "production", 
            sameSite: "strict", // Ensures the cookie is only sent in a first-party context. If OAuth or cross-site requests are used, this may need to be adjusted to "lax".
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days in milliseconds
        }).json({ accessToken, message: "Authentication successful" });
    }

    public static async logout(req: Request, res: Response): Promise<Response> {
        res.clearCookie("refreshToken");
        return res.status(200).json({ message: "Authentication cleared successfully" });
    }

    public static async createPasswordReset(req: Request, res: Response): Promise<Response> {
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
        const { newPassword, code } = req.body;
        if (typeof code !== "string") {
            return res.status(400).json({ message: "Invalid password reset code" });
        }
        const { user } = await User.resetPassword(newPassword, code);

        LoggingService.info(`Password reset successfully for user with id: ${user.id}`);
        return res.status(200).json({ message: "Password reset successfully" });
    }
}

export default AuthController;