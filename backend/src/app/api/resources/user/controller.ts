import { type Request, type Response } from "express";  
import User from "../../../../domain/models/User.js";
import type { User as UserEntity } from "../../../../domain/models/entity/User.js";
import type { PhotoMetadata } from "../../../../domain/models/entity/PhotoMetadata.js"; 
import fs from "fs";
import { InvalidOffsetOrLimitError } from "../../../../domain/errors/InvalidOffsetOrLimitError.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { FileService } from "../../../../domain/services/fileService.js";
import { config } from "../../../../config.js";
import EmailService from "../../../../domain/services/emailService.js";
import { getUserId } from "../../middleware/auth.js";
import { httpOnlyCookieOptions, csrfCookieOptions } from "../util/cookieSettings.js";

class UserController {
    public static async getUser(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const { user } = await User.getUser(userId);

        return res.status(200).json({ user: UserController.filterUser(user), message: "User retrieved successfully" });
    }

    public static async updateUsername(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const { newUsername } = req.body;
        const { user } = await User.updateUsername(newUsername, userId);
        
        LoggingService.info(`Username updated successfully for user with id: ${user.id}`);
        return res.status(200).json({ user: UserController.filterUser(user), message: "Username updated successfully" });
    }
    
    public static async updatePassword(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const { oldPassword, newPassword } = req.body;
        const { user } = await User.updatePassword(oldPassword, newPassword, userId);
        
        LoggingService.info(`Password updated successfully for user with id: ${user.id}`);
        res.clearCookie("refreshToken", httpOnlyCookieOptions());
        res.clearCookie("csrfToken", csrfCookieOptions());
        return res.status(200).json({ user: UserController.filterUser(user), message: "Password updated successfully" });
    }
    
    public static async updateEmail(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const { newEmail, emailVerificationCode, password } = req.body;
        const { user, oldEmail } = await User.updateEmail(newEmail, emailVerificationCode, password, userId);
        LoggingService.info(`Email updated successfully for user with id: ${user.id}`);
        try {
            await EmailService.sendEmailChangeNotification(oldEmail, newEmail);
        } catch (error) {
            if(error instanceof Error){
                LoggingService.error(`Failed to send email change notification: ${error.message}`);
            }    
            else {
                LoggingService.error(`Failed to send email change notification: Unknown error`);
            }
        }

        res.clearCookie("refreshToken", httpOnlyCookieOptions());
        res.clearCookie("csrfToken", csrfCookieOptions());
        return res.status(200).json({ user: UserController.filterUser(user), message: "Email updated successfully" });
    }

    public static async uploadProfilePicture(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        
        if (!req.file) {
            return res.status(400).json({ error: "No file uploaded" });
        }
        const { size, filename, path } = req.file;
        const { photoMetadata } = await User.saveProfilePhotoMetadata(filename, size, path, userId);
        const photoBlob = new Blob([await fs.promises.readFile(path)]);
        
        return res.status(200).json({ photoMetadata: UserController.filterPhotoMetadata(photoMetadata), message: "Profile picture updated successfully", photoBlob });
    }

    public static async uploadProfilePictureToAWS(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        
        if(!req.file || !req.file.buffer ){
            throw new Error("No file uploaded or file buffer is empty");
        }
        const { size } = req.file;
        
        const key = await FileService.uploadToAWS(req.file.originalname, req.file.buffer);
        const { photoMetadata } = await User.saveProfilePhotoMetadata(key, size, config.aws_s3_bucket_name, userId);
        return res.status(200).json({ message: "Profile picture uploaded to AWS successfully", photoMetadata: UserController.filterPhotoMetadata(photoMetadata) });
    }

    public static async getProfilePictureFromAWS(req: Request, res: Response): Promise<Response | void> {
        const userId = getUserId(res);
        const { photoMetadata } = await User.getProfilePhotoMetadata(userId);
        const { filename: key } = photoMetadata;
        const url = await FileService.getPhotoUrlFromAWS(key);
        return res.status(200).json({ url });
    }
    
    public static async getProfilePicture(req: Request, res: Response): Promise<Response | void> {
        const userId = getUserId(res);
        const { photoMetadata } = await User.getProfilePhotoMetadata(userId);
        return res.status(200).sendFile(photoMetadata.path);
    }
    
    public static async getUsers(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const offset = Number.parseInt(String(req.query.offset));
        const limit = Number.parseInt(String(req.query.limit));
        if(isNaN(offset) || isNaN(limit) || offset < 0 || limit < 0) {
            throw new InvalidOffsetOrLimitError("Invalid offset or limit");
        }
        
        const {users, count } = await User.adminFindUsers(userId, offset, limit);
        return res.status(200).json({ users: users.map(UserController.filterUser), count, message: "Users retrieved successfully" });
    }

    public static async searchUsers(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const query = String(req.query.query);
        const { users } = await User.adminSearchUsers(userId, query);

        return res.status(200).json({ users: users.map(UserController.filterUser), message: "Search results retrieved successfully" });
    }

    public static async deleteUser(req: Request, res: Response): Promise<Response> {
        const userId = getUserId(res);
        const targetUserId  = req.params.userId as string;
        const { user }  = await User.adminDeleteUser(userId, targetUserId);

        LoggingService.info(`User deleted successfully with id: ${user?.id}`);
        return res.status(200).json({ message: "User deleted successfully" });
        
    }

    private static filterUser(user: UserEntity) {
        return {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role
        };
    }

    private static filterPhotoMetadata(photoMetadata: PhotoMetadata) {
        return {
            id: photoMetadata.id,
            filename: photoMetadata.filename,
            path: photoMetadata.path,
            size: photoMetadata.size,
            trait: photoMetadata.trait,
            userId: photoMetadata.userId
        };
    }
}

export default UserController;