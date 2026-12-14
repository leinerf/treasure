import { SessionRepository } from "../../infra/db/repository/SessionRepository.js"
import { type Session as SessionEntity } from "./entity/Session.js"
import { TokenService } from "../services/TokenService.js"
import { randomUUID } from "crypto";
import { SessionRotateError } from "../errors/SessionRotateError.js";

// figure out how to handle rotated session triggers and revocation logic for session families
// Session domain model representing a user session and its associated operations
// Provides methods for creating, retrieving, and rotating sessions
export class Session {
    public static async createSession(userId: string): Promise<{ refreshToken: string }> {
        // expiresAt cutoff at the second level (no milliseconds)
        const session: SessionEntity = {
            id: randomUUID(),
            userId,
            sessionVersion: 1,
            sessionVersionUpdatedAt: new Date(),
            revoked: false,
            expiresAt: new Date(Math.floor((Date.now() + 1000 * 60 * 60 * 24 * 7) / 1000) * 1000) // 7 day expiration
        };
        await SessionRepository.save(session);
        const refreshToken = TokenService.refreshTokenEncrypt({ 
            sessionId: session.id, 
            sessionVersion: session.sessionVersion,
            userId: session.userId,
            exp: Math.floor(session.expiresAt.getTime() / 1000) // expiration time in seconds
        })
        return { refreshToken };
    }
    public static async getSession(sessionId: string): Promise<SessionEntity | null> {
        return await SessionRepository.findById(sessionId);
    }
    public static async rotateSession(sessionId: string, sessionVersion: number): Promise<{ refreshToken: string, gracePeriod: boolean }> {
        const session = await SessionRepository.findById(sessionId);
        if (!session){
            throw new SessionRotateError("Session not found");
        } else if(session.revoked){
            throw new SessionRotateError("Session has been revoked");
        
        } else if(session.sessionVersion !== sessionVersion){
            // Check if the session version is off by one and the last update was more than 30 seconds ago
            if((sessionVersion + 1 === session.sessionVersion && Date.now() - session.sessionVersionUpdatedAt.getTime() < 1000 * 30)){
                // it shouldnt throw an error but it also shouldn't allow immediate rotation
                return { refreshToken: "", gracePeriod: true };
            }
            session.revoked = true;
            await SessionRepository.update(session);
            throw new SessionRotateError("Session version mismatch after 30 seconds of last update");
        } 

        // session version matches or within grace period, rotate session
        session.sessionVersion += 1;
        session.sessionVersionUpdatedAt = new Date();
        session.expiresAt = new Date(Math.floor((Date.now() + 1000 * 60 * 60 * 24 * 7) / 1000) * 1000); // 7 day expiration
        const success = await SessionRepository.updateVersion(session);
        if(!success){
            throw new SessionRotateError("Failed to update session version");
        }
        const refreshToken = TokenService.refreshTokenEncrypt({ 
            sessionId: session.id, 
            sessionVersion: session.sessionVersion,
            userId: session.userId,
            exp: Math.floor(session.expiresAt.getTime() / 1000) // expiration time in seconds
        });
        return { refreshToken, gracePeriod: false };
        
    }

    public static async revokeSession(sessionId: string): Promise<void> {
        await SessionRepository.revokeSession(sessionId);
    }
    public static async revokeUserSessions(userId: string): Promise<void> {
        // revoke all sessions for the given user
        // usually called when a user logs out or their account is compromised
        // or user changes their password or email
        await SessionRepository.revokeByUserId(userId);
    }
}