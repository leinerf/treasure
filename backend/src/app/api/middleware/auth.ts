import { type Request, type Response, type NextFunction } from "express";
import { TokenService } from "../../../domain/services/TokenService.js";
import LoggingService from "../../../domain/services/loggingService.js";
import { TokenExpiredError } from "jsonwebtoken";
import { JsonWebTokenError } from "jsonwebtoken";

const checkAuthorizationHeader = (req: Request): string | null => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return null;
    }
    if(!/^Bearer\s+(\S+)$/.test(authHeader)) {
        return null;
    }
    const token = authHeader.split(" ")[1];
    return token || null;
};
const auth = (req: Request, res: Response, next: NextFunction): Response | void => {
    const accessToken = checkAuthorizationHeader(req);
    if (!accessToken) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    try {
        const { userId } = TokenService.accessTokenDecrypt(accessToken) as { userId: string, iat: number, exp: number };
        if(!userId || typeof userId !== "string") {
            return res.status(401).json({ error: "Unauthorized" });
        }
        res.locals.userId = userId;
        next();
    } catch (error) {
        if(error instanceof TokenExpiredError){
            return res.status(401).json({ error: "Unauthorized Expired Token" });
        }
        else if(error instanceof JsonWebTokenError){
            LoggingService.warn("Token Error: " + error.message);
        }
        else if(error instanceof Error){
            LoggingService.error(error.message);
        } else {
            LoggingService.error("Unknown error occurred during user verification: " + JSON.stringify(error));
        }
        return res.status(401).json({ error: "Unauthorized" });
    }
}

const getUserId = (res: Response): string => {
    if(!res.locals.userId){
        throw new Error("User ID not found in response locals");
    }
    return res.locals.userId;
};
export { auth, getUserId };