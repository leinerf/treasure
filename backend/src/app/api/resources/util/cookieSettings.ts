import { config } from "../../../../config.js";
import { type CookieOptions } from "express";

export const httpOnlyCookieOptions = () => {
    return {
        httpOnly: true,
        path: "/api/auth/", //could save this in config for flexibility
        secure: config.env === "production",
        sameSite: "strict" as CookieOptions["sameSite"],
        maxAge: 7 * 24 * 60 * 60 * 1000
    };
};

export const csrfCookieOptions = () => {
    return {
        httpOnly: false,
        path: "/api/auth/", //could save this in config for flexibility
        secure: config.env === "production",
        sameSite: "strict" as CookieOptions["sameSite"],
        maxAge: 7 * 24 * 60 * 60 * 1000
    };
};