import { Role, type User as UserEntity } from "./entity/User.js";
import { UserRepository } from "../../infra/db/repository/UserRepository.js";
import { EmailVerificationRepository } from "../../infra/db/repository/EmailVerificationRepository.js";
import { PasswordResetRepository } from "../../infra/db/repository/PasswordResetRepository.js";
import { PhotoMetadataRepository } from "../../infra/db/repository/PhotoMetadataRepository.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { type EmailVerification } from "./entity/EmailVerification.js";
import { type PasswordReset } from "./entity/PasswordReset.js";
import { Trait, type PhotoMetadata } from "./entity/PhotoMetadata.js";
import { type Trait as TraitType } from "./entity/PhotoMetadata.js";
import { config } from "../../config.js";
import crypto from "node:crypto";
import { regexConfig } from "../services/regexConfig.js";
import { InvalidEmailError } from "../errors/InvalidEmailError.js";
import { InvalidUsernameError } from "../errors/InvalidUsernameError.js";
import { InvalidPasswordError } from "../errors/InvalidPasswordError.js";
import { InvalidJWTError } from "../errors/InvalidJWTError.js";
import { InvalidPasswordResetCodeError } from "../errors/InvalidPasswordResetCode.js";
import { InvalidEmailVerificationError } from "../errors/InvalidEmailVerification.js";
import { UserError } from "../errors/UserError.js";
import { UserNotFoundError } from "../errors/UserNotFoundError.js";
import { EmailVerificationNotFoundError } from "../errors/EmailVerificationNotFound.js";
import { PasswordResetCodeNotFoundError } from "../errors/PasswordResetCodeNotFound.js";
import { PhotoMetadataNotFoundError } from "../errors/PhotoMetadataNotFoundError.js";
import { InvalidRoleError } from "../errors/InvalidRoleError.js";
import { InvalidOffsetOrLimitError } from "../errors/InvalidOffsetOrLimitError.js";
import { InvalidQueryError } from "../errors/InvalidQueryError.js";
import { InvalidCredentialsError } from "../errors/InvalidCredentialsError.js";
import { UserExistsError } from "../errors/UserExistsError.js";
import { TokenService } from "../services/TokenService.js";

class User {
    public static async createEmailVerificationCode(email: string): Promise<{ emailCode: EmailVerification, code: string }> {
        if(!User.validateEmail(email)){
            throw new InvalidEmailError("Invalid email format");
        }
        const existingEmailCode: EmailVerification | null = await EmailVerificationRepository.findOneByEmail(email);
        if(existingEmailCode){
            await EmailVerificationRepository.deleteById(existingEmailCode.id);
        }

        const code = User.generateRandomCode();
        const hashedCode = TokenService.createHmacToken(code);
        const emailCode: EmailVerification = await EmailVerificationRepository.save({
            email,
            code: hashedCode,
            expiresAt: User.expireAt()
        });
        return { emailCode, code }
    }

    public static async createNewUser(username: string, email: string, emailVerificationCode: string, password: string): Promise<{ user: UserEntity }> {
        if(!User.validateUsername(username)){
            throw new InvalidUsernameError("Invalid username format");
        }
        
        if(!User.validateEmail(email)){
            throw new InvalidEmailError("Invalid email format");
        }

        if(!User.validatePassword(password)){
            throw new InvalidPasswordError("Invalid password format");
        }

        const hashedCode = TokenService.createHmacToken(emailVerificationCode);
        const existingEmailCode: EmailVerification | null = await EmailVerificationRepository.findOneByCodeAndEmail(hashedCode, email);
        if(!existingEmailCode){
            throw new InvalidEmailVerificationError("Invalid Email Verification Code");
        }

        if(existingEmailCode.expiresAt < new Date()){
            throw new InvalidEmailVerificationError("Email verification code has expired. Request a new verification code.");
        }

        const existingUserWithUsername: UserEntity | null = await UserRepository.findOneByUsername(username);            
        if(existingUserWithUsername){
            throw new UserExistsError("Username already taken");
        }

        const existingUserWithEmail: UserEntity | null = await UserRepository.findOneByEmail(email);
        if(existingUserWithEmail){
            throw new UserExistsError("Email already taken");
        }
        
        const hashedPassword = User.hash(password);
        if(!hashedPassword){
            throw new UserError("Failed to hash password");
        }
        await UserRepository.saveUserAndDeleteEmailVerification({ username, email, password: hashedPassword, role: Role.User }, existingEmailCode.id);
        const newUser: UserEntity | null = await UserRepository.findOneByUsernameAndEmail(username, email);
        if(!newUser){
            throw new UserError("Failed to retrieve the newly created user with username and email.")
        }
        return { user: newUser }
    }
    
