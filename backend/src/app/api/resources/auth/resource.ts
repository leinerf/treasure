import AuthController from "./controller.js";
import { RateLimiter } from "../../middleware/rateLimit.js";
import { Router } from "express";
import { createRoutes } from "../util/index.js";
import type { RouteInterface } from "../interface/RouteInterface.js";

const router = Router();
const resource: {
    resourcePath: string;
    routes: RouteInterface[];
} = {
    resourcePath: "/auth",
    routes: [
        {
            path: "/create-verification-email",
            method: "post",
            controller: AuthController.createVerificationEmail,
            middlewares: []
        },
        {
            path: "/register",
            method: "post",
            controller: AuthController.register,
            middlewares: []
        },
        {
            path: "/create-password-reset",
            method: "post",
            controller: AuthController.createPasswordReset,
            middlewares: []
        },
        {
            path: "/reset-password",
            method: "post",
            controller: AuthController.resetPassword,
            middlewares: []
        },
        {
            path: "/login",
            method: "post",
            controller: AuthController.login,
            middlewares: [RateLimiter.loginIpLimiter(), RateLimiter.loginUsernameIpLimiter()],
        },
        {
            path: "/logout",
            method: "post",
            controller: AuthController.logout,
            middlewares: []
        },
        {
            path: "/refresh",
            method: "post",
            controller: AuthController.rotateSession,
            middlewares: []
        }
    ]
};

createRoutes(router, resource);
export default router;