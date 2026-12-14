export interface Session {
    id: string; // UUID of the session
    userId: string; // UUID of the user associated with the session
    sessionVersion: number; // Version of the session
    sessionVersionUpdatedAt: Date; // Timestamp when the session version was last updated
    revoked: boolean; // Indicates if the session has been revoked
    expiresAt: Date; // Expiration date of the session
}