    public static async getUser(jwt: string): Promise<{ user: UserEntity }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        return { user: existingUser }
    }

    public static async updateUsername(newUsername: string, jwt: string): Promise<{ user: UserEntity }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        if(!User.validateUsername(newUsername)){
            throw new InvalidUsernameError("Invalid username format");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        
        if(existingUser.username === newUsername){
            throw new InvalidUsernameError("New username cannot be the same as the current username");
        }

        const updatedUser = await UserRepository.updateById(userId, { username: newUsername });
        if(!updatedUser){
            throw new UserError("Failed to update user with id: " + userId);
        }
        return { user: updatedUser }
    }

    public static async updatePassword(oldPassword: string, newPassword: string, jwt: string): Promise<{ user: UserEntity }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        if(!User.validatePassword(newPassword)){
            throw new InvalidPasswordError("Invalid password format");
        }
        
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);

        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }

        if(!User.validateHash(oldPassword, existingUser.password)){
            throw new InvalidPasswordError("Incorrect old password");
        }
        if(User.validateHash(newPassword, existingUser.password)){
            throw new InvalidPasswordError("New password must be different from the old password");
        }
        
        const hashedPassword = User.hash(newPassword);
        if(!hashedPassword){
            throw new UserError("Failed to hash new password");
        }
            
        const updatedUser = await UserRepository.updateById(userId, { password: hashedPassword });
        if(!updatedUser){
            throw new UserError("Failed to update user with id: " + userId);
        }
        return { user: updatedUser }
    }

    public static async createPasswordResetCode(email: string): Promise<{ passwordResetCode: PasswordReset, code: string }> {
        if(!User.validateEmail(email)){
            throw new InvalidEmailError("Invalid email");
        }
        const existingUser = await UserRepository.findOneByEmail(email);
        if(!existingUser){
            throw new UserNotFoundError("User not found with given email.");
        }
        
        const existingPasswordResetCode: PasswordReset | null = await PasswordResetRepository.findOneByEmail(email);
        if(existingPasswordResetCode){
            await PasswordResetRepository.deleteById(existingPasswordResetCode.id);
        }

        const code = TokenService.generateRandomToken();
        const hashedCode = TokenService.hashToken(code);
        const passwordResetCode: PasswordReset | null = await PasswordResetRepository.save({
            code: hashedCode,
            email: email,
            expiresAt: User.expireAt() //expires in 10 minutes
        });

        if(!passwordResetCode){
            throw new PasswordResetCodeNotFoundError("Failed to create password reset code");
        }
        return { passwordResetCode, code }
    }

    public static async resetPassword(newPassword: string, code: string): Promise<{ user: UserEntity }> {
        const hashedCode = TokenService.hashToken(code);
        const passwordResetCode: PasswordReset | null = await PasswordResetRepository.findOneByCode(hashedCode);
        if(!passwordResetCode){
            throw new InvalidPasswordResetCodeError();
        }

        if(passwordResetCode.expiresAt < new Date()){
            throw new InvalidPasswordResetCodeError();
        }
        const user: UserEntity | null = await UserRepository.findOneByEmail(passwordResetCode.email);
        if(!user){
            throw new UserNotFoundError("User not found with email");
        }
        if(User.validateHash(newPassword, user.password)){
            throw new InvalidPasswordError("New password must be different from the old password");
        }
        if(!User.validatePassword(newPassword)){
            throw new InvalidPasswordError("Invalid new password format");
        }
        const hashedPassword = User.hash(newPassword);
        if(!hashedPassword){
            throw new UserError("Failed to hash new password for user with id: " + user.id);
        }
        
        const updatedUser = await UserRepository.updatePasswordAndDeletePasswordResetCode(user.id, hashedPassword, passwordResetCode.id);
        if(!updatedUser){
            throw new UserError("Failed to update password for user with id: " + user.id);
        }
        return { user: updatedUser  }
    }
    
    public static async updateEmail(newEmail: string, emailVerificationCode: string, password: string, jwt: string): Promise<{ user: UserEntity, oldEmail: string }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        if(!User.validateEmail(newEmail)){
            throw new InvalidEmailError("Invalid email format");
        }

        const hashedCode = TokenService.createHmacToken(emailVerificationCode); 
        const emailCode: EmailVerification | null = await EmailVerificationRepository.findOneByCodeAndEmail(hashedCode, newEmail);
        if(!emailCode) {
            throw new EmailVerificationNotFoundError();
        }
        if(emailCode.expiresAt < new Date()){
            throw new InvalidEmailVerificationError("Email verification code has expired. Request a new code.");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        if(!User.validatePassword(password)){
            throw new InvalidPasswordError("Invalid password format");
        }
        if(!User.validateHash(password, existingUser.password)){
            throw new InvalidPasswordError("Incorrect password");
        }

        const existingEmailUser = await UserRepository.findOneByEmail(newEmail);
        if(existingEmailUser){
            throw new UserExistsError("Email already taken");
        }
        const updatedUser = await UserRepository.updateEmailAndDeleteEmailVerification(existingUser.id, newEmail, emailCode.id);

        if(!updatedUser){
            throw new UserError("Failed to update email for user with id: " + existingUser.id);
        }
        
        return { user: updatedUser, oldEmail: existingUser.email }
    }

    public static async deleteUser(jwt: string): Promise<{ user: UserEntity }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        await UserRepository.deleteById(existingUser.id);
        return { user: existingUser }
    }
    
    public static async savePhotoMetadata(filename: string, size: number, trait: TraitType, path: string, jwt: string): Promise<{ photoMetadata: PhotoMetadata }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }

        const photoMetadata = await PhotoMetadataRepository.updateProfilePhoto({
            filename,
            path,
            size,
            trait,
            userId: existingUser.id
        });
        if(!photoMetadata){
            throw new UserError("Failed to save photo metadata");
        }

        return { photoMetadata };
    }

    public static async saveProfilePhotoMetadata(filename: string, size: number, path: string, jwt: string): Promise<{ photoMetadata: PhotoMetadata }> {
        return User.savePhotoMetadata(filename, size, Trait.PROFILE, path, jwt);
    }

    public static async getProfilePhotoMetadata(jwt: string): Promise<{ photoMetadata: PhotoMetadata }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }

        const photoMetadata = await PhotoMetadataRepository.findProfilePhoto(existingUser.id);
        if(!photoMetadata){
            throw new PhotoMetadataNotFoundError("User does not have profile photo uploaded");
        }
        return { photoMetadata };
    }

    public static async createUserAuthentication(username: string, password: string): Promise<{ jwt: string }> {
        const existingUser: UserEntity | null = await UserRepository.findOneByUsername(username);
        if(!existingUser){
            throw new InvalidCredentialsError();
        }

        if(!User.validateHash(password, existingUser.password)){
            throw new InvalidCredentialsError();
        }
        const jwt = User.jwtEncrypt(existingUser.id.toString());
        if(!jwt){
            throw new UserError("Error creating JWT");
        }
        return { jwt };
    }

    public static async adminFindUsers(jwt: string, offset: number, limit: number): Promise<{users: UserEntity[], count: number }> {
        const userId = User.jwtDecrypt(jwt);
        
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }

        if(!User.validateOffsetAndLimit(offset, limit)){
            throw new InvalidOffsetOrLimitError("Invalid offset or limit");
        }
        
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        if(existingUser.role !== Role.Admin){
            throw new InvalidRoleError("User is not authorized to view all users");
        }
        const users = await UserRepository.findUsers(offset, limit);
        const count = await UserRepository.count();
        
        return { users, count };
    }

    public static async adminSearchUsers(jwt: string, query: string): Promise<{ users: UserEntity[] }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        if(!query || query.trim().length < 3){
            throw new InvalidQueryError("Query must be at least 3 characters long");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        if(existingUser.role !== Role.Admin){
            throw new InvalidRoleError("User is not authorized to search users");
        }
        const users = await UserRepository.searchUsers(query, "username");
        return { users };
    }

    public static async adminDeleteUser(jwt: string, userIdToDelete: string): Promise<{ user: UserEntity | null }> {
        const userId = User.jwtDecrypt(jwt);
        if(!userId){
            throw new InvalidJWTError("Invalid JWT");
        }
        const existingUser: UserEntity | null = await UserRepository.findOneById(userId);
        if(!existingUser){
            throw new UserNotFoundError("User not found with id: " + userId);
        }
        if(existingUser.role !== Role.Admin){
            throw new InvalidRoleError("User is not authorized to delete users");
        }
        const user = await UserRepository.deleteById(userIdToDelete);
        return { user };
    }
    
    private static jwtEncrypt(token: string): string | null {
        try {
            if(!config.jwt_secret_key ){
                return null;
            }
        return jwt.sign({ id: token }, config.jwt_secret_key, { expiresIn: "1h" });
        } catch (error) {
            console.error(error);
            return null;
        }
    }

    public static jwtDecrypt(token: string): string | null {
        try{
            if(!config.jwt_secret_key){
                return null;
            }
            const decoded = jwt.verify(token, config.jwt_secret_key) as { id: string };
            return decoded.id;
        } catch (error) {
            console.error(error);
            return null;
        }
    }

    private static hash(token: string):  string | null {
        try {
            if(!config.salt_rounds){
                return null;
            }
            const salt = bcrypt.genSaltSync(Number(config.salt_rounds));
            return bcrypt.hashSync(token, salt);
        } catch (error) {
            console.error(error);
            return null;
        }
    }

    private static validateHash(token: string, hashed: string): boolean {
        return bcrypt.compareSync(token, hashed);
    }

    private static validateUsername(token: string): boolean {
        if(!token){
            return false;
        } else if(!regexConfig.username.regex.test(token)){
            return false;
        }
        return true;
    }
    
    private static validateEmail(token: string): boolean {
        if(!token){
            return false;
        } else if(!regexConfig.email.regex.test(token)){
            return false;
        }
        return true;
    }

    private static validatePassword(token: string): boolean {
        if(!token){
            return false;
        } else if(!regexConfig.password.regex.test(token)){
            return false;
        }
        return true;
    }

    private static generateRandomCode(length: number = 6): string {
        return crypto.randomInt(Math.pow(10, length - 1), Math.pow(10, length)).toString();
    }

    private static expireAt(minutes: number = 10): Date {
        const now = new Date();
        now.setMinutes(now.getMinutes() + minutes);
        return now;
    }

    private static validateOffsetAndLimit(offset: number, limit: number): boolean {
        if (!Number.isInteger(offset) || !Number.isInteger(limit) || offset < 0 || limit < 1 || limit > 100) {
            return false;
        }
        return true;
    }
}
export default User;