import { type Request, type Response, type NextFunction } from "express";
import { TokenService } from "../../../domain/services/TokenService.js";
import LoggingService from "../../../domain/services/loggingService.js";
import { TokenExpiredError } from "jsonwebtoken";
import { JsonWebTokenError } from "jsonwebtoken";
const auth = (req: Request, res: Response, next: NextFunction): Response | void => {
    const jwt = req.cookies.jwt;
    if (!jwt) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    try {
        const { userId } = TokenService.jwtDecrypt(jwt) as { userId: string, iat: number, exp: number };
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
            LoggingService.warn("JWT error: " + error.message);
        }
        else if(error instanceof Error){
            LoggingService.error(error.message);
        } else {
            LoggingService.error("Unknown error occurred during JWT verification: " + JSON.stringify(error));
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