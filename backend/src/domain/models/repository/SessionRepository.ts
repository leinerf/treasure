import { type Session as SessionEntity } from "../entity/Session.js"

export class SessionRepository {
    /* eslint-disable no-unused-vars */
    public static async save(session: SessionEntity): Promise<void>{
        // Implementation for saving a session in the repository
        throw new Error("Not implemented");
    }
    /* eslint-disable no-unused-vars */
    public static async update(session: SessionEntity): Promise<void> {
        // Implementation for updating a session in the repository
        throw new Error("Not implemented");
    }
    public static async updateVersion(session: SessionEntity): Promise<boolean> {
        // Implementation for updating the session version in the repository
        throw new Error("Not implemented");
    }
    public static async revokeSession(sessionId: string): Promise<void> {  
        // Implementation for revoking a session by its ID in the repository
        throw new Error("Not implemented");
    }
    /* eslint-disable no-unused-vars */
    public static async findById(id: string): Promise<SessionEntity | null> {
        // Implementation for retrieving a session by its ID from the repository
        throw new Error("Not implemented");
    }
    /* eslint-disable no-unused-vars */
    public static async findByUserId(userId: string): Promise<SessionEntity[]> {
        // Implementation for retrieving all sessions for a given user from the repository
        throw new Error("Not implemented");
    }
    /* eslint-disable no-unused-vars */
    public static async revokeByUserId(userId: string): Promise<void> {
        // Implementation for revoking all sessions for a given user in the repository
        throw new Error("Not implemented");
    }
    /* eslint-disable no-unused-vars */
    public static async deleteAll(): Promise<void> {
        // Implementation for deleting all sessions from the repository
        throw new Error("Not implemented");
    }
}