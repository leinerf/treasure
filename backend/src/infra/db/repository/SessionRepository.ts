import { db } from "../../../infra/db/index.js"
import { Session } from "../schema/Session.js";
import { and, eq } from "drizzle-orm";
import { type Session as SessionEntity } from "../../../domain/models/entity/Session.js";
import { SessionRepository as SessionRepositoryAbstract } from "../../../domain/models/repository/SessionRepository.js";

// Repository implementation for managing session entities in the database
export class SessionRepository extends SessionRepositoryAbstract {
    public static override async save(session: SessionEntity): Promise<void> {
        // Implementation for saving a session in the repository
        await db.insert(Session).values({
            id: session.id,
            userId: session.userId,
            sessionVersion: session.sessionVersion,
            sessionVersionUpdatedAt: session.sessionVersionUpdatedAt,
            revoked: session.revoked,
            expiresAt: session.expiresAt
        })
    }
    public static override async update(session: SessionEntity): Promise<void> {
        await db.update(Session).set({
            userId: session.userId,
            sessionVersion: session.sessionVersion,
            sessionVersionUpdatedAt: session.sessionVersionUpdatedAt,
            revoked: session.revoked,
            expiresAt: session.expiresAt
        }).where(and(
            eq(Session.id, session.id),
        ));
    }
    
    public static override async updateVersion(session: SessionEntity): Promise<boolean> {
        const result = await db.update(Session).set({
            sessionVersion: session.sessionVersion,
            sessionVersionUpdatedAt: session.sessionVersionUpdatedAt,
            expiresAt: session.expiresAt
        }).where(and(
            eq(Session.id, session.id),
            eq(Session.sessionVersion, session.sessionVersion - 1),
            eq(Session.revoked, false)
        )).returning({id: Session.id})
        if(result[0] === undefined || result[0].id === undefined){
            return false;
        }
        return true;
    }
    public static override async  findById(id: string): Promise<SessionEntity | null> {
        // Implementation for retrieving a session by its ID from the repository
        const result = await db.select().from(Session).where(eq(Session.id, id));
        if(result[0]){
            return result[0];
        }
        return null;
    }

    public static override async findByUserId(userId: string): Promise<SessionEntity[]> {
        // Implementation for retrieving all sessions for a given user from the repository
        const result = await db.select().from(Session).where(eq(Session.userId, userId));
        return result;
    }

    public static override async revokeSession(sessionId: string): Promise<void> {
        await db.update(Session).set({
            revoked: true
        }).where(eq(Session.id, sessionId));
    }

    public static override async revokeByUserId(userId: string): Promise<void> {
        await db.update(Session).set({
            revoked: true
        }).where(eq(Session.userId, userId));
    }
    public static override async deleteAll(): Promise<void> {
        await db.delete(Session);
    }
}
